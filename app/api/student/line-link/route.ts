import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyStudentToken } from "@/lib/student-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getStudent() {
  const token = (await cookies()).get("student_token")?.value;
  const payload = token ? verifyStudentToken(token) : null;
  if (!payload?.studentId || !payload.classId) return null;
  return prisma.student.findFirst({
    where: { id: payload.studentId, classId: payload.classId, isActive: true },
    select: { id: true, lineUserId: true },
  });
}

export async function GET() {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบนักเรียน" }, { status: 401 });
  return NextResponse.json({ linked: Boolean(student.lineUserId) });
}

export async function POST() {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบนักเรียน" }, { status: 401 });
  if (student.lineUserId) return NextResponse.json({ error: "บัญชีนักเรียนนี้ผูก LINE OA แล้ว" }, { status: 409 });

  const code = randomBytes(16).toString("hex");
  const tokenHash = createHash("sha256").update(code).digest("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.student.update({
    where: { id: student.id },
    data: { lineLinkTokenHash: tokenHash, lineLinkExpiresAt: expiresAt },
  });

  return NextResponse.json({
    code,
    expiresAt: expiresAt.toISOString(),
    instruction: "เปิดแชต LINE Official Account ของโรงเรียน แล้วส่งข้อความ: ผูกบัญชี " + code,
  });
}
