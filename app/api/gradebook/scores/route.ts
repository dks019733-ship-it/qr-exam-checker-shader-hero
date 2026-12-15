import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withLegacyWorksheetSchemaFallback } from "@/lib/gradebook-schema";

export async function PUT(request: Request) {
  const unavailable = await featureAvailabilityResponse("gradebook");
  if (unavailable) return unavailable;

  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const columnId = typeof body?.columnId === "string" ? body.columnId : "";
  const studentId = typeof body?.studentId === "string" ? body.studentId : "";
  const score = body?.score === null || body?.score === "" ? null : Number(body?.score);
  if (!columnId || !studentId || (score !== null && !Number.isFinite(score))) return NextResponse.json({ error: "คะแนนไม่ถูกต้อง" }, { status: 400 });
  const where = { id: columnId, ownerId: session.user.id };
  const column = await withLegacyWorksheetSchemaFallback(
    () => prisma.gradeColumn.findFirst({ where, select: { id: true, classId: true, assignmentId: true, maxScore: true, assignment: { select: { worksheetMaterialId: true } } } }),
    async () => {
      const legacyColumn = await prisma.gradeColumn.findFirst({ where, select: { id: true, classId: true, assignmentId: true, maxScore: true } });
      return legacyColumn ? { ...legacyColumn, assignment: null } : null;
    },
  );
  if (!column) return NextResponse.json({ error: "ไม่พบช่องคะแนน" }, { status: 404 });
  const student = await prisma.student.findFirst({ where: { id: studentId, classId: column.classId, isActive: true }, select: { id: true } });
  if (!student) return NextResponse.json({ error: "นักเรียนไม่ได้อยู่ในห้องนี้" }, { status: 400 });
  if (column.assignment?.worksheetMaterialId && score !== null) {
    const submission = column.assignmentId
      ? await prisma.submission.findUnique({
          where: { assignmentId_studentId: { assignmentId: column.assignmentId, studentId } },
          select: { response: true, status: true },
        })
      : null;
    if (!submission?.response || submission.status !== "REVIEWED") {
      return NextResponse.json({ error: "ต้องให้ครูตรวจและอนุมัติใบงานก่อน จึงจะแก้คะแนนในช่องนี้ได้" }, { status: 409 });
    }
    if (score > column.maxScore) {
      return NextResponse.json({ error: "คะแนนเกินคะแนนเต็มของใบงาน" }, { status: 400 });
    }
  }
  if (score === null) {
    // A cleared cell is not a score record. Removing the row also keeps empty
    // grade columns eligible for deletion without weakening score protection.
    await prisma.gradeScore.deleteMany({ where: { columnId, studentId } });
    return NextResponse.json({ ok: true, score: null });
  }

  const saved = await prisma.gradeScore.upsert({
    where: { columnId_studentId: { columnId, studentId } },
    create: { columnId, studentId, score, manualOverride: true },
    update: { score, manualOverride: true },
  });
  return NextResponse.json(saved);
}
