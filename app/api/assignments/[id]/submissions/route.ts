import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { compareByRollNo } from "@/lib/student-sort";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;

  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบครู" }, { status: 401 });
  const { id } = await context.params;
  const assignment = await prisma.assignment.findFirst({
    where: { id, ownerId: session.user.id },
    select: { id: true, title: true, mode: true, maxScore: true, dueAt: true, classId: true, teachingAssignmentId: true, worksheetMaterialId: true, worksheetMaterial: { select: { title: true, content: true } }, gradeColumn: { select: { id: true, title: true, period: true, maxScore: true } } },
  });
  if (!assignment) return NextResponse.json({ error: "ไม่พบงานหรือไม่มีสิทธิ์เข้าถึง" }, { status: 404 });

  const submissions = await prisma.submission.findMany({
    where: { assignmentId: assignment.id },
    include: {
      student: { select: { id: true, rollNo: true, studentNo: true, name: true } },
      files: { select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true } },
      revisions: {
        orderBy: { revision: "desc" },
        select: { id: true, revision: true, submittedAt: true, pdfStatus: true },
      },
    },
    orderBy: [{ submittedAt: "desc" }],
  });
  const [gradeScores, students] = await Promise.all([
    assignment.gradeColumn
      ? prisma.gradeScore.findMany({
          where: { columnId: assignment.gradeColumn.id },
          select: { studentId: true, score: true, updatedAt: true },
        })
      : Promise.resolve([]),
    assignment.gradeColumn
      ? prisma.student.findMany({
          where: { classId: assignment.classId, isActive: true },
          select: { id: true, rollNo: true, studentNo: true, name: true },
          orderBy: [{ rollNo: "asc" }, { studentNo: "asc" }],
        })
      : Promise.resolve([]),
  ]);
  students.sort(compareByRollNo);
  const gradeScoreByStudent = new Map(gradeScores.map((item) => [item.studentId, item]));
  const receivedStudentIds = new Set(submissions.map((item) => item.studentId));

  // A score entered in the online gradebook is also a completed review in this view.
  // Represent it as a read-only row when no explicit submission record exists.
  const gradebookOnlySubmissions = students.flatMap((student) => {
    const gradeScore = gradeScoreByStudent.get(student.id);
    if (receivedStudentIds.has(student.id) || !gradeScore || gradeScore.score === null) return [];
    return [{
      id: "gradebook:" + student.id,
      status: "REVIEWED",
      submittedAt: gradeScore.updatedAt,
      reviewedAt: gradeScore.updatedAt,
      student,
      score: gradeScore.score,
      feedback: "",
      response: null,
      files: [],
    }];
  });
  const allSubmissions = [...submissions, ...gradebookOnlySubmissions]
    .sort((a, b) =>
      (a.student.rollNo || "").localeCompare(b.student.rollNo || "", "th", { numeric: true }) ||
      a.student.studentNo.localeCompare(b.student.studentNo, "th", { numeric: true }),
    );

  return NextResponse.json({
    assignment: {
      ...assignment,
      title: assignment.gradeColumn?.title ?? assignment.title,
      worksheet: assignment.worksheetMaterial ? { title: assignment.worksheetMaterial.title, content: assignment.worksheetMaterial.content } : null,
    },
    unreceivedStudents: students.filter((student) =>
      !receivedStudentIds.has(student.id) && gradeScoreByStudent.get(student.id)?.score == null
    ),
    submissions: allSubmissions.map((item) => {
      const gradeScore = gradeScoreByStudent.get(item.student.id);
      const hasGradebookScore = gradeScore?.score !== null && gradeScore?.score !== undefined;
      // Worksheet approval requires both the explicit teacher-reviewed state and its linked score.
      const status = assignment.worksheetMaterialId
        ? item.status === "RETURNED"
          ? "RETURNED"
          : item.status === "REVIEWED" && hasGradebookScore
            ? "REVIEWED"
            : "SUBMITTED"
        : assignment.gradeColumn
          ? item.status === "RETURNED" ? "RETURNED" : hasGradebookScore ? "REVIEWED" : "SUBMITTED"
          : item.status;
      return {
        id: item.id,
        status,
        submittedAt: item.submittedAt.toISOString(),
        isLate: Boolean(assignment.dueAt && item.submittedAt > assignment.dueAt),
        score: assignment.worksheetMaterialId
          ? status === "REVIEWED" ? (assignment.gradeColumn ? (gradeScore?.score ?? item.score) : item.score) : null
          : status === "RETURNED" ? null : assignment.gradeColumn ? (gradeScore?.score ?? null) : item.score,
        feedback: item.feedback,
        response: item.response,
        reviewedAt: item.reviewedAt?.toISOString() ?? null,
        worksheetPdfStatus: "worksheetPdfStatus" in item ? item.worksheetPdfStatus : "NOT_REQUIRED",
        worksheetPdfRevision: "worksheetPdfRevision" in item ? item.worksheetPdfRevision : 0,
        revisions: "revisions" in item ? item.revisions.map((revision) => ({ ...revision, submittedAt: revision.submittedAt.toISOString() })) : [],
        student: item.student,
        files: item.files,
      };
    }),
  });
}


