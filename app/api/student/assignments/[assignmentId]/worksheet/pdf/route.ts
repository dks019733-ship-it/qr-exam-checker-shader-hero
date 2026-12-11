import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyStudentToken } from "@/lib/student-token";
import { generateWorksheetSubmissionPdf } from "@/lib/worksheet-submission-pdf";

type RouteContext = { params: Promise<{ assignmentId: string }> };
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: RouteContext) {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;

  const cookieStore = await cookies();
  const token = cookieStore.get("student_token")?.value;
  const payload = token ? verifyStudentToken(token) : null;
  if (!payload?.studentId || !payload.classId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบนักเรียนใหม่อีกครั้ง" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const requestedRevision = body?.revision === undefined ? null : Number(body.revision);
  if (requestedRevision !== null && (!Number.isInteger(requestedRevision) || requestedRevision < 1)) {
    return NextResponse.json({ error: "เลขฉบับใบงานไม่ถูกต้อง" }, { status: 400 });
  }

  const { assignmentId } = await context.params;
  const student = await prisma.student.findFirst({
    where: { id: payload.studentId, classId: payload.classId, isActive: true },
    select: { id: true },
  });
  if (!student) return NextResponse.json({ error: "ไม่พบบัญชีนักเรียน" }, { status: 404 });

  const submission = await prisma.submission.findUnique({
    where: { assignmentId_studentId: { assignmentId, studentId: student.id } },
    select: {
      id: true,
      assignment: {
        select: { id: true, ownerId: true, classId: true, mode: true, worksheetMaterialId: true },
      },
      revisions: {
        where: requestedRevision === null ? undefined : { revision: requestedRevision },
        orderBy: { revision: "desc" },
        take: 1,
        select: {
          id: true,
          revision: true,
          response: true,
          content: true,
          studentName: true,
          studentNo: true,
          rollNo: true,
          classroomName: true,
          subjectCode: true,
          subjectName: true,
          materialTitle: true,
          topic: true,
          submittedAt: true,
          pdfStatus: true,
          pdfAttemptedAt: true,
          files: {
            where: { kind: "WORKSHEET_PDF" },
            orderBy: { revision: "desc" },
            take: 1,
            select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true },
          },
        },
      },
    },
  });

  if (!submission || submission.assignment.classId !== payload.classId ||
      submission.assignment.mode !== "TEACHER_CHECK" || !submission.assignment.worksheetMaterialId) {
    return NextResponse.json({ error: "ไม่พบใบงาน หรือไม่มีสิทธิ์สร้าง PDF" }, { status: 404 });
  }
  const revisionRecord = submission.revisions[0];
  if (!revisionRecord) return NextResponse.json({ error: "ไม่พบประวัติคำตอบฉบับนี้" }, { status: 404 });
  if (revisionRecord.pdfStatus === "READY" && revisionRecord.files[0]) {
    return NextResponse.json({ pdfStatus: "READY", revision: revisionRecord.revision, file: revisionRecord.files[0] });
  }
  if (revisionRecord.pdfStatus === "READY") {
    await prisma.submissionRevision.updateMany({
      where: { id: revisionRecord.id, pdfStatus: "READY" },
      data: { pdfStatus: "PENDING" },
    });
  }

  const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
  if (revisionRecord.pdfStatus === "PROCESSING") {
    if (revisionRecord.pdfAttemptedAt && revisionRecord.pdfAttemptedAt >= staleBefore) {
      return NextResponse.json({ pdfStatus: "PROCESSING", revision: revisionRecord.revision, file: null }, { status: 202 });
    }
    await prisma.submissionRevision.updateMany({
      where: {
        id: revisionRecord.id,
        pdfStatus: "PROCESSING",
        OR: [{ pdfAttemptedAt: null }, { pdfAttemptedAt: { lt: staleBefore } }],
      },
      data: { pdfStatus: "PENDING", pdfAttemptedAt: null },
    });
  }

  const content = revisionRecord.content && typeof revisionRecord.content === "object" && !Array.isArray(revisionRecord.content)
    ? revisionRecord.content as { instructions?: string; sections?: { heading?: string; body?: string; items?: string[]; responseLines?: number }[] }
    : null;
  const answers = revisionRecord.response && typeof revisionRecord.response === "object" && !Array.isArray(revisionRecord.response)
    ? Object.fromEntries(Object.entries(revisionRecord.response).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
    : null;
  if (!content || !answers) {
    return NextResponse.json({ error: "ข้อมูลคำตอบฉบับนี้ไม่ถูกต้อง กรุณาแจ้งครูผู้สอน" }, { status: 409 });
  }

  const snapshot = await generateWorksheetSubmissionPdf({
    submissionId: submission.id,
    revisionId: revisionRecord.id,
    assignmentId,
    studentId: student.id,
    ownerId: submission.assignment.ownerId,
    revision: revisionRecord.revision,
    studentName: revisionRecord.studentName,
    studentNo: revisionRecord.studentNo,
    rollNo: revisionRecord.rollNo,
    classroomName: revisionRecord.classroomName,
    subjectCode: revisionRecord.subjectCode,
    subjectName: revisionRecord.subjectName,
    materialTitle: revisionRecord.materialTitle,
    topic: revisionRecord.topic,
    content,
    answers,
    submittedAt: revisionRecord.submittedAt,
  });

  return NextResponse.json({ pdfStatus: snapshot.status, revision: revisionRecord.revision, file: snapshot.file });
}
