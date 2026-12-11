import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyStudentToken } from "@/lib/student-token";
import { generateWorksheetSubmissionPdf } from "@/lib/worksheet-submission-pdf";

type RouteContext = { params: Promise<{ assignmentId: string }> };
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_request: Request, context: RouteContext) {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;

  const cookieStore = await cookies();
  const token = cookieStore.get("student_token")?.value;
  const payload = token ? verifyStudentToken(token) : null;
  if (!payload?.studentId || !payload.classId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบนักเรียนใหม่อีกครั้ง" }, { status: 401 });
  }

  const { assignmentId } = await context.params;
  const [student, assignment] = await Promise.all([
    prisma.student.findFirst({
      where: { id: payload.studentId, classId: payload.classId, isActive: true },
      select: { id: true, name: true, studentNo: true, rollNo: true },
    }),
    prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        classId: payload.classId,
        mode: "TEACHER_CHECK",
        worksheetMaterialId: { not: null },
      },
      select: {
        id: true,
        ownerId: true,
        classroom: { select: { name: true } },
        teachingAssignment: { select: { subject: { select: { code: true, name: true } } } },
        worksheetMaterial: { select: { title: true, topic: true, status: true, kind: true, documentType: true, content: true } },
      },
    }),
  ]);

  if (!student || !assignment?.worksheetMaterial ||
      assignment.worksheetMaterial.status !== "approved" ||
      assignment.worksheetMaterial.kind !== "document" ||
      assignment.worksheetMaterial.documentType !== "ใบงาน") {
    return NextResponse.json({ error: "ไม่พบใบงาน หรือไม่มีสิทธิ์สร้าง PDF" }, { status: 404 });
  }
  if (!student.rollNo.trim() || !assignment.teachingAssignment.subject.code.trim()) {
    return NextResponse.json({ error: "ข้อมูลเลขที่หรือรหัสวิชายังไม่ครบ กรุณาแจ้งครูผู้สอนตรวจสอบ" }, { status: 409 });
  }

  const submission = await prisma.submission.findUnique({
    where: { assignmentId_studentId: { assignmentId, studentId: student.id } },
    select: {
      id: true,
      status: true,
      response: true,
      submittedAt: true,
      worksheetPdfStatus: true,
      worksheetPdfRevision: true,
      worksheetPdfAttemptedAt: true,
      files: {
        where: { kind: "WORKSHEET_PDF" },
        orderBy: { revision: "desc" },
        take: 1,
        select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true },
      },
    },
  });
  if (!submission?.response || submission.status !== "SUBMITTED") {
    return NextResponse.json({ error: "ยังไม่มีคำตอบที่ส่งแล้ว หรือใบงานอยู่ระหว่างรอแก้ไข" }, { status: 409 });
  }
  if (submission.worksheetPdfStatus === "READY") {
    return NextResponse.json({ pdfStatus: "READY", file: submission.files[0] ?? null });
  }

  const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
  if (submission.worksheetPdfStatus === "PROCESSING") {
    if (!submission.worksheetPdfAttemptedAt || submission.worksheetPdfAttemptedAt >= staleBefore) {
      return NextResponse.json({ pdfStatus: "PROCESSING", file: null }, { status: 202 });
    }
    await prisma.submission.updateMany({
      where: {
        id: submission.id,
        worksheetPdfRevision: submission.worksheetPdfRevision,
        worksheetPdfStatus: "PROCESSING",
        worksheetPdfAttemptedAt: { lt: staleBefore },
      },
      data: { worksheetPdfStatus: "PENDING" },
    });
  }

  const rawContent = assignment.worksheetMaterial.content;
  const materialContent = rawContent && typeof rawContent === "object" && !Array.isArray(rawContent)
    ? rawContent as { instructions?: string; sections?: { heading?: string; body?: string; items?: string[]; responseLines?: number }[] }
    : null;
  const answers = submission.response && typeof submission.response === "object" && !Array.isArray(submission.response)
    ? Object.fromEntries(Object.entries(submission.response).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
    : null;
  if (!materialContent || !answers) {
    return NextResponse.json({ error: "ข้อมูลใบงานหรือคำตอบไม่ถูกต้อง กรุณาแจ้งครูผู้สอน" }, { status: 409 });
  }

  const snapshot = await generateWorksheetSubmissionPdf({
    submissionId: submission.id,
    assignmentId,
    studentId: student.id,
    ownerId: assignment.ownerId,
    revision: submission.worksheetPdfRevision,
    studentName: student.name,
    studentNo: student.studentNo,
    rollNo: student.rollNo.trim(),
    classroomName: assignment.classroom.name,
    subjectCode: assignment.teachingAssignment.subject.code,
    subjectName: assignment.teachingAssignment.subject.name,
    materialTitle: assignment.worksheetMaterial.title,
    topic: assignment.worksheetMaterial.topic,
    content: materialContent,
    answers,
    submittedAt: submission.submittedAt,
  });

  return NextResponse.json({ pdfStatus: snapshot.status, file: snapshot.file });
}
