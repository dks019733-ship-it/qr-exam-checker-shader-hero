import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unavailable = await featureAvailabilityResponse("gradebook");
  if (unavailable) return unavailable;

  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const ownerId = session.user.id;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (!body || (!Object.prototype.hasOwnProperty.call(body, "teachingAssignmentId") && !Object.prototype.hasOwnProperty.call(body, "title"))) {
    return NextResponse.json({ error: "กรุณาระบุข้อมูลที่ต้องการแก้ไข" }, { status: 400 });
  }
  const hasTitle = Object.prototype.hasOwnProperty.call(body, "title");
  const nextTitle = typeof body.title === "string" ? body.title.trim() : "";
  if (hasTitle && (!nextTitle || nextTitle.length > 120)) {
    return NextResponse.json({ error: "ชื่องานต้องมี 1–120 ตัวอักษร" }, { status: 400 });
  }
  const hasTeachingAssignmentId = Object.prototype.hasOwnProperty.call(body, "teachingAssignmentId");
  const rawAssignmentId = body.teachingAssignmentId;
  if (hasTeachingAssignmentId && rawAssignmentId !== null && typeof rawAssignmentId !== "string") {
    return NextResponse.json({ error: "รหัสรายวิชาไม่ถูกต้อง" }, { status: 400 });
  }
  const teachingAssignmentId = typeof rawAssignmentId === "string" && rawAssignmentId.trim()
    ? rawAssignmentId.trim()
    : null;

  if (hasTitle && !hasTeachingAssignmentId) {
    const column = await prisma.gradeColumn.findFirst({
      where: { id, ownerId },
      select: { id: true, assignment: { select: { id: true, groupId: true } } },
    });
    if (!column) return NextResponse.json({ error: "ไม่พบช่องคะแนนหรือไม่มีสิทธิ์" }, { status: 404 });
    try {
      await prisma.$transaction(async (tx) => {
        await tx.gradeColumn.update({ where: { id: column.id }, data: { title: nextTitle } });
        if (column.assignment) {
          const assignmentWhere = column.assignment.groupId
            ? { ownerId, groupId: column.assignment.groupId }
            : { ownerId, id: column.assignment.id };
          const linkedAssignments = await tx.assignment.findMany({ where: assignmentWhere, select: { id: true } });
          const assignmentIds = linkedAssignments.map((item) => item.id);
          await tx.assignment.updateMany({ where: { ownerId, id: { in: assignmentIds } }, data: { title: nextTitle } });
          if (assignmentIds.length > 1) {
            await tx.gradeColumn.updateMany({
              where: { ownerId, assignmentId: { in: assignmentIds } },
              data: { title: nextTitle },
            });
          }
        }
      });
      return NextResponse.json({ id: column.id, title: nextTitle });
    } catch (error) {
      console.error("[Gradebook] rename column and linked assignment failed", error);
      return NextResponse.json({ error: "แก้ไขชื่องานไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
    }
  }
  if (!hasTeachingAssignmentId) {
    return NextResponse.json({ error: "กรุณาระบุรายวิชาที่ต้องการเชื่อม" }, { status: 400 });
  }

  const column = await prisma.gradeColumn.findFirst({
    where: { id, ownerId: ownerId },
    select: {
      id: true,
      ownerId: true,
      classId: true,
      assignmentId: true,
      teachingAssignmentId: true,
      examId: true,
      googleFormId: true,
      title: true,
      maxScore: true,
    },
  });
  if (!column) return NextResponse.json({ error: "ไม่พบช่องคะแนนหรือไม่มีสิทธิ์" }, { status: 404 });

  const targetTeachingAssignment = teachingAssignmentId
    ? await prisma.teachingAssignment.findFirst({
        where: { id: teachingAssignmentId, ownerId: ownerId, classId: column.classId },
        select: { id: true, subjectId: true },
      })
    : null;
  if (teachingAssignmentId && !targetTeachingAssignment) {
    return NextResponse.json({ error: "รายวิชาที่เลือกไม่ได้อยู่ในห้องเรียนของช่องคะแนนนี้" }, { status: 400 });
  }

  const linkedAssignment = column.assignmentId
    ? await prisma.assignment.findFirst({
        where: { id: column.assignmentId, ownerId: ownerId, classId: column.classId },
        select: { id: true, groupId: true },
      })
    : null;
  if (column.assignmentId && !linkedAssignment) {
    return NextResponse.json({ error: "ไม่พบงานมอบหมายที่เชื่อมกับช่องคะแนนนี้ กรุณาตรวจสอบข้อมูลก่อนแก้ไข" }, { status: 409 });
  }
  if (linkedAssignment && !teachingAssignmentId) {
    return NextResponse.json({ error: "งานที่แสดงในหน้ามอบหมายต้องผูกรายวิชาไว้เสมอ" }, { status: 400 });
  }

  if (linkedAssignment?.groupId && targetTeachingAssignment) {
    const groupMembers = await prisma.assignment.findMany({
      where: { groupId: linkedAssignment.groupId, ownerId: ownerId },
      select: { id: true, teachingAssignment: { select: { subjectId: true } } },
    });
    if (groupMembers.some((member) =>
      member.id !== linkedAssignment.id && member.teachingAssignment.subjectId !== targetTeachingAssignment.subjectId
    )) {
      return NextResponse.json({ error: "งานกลุ่มหลายห้องต้องใช้รายวิชาเดียวกันทุกห้อง" }, { status: 409 });
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (linkedAssignment) {
        const savedColumn = await tx.gradeColumn.update({
          where: { id: column.id },
          data: { teachingAssignmentId },
          select: { id: true, teachingAssignmentId: true, assignmentId: true },
        });
        const synced = await tx.assignment.updateMany({
          where: { id: linkedAssignment.id, ownerId: ownerId },
          data: { teachingAssignmentId: teachingAssignmentId! },
        });
        if (synced.count !== 1) throw new Error("LINKED_ASSIGNMENT_NOT_UPDATED");
        return savedColumn;
      }

      // A legacy coursework column may have been created before it had a subject.
      // When a teacher assigns its subject later, create and link the published task
      // atomically instead of leaving the gradebook and assignment list out of sync.
      if (!column.examId && teachingAssignmentId) {
        const form = column.googleFormId
          ? await tx.googleForm.findFirst({
              where: { id: column.googleFormId, ownerId },
              select: { responderUrl: true },
            })
          : null;
        if (column.googleFormId && !form?.responderUrl) {
          throw new Error("GOOGLE_FORM_RESPONDER_URL_MISSING");
        }

        const createdAssignment = await tx.assignment.create({
          data: {
            ownerId,
            classId: column.classId,
            teachingAssignmentId,
            title: column.title,
            description: column.googleFormId
              ? "ทำแบบฝึกหัด/แบบทดสอบออนไลน์ผ่าน Google Forms"
              : "งานเก็บคะแนนในชั้นเรียน",
            mode: column.googleFormId ? "GOOGLE_FORM" : "TEACHER_CHECK",
            status: "PUBLISHED",
            googleFormUrl: column.googleFormId ? form!.responderUrl : null,
            maxScore: column.maxScore,
          },
          select: { id: true },
        });
        const linked = await tx.gradeColumn.updateMany({
          where: {
            id: column.id,
            ownerId,
            assignmentId: null,
            examId: null,
          },
          data: { teachingAssignmentId, assignmentId: createdAssignment.id },
        });
        if (linked.count !== 1) throw new Error("GRADE_COLUMN_LINK_CONFLICT");
        return { id: column.id, teachingAssignmentId, assignmentId: createdAssignment.id };
      }

      return tx.gradeColumn.update({
        where: { id: column.id },
        data: { teachingAssignmentId },
        select: { id: true, teachingAssignmentId: true, assignmentId: true },
      });
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "GOOGLE_FORM_RESPONDER_URL_MISSING") {
      return NextResponse.json({ error: "ไม่พบลิงก์ Google Forms สำหรับสร้างงานให้นักเรียน" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "GRADE_COLUMN_LINK_CONFLICT") {
      return NextResponse.json({ error: "ช่องคะแนนนี้ถูกเชื่อมกับงานอื่นแล้ว กรุณาโหลดข้อมูลใหม่" }, { status: 409 });
    }
    console.error("[Gradebook] update teaching assignment and linked task failed", error);
    return NextResponse.json({ error: "เปลี่ยนรายวิชาในสมุดออนไลน์และหน้ามอบหมายไม่สำเร็จ" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const unavailable = await featureAvailabilityResponse("gradebook");
  if (unavailable) return unavailable;

  const session = await auth();
  const ownerId = session?.user?.id;
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const column = await tx.gradeColumn.findFirst({
        where: { id, ownerId },
        select: {
          id: true,
          _count: {
            select: {
              pendingFormScores: true,
              formResponseReviews: true,
              destinationColumns: true,
            },
          },
          scores: { where: { score: { not: null } }, select: { id: true }, take: 1 },
          assignment: {
            select: {
              id: true,
              groupId: true,
              _count: { select: { submissions: true, files: true } },
            },
          },
        },
      });
      if (!column) return { error: "ไม่พบช่องคะแนนหรือไม่มีสิทธิ์เข้าถึง", status: 404 as const };
      if (column.assignment?.groupId) {
        return { error: "งานกลุ่มที่เชื่อมหลายห้องไม่สามารถลบแยกเพียงห้องเดียวได้", status: 409 as const };
      }
      if (
        column.scores.length > 0 ||
        column._count.pendingFormScores > 0 ||
        column._count.formResponseReviews > 0 ||
        column._count.destinationColumns > 0 ||
        Boolean(column.assignment && (
          column.assignment._count.submissions > 0 ||
          column.assignment._count.files > 0
        ))
      ) {
        return { error: "ช่องคะแนนนี้มีคะแนนหรือประวัติการส่งงาน/ตรวจคำตอบอยู่ ระบบไม่ลบเพื่อป้องกันข้อมูลสูญหาย", status: 409 as const };
      }

      // Keep single-column deletion consistent with the bulk-delete API.
      // Empty, non-group assignments can be removed atomically with their grade column.
      if (column.assignment) {
        await tx.assignment.deleteMany({ where: { id: column.assignment.id, ownerId } });
      }
      const deleted = await tx.gradeColumn.deleteMany({ where: { id: column.id, ownerId } });
      if (deleted.count !== 1) throw new Error("GRADE_COLUMN_DELETE_CONFLICT");
      return { ok: true as const };
    }, { isolationLevel: "Serializable" });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") {
      return NextResponse.json({ error: "ข้อมูลมีการเปลี่ยนแปลงระหว่างลบ กรุณาโหลดข้อมูลใหม่แล้วลองอีกครั้ง" }, { status: 409 });
    }
    console.error("[Gradebook] delete single column failed", error);
    return NextResponse.json({ error: "ลบช่องคะแนนไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }
}
