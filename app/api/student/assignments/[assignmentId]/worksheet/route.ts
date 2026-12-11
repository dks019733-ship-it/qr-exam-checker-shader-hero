import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyStudentToken } from "@/lib/student-token";

type RouteContext = { params: Promise<{ assignmentId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;

  const cookieStore = await cookies();
  const token = cookieStore.get("student_token")?.value;
  const payload = token ? verifyStudentToken(token) : null;
  if (!payload?.studentId || !payload.classId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบนักเรียนใหม่อีกครั้ง" }, { status: 401 });
  }

  const { assignmentId } = await context.params;
  const body = await request.json().catch(() => null);
  const rawAnswers = body?.answers;
  if (!rawAnswers || typeof rawAnswers !== "object" || Array.isArray(rawAnswers)) {
    return NextResponse.json({ error: "รูปแบบคำตอบไม่ถูกต้อง" }, { status: 400 });
  }

  const [student, assignment] = await Promise.all([
    prisma.student.findFirst({
      where: { id: payload.studentId, classId: payload.classId, isActive: true },
      select: { id: true, classId: true },
    }),
    prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        classId: payload.classId,
        status: "PUBLISHED",
        mode: "TEACHER_CHECK",
        worksheetMaterialId: { not: null },
      },
      select: {
        id: true,
        classId: true,
        worksheetMaterial: { select: { id: true, status: true, kind: true, documentType: true, content: true } },
      },
    }),
  ]);

  if (!student || !assignment?.worksheetMaterial ||
      assignment.worksheetMaterial.status !== "approved" ||
      assignment.worksheetMaterial.kind !== "document" ||
      assignment.worksheetMaterial.documentType !== "ใบงาน") {
    return NextResponse.json({ error: "ไม่พบใบงาน หรือไม่มีสิทธิ์ส่งใบงานนี้" }, { status: 404 });
  }

  const materialContent = assignment.worksheetMaterial.content && typeof assignment.worksheetMaterial.content === "object" && !Array.isArray(assignment.worksheetMaterial.content)
    ? assignment.worksheetMaterial.content as { sections?: { items?: string[] }[] }
    : null;
  if (!materialContent) {
    return NextResponse.json({ error: "โครงสร้างใบงานไม่ถูกต้อง กรุณาแจ้งครูผู้สอน" }, { status: 409 });
  }
  const allowedKeys = new Set<string>();
  for (const [sectionIndex, section] of (materialContent.sections || []).entries()) {
    for (const [itemIndex] of (section.items || []).entries()) {
      allowedKeys.add(sectionIndex + "_" + itemIndex);
    }
  }
  const entries = Object.entries(rawAnswers as Record<string, unknown>);
  if (!allowedKeys.size || allowedKeys.size > 200 || entries.length !== allowedKeys.size ||
      entries.some(([key, value]) => !allowedKeys.has(key) || typeof value !== "string" || value.length > 6000)) {
    return NextResponse.json({ error: "คำตอบไม่ตรงกับใบงาน หรือมีข้อความยาวเกินกำหนด" }, { status: 400 });
  }

  const answers: Record<string, string> = {};
  let totalCharacters = 0;
  for (const key of allowedKeys) {
    const value = (rawAnswers as Record<string, string>)[key];
    if (typeof value !== "string" || !value.trim()) {
      return NextResponse.json({ error: "กรุณาตอบคำถามให้ครบทุกข้อก่อนส่งงาน" }, { status: 400 });
    }
    totalCharacters += value.trim().length;
    if (totalCharacters > 100000) {
      return NextResponse.json({ error: "คำตอบรวมยาวเกินกำหนด กรุณาย่อข้อความก่อนส่ง" }, { status: 400 });
    }
    answers[key] = value.trim();
  }

  try {
    const existing = await prisma.submission.findUnique({
      where: { assignmentId_studentId: { assignmentId, studentId: student.id } },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== "RETURNED") {
      return NextResponse.json({ error: "ส่งใบงานแล้ว ไม่สามารถแก้ไขคำตอบได้ หากต้องแก้ไขให้รอครูส่งงานกลับ" }, { status: 409 });
    }

    const now = new Date();
    const saved = existing
      ? await prisma.submission.updateMany({
          where: { id: existing.id, assignmentId, studentId: student.id, status: "RETURNED" },
          data: { response: answers, status: "SUBMITTED", submittedAt: now, score: null, feedback: "", reviewedAt: null },
        })
      : await prisma.submission.create({
          data: { assignmentId, studentId: student.id, response: answers, status: "SUBMITTED", submittedAt: now },
          select: { id: true },
        });

    if (existing && "count" in saved && saved.count !== 1) {
      return NextResponse.json({ error: "สถานะใบงานเปลี่ยนระหว่างส่ง กรุณาโหลดหน้าใหม่" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: "SUBMITTED", submittedAt: now.toISOString() });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "ระบบรับคำตอบนี้ไปแล้ว กรุณาโหลดหน้าใหม่" }, { status: 409 });
    }
    console.error("[StudentWorksheet] submit failed:", error);
    return NextResponse.json({ error: "ส่งใบงานไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }
}