export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;

  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบครู" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const studentId = typeof body?.studentId === "string" ? body.studentId : "";
  if (!studentId) return NextResponse.json({ error: "กรุณาระบุนักเรียน" }, { status: 400 });

  const assignment = await prisma.assignment.findFirst({
    where: { id, ownerId: session.user.id },
    select: {
      id: true,
      classId: true,
      mode: true,
      status: true,
      maxScore: true,
      worksheetMaterialId: true,
      gradeColumn: { select: { id: true, classId: true, ownerId: true, maxScore: true } },
    },
  });
  if (!assignment) return NextResponse.json({ error: "ไม่พบงานหรือไม่มีสิทธิ์เข้าถึง" }, { status: 404 });
  if (assignment.gradeColumn && (assignment.gradeColumn.classId !== assignment.classId || assignment.gradeColumn.ownerId !== session.user.id)) {
    return NextResponse.json({ error: "ช่องคะแนนที่เชื่อมกับงานไม่ตรงกับห้องเรียนหรือเจ้าของงาน" }, { status: 409 });
  }
  const student = await prisma.student.findFirst({
    where: { id: studentId, classId: assignment.classId, isActive: true },
    select: { id: true },
  });
  if (!student) return NextResponse.json({ error: "นักเรียนไม่อยู่ในห้องเรียนนี้" }, { status: 404 });

  const hasScore = Object.prototype.hasOwnProperty.call(body, "score");
  const hasFeedback = Object.prototype.hasOwnProperty.call(body, "feedback");
  const hasReviewInput = hasScore || hasFeedback;
  if (hasScore && !assignment.gradeColumn) {
    return NextResponse.json({ error: "กรุณาเชื่อมงานกับช่องคะแนนในสมุดออนไลน์ก่อนแก้คะแนน" }, { status: 409 });
  }
  if (!hasScore && assignment.mode !== "TEACHER_CHECK") {
    return NextResponse.json({ error: "งานรูปแบบนี้ไม่รองรับการบันทึกรับงานด้วยตนเอง" }, { status: 400 });
  }
  if (!hasScore && assignment.status !== "PUBLISHED") {
    return NextResponse.json({ error: "งานปิดรับแล้ว ไม่สามารถบันทึกรับงานใหม่ได้ แต่ยังแก้คะแนนในสมุดออนไลน์ได้" }, { status: 409 });
  }
  const score = !hasScore || body.score === "" || body.score === null ? null : Number(body.score);
  const feedback = hasFeedback && typeof body.feedback === "string" ? body.feedback.trim() : "";
  const maxScore = assignment.gradeColumn?.maxScore ?? assignment.maxScore;
  if (hasScore && score !== null && (!Number.isFinite(score) || score < 0 || (maxScore !== null && score > maxScore))) {
    return NextResponse.json({ error: "คะแนนไม่ถูกต้อง หรือเกินคะแนนเต็มในสมุดออนไลน์" }, { status: 400 });
  }
  if (hasFeedback && (typeof body.feedback !== "string" || body.feedback.length > 5000)) {
    return NextResponse.json({ error: "ความคิดเห็นต้องเป็นข้อความไม่เกิน 5,000 ตัวอักษร" }, { status: 400 });
  }

  const now = new Date();
  try {
    const saved = await prisma.$transaction(async (tx) => {
      if (assignment.worksheetMaterialId) {
        const existingWorksheetSubmission = await tx.submission.findUnique({
          where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: student.id } },
          select: { id: true, response: true, status: true },
        });
        if (!existingWorksheetSubmission?.response || existingWorksheetSubmission.status === "RETURNED") {
          throw new Error("WORKSHEET_NOT_READY_FOR_REVIEW");
        }
        const locked = await tx.submission.updateMany({
          where: {
            id: existingWorksheetSubmission.id,
            assignmentId: assignment.id,
            studentId: student.id,
            status: existingWorksheetSubmission.status,
          },
          data: { updatedAt: now },
        });
        if (locked.count !== 1) throw new Error("WORKSHEET_SUBMISSION_STATE_CHANGED");
      }
      // A linked assignment writes directly to the gradebook; Submission.score is
      // never used as a competing score source for linked coursework.
      if (hasScore && assignment.gradeColumn) {
        const gradeScoreKey = {
          columnId: assignment.gradeColumn.id,
          studentId: student.id,
        };
        if (score === null) {
          // A blank score is not a grade record. Remove any previous row so
          // empty worksheet cells do not leave orphaned gradebook entries.
          await tx.gradeScore.deleteMany({ where: gradeScoreKey });
        } else {
          await tx.gradeScore.upsert({
            where: { columnId_studentId: gradeScoreKey },
            create: { ...gradeScoreKey, score, manualOverride: true },
            update: { score, manualOverride: true },
          });
        }
      }

      const linkedScoreStatus = assignment.gradeColumn
        ? (hasScore && score !== null ? "REVIEWED" as const : "SUBMITTED" as const)
        : undefined;
      const submission = await tx.submission.upsert({
        where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: student.id } },
        create: {
          assignmentId: assignment.id,
          studentId: student.id,
          status: linkedScoreStatus ?? (hasReviewInput ? "REVIEWED" : "SUBMITTED"),
          submittedAt: now,
          ...(assignment.gradeColumn ? { score: null } : hasScore ? { score } : {}),
          ...(hasReviewInput ? { reviewedAt: linkedScoreStatus === "REVIEWED" || !assignment.gradeColumn ? now : null } : {}),
          ...(hasFeedback ? { feedback } : {}),
        },
        update: assignment.gradeColumn
          ? {
              status: linkedScoreStatus ?? "SUBMITTED",
              ...(hasScore ? { score: null, reviewedAt: linkedScoreStatus === "REVIEWED" ? now : null } : {}),
              ...(hasFeedback ? { feedback } : {}),
            }
          : hasReviewInput
            ? {
                status: "REVIEWED",
                reviewedAt: now,
                ...(hasScore ? { score } : {}),
                ...(hasFeedback ? { feedback } : {}),
              }
            : {},
        select: { id: true, status: true, submittedAt: true, score: true, feedback: true, reviewedAt: true },
      });
      return submission;
    });
    return NextResponse.json({
      ...saved,
      gradeColumnLinked: Boolean(assignment.gradeColumn),
      gradebookScoreChanged: Boolean(hasScore && assignment.gradeColumn),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "WORKSHEET_NOT_READY_FOR_REVIEW") {
      return NextResponse.json({ error: "ต้องให้นักเรียนส่งใบงานก่อน และต้องไม่อยู่ในสถานะส่งกลับแก้ไข จึงจะตรวจและบันทึกคะแนนได้" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WORKSHEET_SUBMISSION_STATE_CHANGED") {
      return NextResponse.json({ error: "สถานะใบงานเปลี่ยนระหว่างบันทึก กรุณาโหลดรายการใหม่แล้วตรวจอีกครั้ง" }, { status: 409 });
    }
    console.error("[AssignmentReview] receive or score update failed:", error);
    return NextResponse.json({ error: "บันทึกการรับงานหรือคะแนนไม่สำเร็จ" }, { status: 500 });
  }
}
