import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const hasProtectedData = (column: {
  scores: { id: string }[];
  _count: {
    pendingFormScores: number;
    formResponseReviews: number;
    destinationColumns: number;
  };
  assignment: {
    groupId: string | null;
    _count: { submissions: number; files: number };
  } | null;
}) =>
  column.scores.length > 0 ||
  column._count.pendingFormScores > 0 ||
  column._count.formResponseReviews > 0 ||
  column._count.destinationColumns > 0 ||
  Boolean(column.assignment && (
    column.assignment.groupId ||
    column.assignment._count.submissions > 0 ||
    column.assignment._count.files > 0
  ));

export async function DELETE(request: Request) {
  const unavailable = await featureAvailabilityResponse("gradebook");
  if (unavailable) return unavailable;

  const session = await auth();
  const ownerId = session?.user?.id;
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((id: unknown) => typeof id === "string" && id.length <= 100))] as string[] : [];
  if (!ids.length || ids.length > 100) return NextResponse.json({ error: "เลือกช่องคะแนน 1–100 ช่องก่อนลบ" }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const columns = await tx.gradeColumn.findMany({
        where: { id: { in: ids }, ownerId },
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

      if (columns.length !== ids.length) {
        return { error: "มีช่องคะแนนบางรายการไม่พบหรือไม่มีสิทธิ์เข้าถึง กรุณาโหลดข้อมูลใหม่", status: 404 as const };
      }
      if (columns.some((column) => column.assignment?.groupId)) {
        return { error: "ช่องคะแนนที่เชื่อมกับงานกลุ่มหลายห้องไม่สามารถลบแยกเพียงห้องเดียวได้", status: 409 as const };
      }
      if (columns.some(hasProtectedData)) {
        return { error: "มีช่องคะแนนที่บันทึกคะแนน ประวัติคำตอบ หรือประวัติส่งงานแล้ว ระบบไม่ลบเพื่อรักษาข้อมูล", status: 409 as const };
      }

      // An empty linked assignment is safe to remove together with its grade column.
      // Assignments with submissions/files are rejected above to prevent cascading data loss.
      const assignmentIds = columns.flatMap((column) => column.assignment ? [column.assignment.id] : []);
      if (assignmentIds.length) {
        await tx.assignment.deleteMany({
          where: { id: { in: assignmentIds }, ownerId },
        });
      }
      const deleted = await tx.gradeColumn.deleteMany({
        where: { id: { in: ids }, ownerId },
      });
      return { deleted: deleted.count };
    }, { isolationLevel: "Serializable" });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ deleted: result.deleted });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") {
      return NextResponse.json({ error: "ข้อมูลมีการเปลี่ยนแปลงระหว่างลบ กรุณาโหลดข้อมูลใหม่แล้วลองอีกครั้ง" }, { status: 409 });
    }
    console.error("[Gradebook] bulk delete columns failed", error);
    return NextResponse.json({ error: "ลบช่องคะแนนไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }
}
