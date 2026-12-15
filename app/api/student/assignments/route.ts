import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyStudentToken } from "@/lib/student-token";
import { resolveLinkedSubmissionStatus } from "@/lib/worksheet-status";

export async function GET() {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;

  const cookieStore = await cookies();
  const token = cookieStore.get("student_token")?.value;
  if (!token) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });

  const payload = verifyStudentToken(token);
  if (!payload?.studentId) return NextResponse.json({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, { status: 401 });

  const student = await prisma.student.findFirst({
    where: { id: payload.studentId, classId: payload.classId, isActive: true },
    select: { id: true, classId: true },
  });
  if (!student) return NextResponse.json({ error: "ไม่พบข้อมูลนักเรียน" }, { status: 404 });

  const assignments = await prisma.assignment.findMany({
    where: {
      classId: student.classId,
      status: "PUBLISHED",
    },
    include: {
      teachingAssignment: { include: { subject: { select: { code: true, name: true } }, owner: { select: { name: true } } } },
      files: { select: { id: true, fileName: true, contentType: true, sizeBytes: true } },
      worksheetMaterial: { select: { id: true, title: true, content: true, status: true } },
      gradeColumn: {
        select: {
          id: true,
          title: true,
          period: true,
          maxScore: true,
          scores: {
            where: { studentId: student.id },
            select: { score: true, updatedAt: true },
            take: 1,
          },
        },
      },
      submissions: {
        where: { studentId: student.id },
        select: {
          id: true,
          status: true,
          submittedAt: true,
          score: true,
          feedback: true,
          response: true,
          worksheetPdfStatus: true,
          worksheetPdfRevision: true,
          files: { select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true } },
          revisions: {
            orderBy: { revision: "desc" },
            select: {
              id: true,
              revision: true,
              submittedAt: true,
              pdfStatus: true,
              files: {
                where: { kind: "WORKSHEET_PDF" },
                orderBy: { revision: "desc" },
                take: 1,
                select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true },
              },
            },
          },
        },
      },
    },
    orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    assignments: assignments.map((assignment) => {
      const storedSubmission = assignment.submissions[0] ?? null;
      const gradeScore = assignment.gradeColumn?.scores[0] ?? null;
      const hasGradebookScore = gradeScore !== null && gradeScore.score !== null;
      const linkedStatus = resolveLinkedSubmissionStatus(storedSubmission?.status, hasGradebookScore);

      // For linked coursework, the online gradebook is the sole completion source.
      // Preserve existing upload/feedback details, but mark a missing grade as pending.
      const submission = assignment.gradeColumn
        ? linkedStatus === "RETURNED"
          ? { ...storedSubmission!, status: "RETURNED" as const, score: null }
          : linkedStatus === "REVIEWED"
            ? {
                ...(storedSubmission ?? {
                  id: null,
                  submittedAt: gradeScore!.updatedAt,
                  feedback: "",
                  response: null,
                  files: [],
                  worksheetPdfStatus: "NOT_REQUIRED",
                  worksheetPdfRevision: 0,
                  revisions: [],
                }),
                status: "REVIEWED" as const,
                score: gradeScore!.score,
              }
            : storedSubmission
              ? { ...storedSubmission, status: linkedStatus ?? "PENDING_GRADEBOOK" as const, score: null }
              : null
          : storedSubmission
            ? storedSubmission
            : hasGradebookScore
              ? {
                  id: null,
                  status: "REVIEWED" as const,
                  submittedAt: gradeScore!.updatedAt,
                  score: gradeScore!.score,
                  feedback: "",
                  response: null,
                  files: [],
                  worksheetPdfStatus: "NOT_REQUIRED",
                  worksheetPdfRevision: 0,
                  revisions: [],
                }
              : null;
      return {
        id: assignment.id,
        groupId: assignment.groupId,
        gradeColumnId: assignment.gradeColumn?.id ?? null,
        period: assignment.gradeColumn?.period ?? null,
        title: assignment.gradeColumn?.title ?? assignment.title,
        description: assignment.description,
        mode: assignment.mode,
        dueAt: assignment.dueAt?.toISOString() ?? null,
        maxScore: assignment.gradeColumn?.maxScore ?? assignment.maxScore,
        googleFormUrl: assignment.googleFormUrl,
        resourceUrl: assignment.resourceUrl,
        worksheet: assignment.worksheetMaterial?.status === "approved" ? { id: assignment.worksheetMaterial.id, title: assignment.worksheetMaterial.title, content: assignment.worksheetMaterial.content } : null,
        subject: assignment.teachingAssignment.subject,
        teacher: assignment.teachingAssignment.owner.name || "ครูผู้สอน",
        files: assignment.files,
        submission: submission ? {
          id: submission.id,
          status: submission.status,
          submittedAt: submission.submittedAt.toISOString(),
          isLate: Boolean(assignment.dueAt && submission.submittedAt > assignment.dueAt),
          score: assignment.worksheetMaterialId
            ? submission.status === "REVIEWED" ? (assignment.gradeColumn ? (gradeScore?.score ?? submission.score) : submission.score) : null
            : assignment.gradeColumn ? (gradeScore?.score ?? null) : submission.score,
          feedback: submission.feedback,
          response: submission.response,
          worksheetPdfStatus: submission.worksheetPdfStatus ?? "NOT_REQUIRED",
          worksheetPdfRevision: submission.worksheetPdfRevision ?? 0,
          revisions: submission.revisions ?? [],
          files: submission.files,
        } : null,
      };
    }),
  });
}
