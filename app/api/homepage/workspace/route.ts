import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function dateLabel(value: Date) {
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium" }).format(value);
}

function assignmentStatusLabel(status: string) {
  if (status === "PUBLISHED") return "เผยแพร่แล้ว";
  if (status === "CLOSED") return "ปิดรับแล้ว";
  return "ฉบับร่าง";
}

function examStatusLabel(status: string) {
  const labels: Record<string, string> = {
    DRAFT: "ฉบับร่าง",
    READY: "พร้อมตรวจ",
    CHECKING: "กำลังตรวจ",
    REVIEW: "รอตรวจทาน",
    CONFIRMED: "ยืนยันผลแล้ว",
    ARCHIVED: "เก็บถาวร",
  };
  return labels[status] || "ไม่ทราบสถานะ";
}

export async function GET() {
  const session = await auth();
  const ownerId = session?.user?.id;
  if (!ownerId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const [
    user, classes, attendanceSessions, assignments, teachingAssignments,
    exams, answerSheetTemplate, googleForms, gradeColumns, generatedMaterials,
  ] = await Promise.all([
    // Keep folder data available during Preview if its database has not received
    // the additive theme-preference migration yet.
    prisma.user.findUnique({ where: { id: ownerId }, select: { themePreference: true } }).catch(() => null),
    prisma.class.findMany({
      where: { ownerId },
      select: { id: true, name: true, updatedAt: true, _count: { select: { students: true } } },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
    prisma.attendanceSession.findMany({
      where: { ownerId },
      select: {
        id: true, date: true, period: true, topic: true,
        classroom: { select: { name: true } },
        records: { select: { status: true } },
      },
      orderBy: [{ date: "desc" }, { period: "desc" }],
      take: 4,
    }),
    prisma.assignment.findMany({
      where: { ownerId },
      select: {
        id: true, title: true, status: true,
        classroom: { select: { name: true } },
        _count: { select: { submissions: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
    prisma.teachingAssignment.findMany({
      where: { ownerId },
      select: {
        id: true,
        subject: { select: { code: true, name: true } },
        classroom: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
    prisma.exam.findMany({
      where: { ownerId },
      select: {
        id: true, title: true, subject: true, status: true,
        class: { select: { name: true } },
        _count: { select: { attempts: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
    prisma.answerSheetTemplate.findUnique({
      where: { ownerId },
      select: { schoolName: true, examTitle: true, questionCount: true },
    }),
    prisma.googleForm.findMany({
      where: { ownerId },
      select: {
        createdAt: true,
        material: { select: { title: true, subject: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.gradeColumn.findMany({
      where: { ownerId },
      select: {
        id: true, title: true, period: true, maxScore: true,
        classroom: { select: { name: true } },
        _count: { select: { scores: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
    prisma.generatedMaterial.findMany({
      where: { ownerId, kind: "document" },
      select: { id: true, title: true, subject: true, status: true },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
  ]);

  const attendanceItems = attendanceSessions.map((item) => {
    const present = item.records.filter((record) => record.status === "PRESENT").length;
    const late = item.records.filter((record) => record.status === "LATE").length;
    return {
      name: `${item.classroom.name} · ${item.topic.trim() || `เช็กชื่อคาบ ${item.period}`}`,
      meta: `${dateLabel(item.date)} · มา ${present}/${item.records.length} · สาย ${late}`,
      href: "/dashboard/attendance",
    };
  });

  const folders = {
    "classroom-students": classes.map((item) => ({
      name: item.name,
      meta: `${item._count.students} คน · อัปเดต ${dateLabel(item.updatedAt)}`,
      href: "/dashboard/classes",
    })),
    attendance: attendanceItems,
    assignments: assignments.map((item) => ({
      name: item.title,
      meta: `${item.classroom.name} · ส่งแล้ว ${item._count.submissions} · ${assignmentStatusLabel(item.status)}`,
      href: `/dashboard/assignments/${item.id}`,
    })),
    subjects: teachingAssignments.map((item) => ({
      name: [item.subject.code, item.subject.name].filter(Boolean).join(" "),
      meta: `ห้อง ${item.classroom.name}`,
      href: "/dashboard/subjects",
    })),
    "exam-manager": exams.map((item) => ({
      name: item.title,
      meta: `${item.subject || item.class?.name || "ข้อสอบ"} · ${item._count.attempts} ผลสอบ`,
      href: "/dashboard/exams",
    })),
    "qr-grader": exams.map((item) => ({
      name: item.title,
      meta: `${item._count.attempts} ใบคำตอบ · ${examStatusLabel(item.status)}`,
      href: "/dashboard/scan",
    })),
    "answer-sheet": answerSheetTemplate ? [{
      name: answerSheetTemplate.examTitle || "ตั้งค่ากระดาษคำตอบ",
      meta: `${answerSheetTemplate.questionCount} ข้อ · ${answerSheetTemplate.schoolName}`,
    }] : [],
    "google-forms": googleForms.map((item) => ({
      name: item.material.title,
      meta: `Google Forms · ${item.material.subject || "ไม่ระบุรายวิชา"} · ${dateLabel(item.createdAt)}`,
      href: "/dashboard/google-forms",
    })),
    gradebook: gradeColumns.map((item) => ({
      name: `${item.title} · ${item.classroom.name}`,
      meta: `${item.period === "MIDTERM" ? "กลางภาค" : item.period === "AFTER_MIDTERM" ? "ปลายภาค" : "ก่อนกลางภาค"} · เต็ม ${item.maxScore} · ${item._count.scores} คะแนน`,
      href: `/dashboard/gradebook/review/${item.id}`,
    })),
    "documents-worksheets": generatedMaterials.map((item) => ({
      name: item.title,
      meta: `${item.subject || "เอกสารและใบงาน"} · ${item.status === "approved" ? "อนุมัติแล้ว" : "รอตรวจทาน"}`,
      href: `/dashboard/ai/materials/${item.id}`,
    })),
  };

  return NextResponse.json({
    themePreference: user?.themePreference === "dark" ? "dark" : "light",
    folders,
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function PATCH(request: Request) {
  const session = await auth();
  const ownerId = session?.user?.id;
  if (!ownerId) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const body = await request.json().catch(() => null);
  const themePreference = body?.themePreference;
  if (themePreference !== "light" && themePreference !== "dark") {
    return NextResponse.json({ error: "ค่าโหมดสีไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    await prisma.user.update({
      where: { id: ownerId },
      data: { themePreference },
      select: { id: true },
    });
  } catch {
    return NextResponse.json(
      { error: "ฐานข้อมูลยังไม่พร้อมบันทึกการตั้งค่านี้ กรุณาลองอีกครั้งภายหลัง" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json({ themePreference }, { headers: { "Cache-Control": "no-store" } });
}
