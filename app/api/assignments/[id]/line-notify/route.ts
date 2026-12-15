import { NextResponse } from "next/server";
import { featureAvailabilityResponse } from "@/lib/feature-availability";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pushLineMessages } from "@/lib/line-guardian";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const unavailable = await featureAvailabilityResponse("assignments");
  if (unavailable) return unavailable;
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบครู" }, { status: 401 });
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) {
    return NextResponse.json({ error: "ยังไม่ได้ตั้งค่า LINE Messaging API ในระบบ" }, { status: 503 });
  }

  const { id } = await context.params;
  const assignment = await prisma.assignment.findFirst({
    where: { id, ownerId: session.user.id, status: "PUBLISHED" },
    select: {
      id: true,
      title: true,
      dueAt: true,
      classId: true,
      classroom: { select: { name: true } },
    },
  });
  if (!assignment) return NextResponse.json({ error: "ไม่พบงานที่เผยแพร่แล้วหรือไม่มีสิทธิ์เข้าถึง" }, { status: 404 });

  const students = await prisma.student.findMany({
    where: { classId: assignment.classId, isActive: true },
    select: { lineUserId: true },
  });
  const linkedIds = students.flatMap((student) => student.lineUserId ? [student.lineUserId] : []);
  const unlinkedCount = students.length - linkedIds.length;
  if (!linkedIds.length) {
    return NextResponse.json({ error: "ยังไม่มีนักเรียนในห้องนี้ผูกบัญชี LINE OA", linked: 0, unlinked: unlinkedCount }, { status: 409 });
  }

  const origin = new URL(request.url).origin.replace(/\/$/, "");
  const assignmentUrl = origin + "/student?assignmentId=" + encodeURIComponent(assignment.id);
  const dueText = assignment.dueAt
    ? new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }).format(assignment.dueAt)
    : "ไม่กำหนด";
  const message = [
    "มีงานใหม่จากครู",
    "ห้อง " + assignment.classroom.name,
    "งาน: " + assignment.title,
    "กำหนดส่ง: " + dueText,
    "เปิดงานและเข้าสู่ระบบนักเรียน: " + assignmentUrl,
    "หากยังไม่ได้เข้าสู่ระบบ กรุณาใช้บัญชีนักเรียนเดิม",
  ].join("\n");

  const result = await pushLineMessages(linkedIds, message);
  return NextResponse.json({
    ok: result.failed === 0,
    totalStudents: students.length,
    linkedStudents: linkedIds.length,
    sent: result.sent,
    failed: result.failed,
    unlinked: unlinkedCount,
    assignmentUrl,
  }, { status: result.failed ? 502 : 200 });
}
