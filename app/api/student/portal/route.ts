import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyStudentToken } from "@/lib/student-token";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("student_token")?.value;
    if (!token) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
    }

    const payload = verifyStudentToken(token);
    if (!payload?.studentId) {
      return NextResponse.json({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, { status: 401 });
    }

    const student = await prisma.student.findUnique({
      where: { id: payload.studentId, isActive: true },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            owner: { select: { id: true, name: true, defaultLearningArea: true } },
          },
        },
      },
    });

    if (!student) {
      return NextResponse.json({ error: "ไม่พบข้อมูลนักเรียน" }, { status: 404 });
    }

    // Fetch all grade columns in this class with related exam, Google Form, and teaching assignments
    const [columns, classTeachingAssignments] = await Promise.all([
      prisma.gradeColumn.findMany({
      where: { classId: student.classId, ownerId: student.class.owner.id },
      include: {
        exam: {
          select: { id: true, title: true, subject: true, _count: { select: { questions: true } } },
        },
        googleForm: {
          select: {
            id: true,
            responderUrl: true,
            material: {
              select: { title: true, subject: true, topic: true },
            },
          },
        },
        teachingAssignment: {
          include: {
            subject: { select: { code: true, name: true } },
          },
        },
        scores: {
          where: { studentId: student.id },
          select: { score: true },
        },
      },
      orderBy: [{ period: "asc" }, { createdAt: "desc" }],
      }),
      prisma.teachingAssignment.findMany({
        where: { classId: student.classId, ownerId: student.class.owner.id },
        include: {
          subject: { select: { id: true, code: true, name: true } },
          owner: { select: { name: true } },
        },
      }),
    ]);

    // Build lookup indexes once. The previous per-column find/filter scans made
    // large classrooms increasingly expensive (columns × teaching assignments).
    const normalizeSubject = (value: string) => value.trim().toLocaleLowerCase("th-TH");
    const teachingAssignmentById = new Map(classTeachingAssignments.map((assignment) => [assignment.id, assignment]));
    const teachingAssignmentsBySubject = new Map<string, Set<(typeof classTeachingAssignments)[number]>>();
    for (const assignment of classTeachingAssignments) {
      for (const subjectValue of [assignment.subject.code, assignment.subject.name]) {
        const key = normalizeSubject(subjectValue);
        if (!key) continue;
        const matches = teachingAssignmentsBySubject.get(key) ?? new Set<(typeof classTeachingAssignments)[number]>();
        matches.add(assignment);
        teachingAssignmentsBySubject.set(key, matches);
      }
    }

    const resolvedTeachingAssignments = new Map<string, (typeof classTeachingAssignments)[number] | null>();
    const resolveTeachingAssignment = (column: (typeof columns)[number]) => {
      if (resolvedTeachingAssignments.has(column.id)) return resolvedTeachingAssignments.get(column.id) ?? null;

      // Only trust links that resolve to an assignment owned by this teacher in this student's classroom.
      const ownedClassAssignment = column.teachingAssignment
        ? teachingAssignmentById.get(column.teachingAssignment.id) ?? null
        : null;
      if (ownedClassAssignment) {
        resolvedTeachingAssignments.set(column.id, ownedClassAssignment);
        return ownedClassAssignment;
      }

      const legacySubject = normalizeSubject(column.exam?.subject || column.googleForm?.material?.subject || "");
      const matches = legacySubject ? teachingAssignmentsBySubject.get(legacySubject) : undefined;
      const resolved = matches?.size === 1 ? Array.from(matches)[0] : null;
      resolvedTeachingAssignments.set(column.id, resolved);
      return resolved;
    };

    const teacherDefault = student.class.owner?.name || "ครูผู้สอน";

    // Map each column to an assignment task
    // Exam-linked grade columns are exam results, not coursework or homework tasks in the student portal.
    const assignments = columns.filter((col) => !col.examId && !col.assignmentId).map((col) => {
      const studentScore = col.scores[0]?.score ?? null;
      const isSubmitted = studentScore !== null;

      const teachingAssignment = resolveTeachingAssignment(col);
      const subjectName =
        teachingAssignment?.subject?.name ||
        col.exam?.subject ||
        col.googleForm?.material?.subject ||
        "วิชาทั่วไป";
      const subjectCode = teachingAssignment?.subject?.code || "";
      const subjectLabel = subjectCode ? `${subjectCode} · ${subjectName}` : subjectName;

      const teacherName =
        teachingAssignment?.owner?.name ||
        student.class.owner?.name ||
        "ครูประจำวิชา";

      let taskType = "ใบงาน";
      let actionUrl: string | null = null;
      let desc = "งานเก็บคะแนนในชั้นเรียน";

      if (col.googleForm?.responderUrl) {
        taskType = "Google Form";
        actionUrl = col.googleForm.responderUrl;
        desc = "ทำแบบฝึกหัด/แบบทดสอบออนไลน์ผ่าน Google Forms";
      } else if (col.examId) {
        taskType = "แบบทดสอบ";
        desc = `แบบทดสอบวัดผลในชั้นเรียน ${col.exam?._count?.questions ? `(${col.exam._count.questions} ข้อ)` : ""}`;
      }

      const periodLabel = col.period === "AFTER_MIDTERM" ? "หลังกลางภาค" : "ก่อนกลางภาค";

      return {
        id: col.id,
        subject: subjectLabel,
        teacher: teacherName,
        title: col.title,
        dueDate: periodLabel,
        status: isSubmitted ? ("submitted" as const) : ("pending" as const),
        score: isSubmitted
          ? `${Math.min(Math.max(studentScore ?? 0, 0), col.maxScore)}/${col.maxScore}`
          : undefined,
        bonusScore: Math.max((studentScore ?? 0) - col.maxScore, 0),
        rawScore: studentScore,
        maxScore: col.maxScore,
        points: `${col.maxScore} คะแนน`,
        type: taskType,
        priority: isSubmitted ? ("low" as const) : ("high" as const),
        desc,
        actionUrl,
        period: col.period,
        createdAt: col.createdAt.toISOString(),
      };
    });

    // Non-exam gradebook columns are coursework. The teacher's MIDTERM (legacy enum)
    // period is labelled "ก่อนกลางภาค" in the gradebook; AFTER_MIDTERM is "หลังกลางภาค".
    // Exam-linked columns (examId) are kept separate and are not shown in this coursework summary.
    const subjectMap = new Map<
      string,
      {
        subject: string;
        teacher: string;
        courseworkScore: number;
        courseworkBonus: number;
        courseworkMax: number;
        courseworkItems: {
          id: string;
          title: string;
          period: string;
          score: number | null;
          earnedScore: number;
          bonusScore: number;
          maxScore: number;
        }[];
      }
    >();

    for (const col of columns) {
      // A column linked to an Exam is an exam score, not coursework.
      if (col.examId) continue;
      const studentScore = col.scores[0]?.score ?? null;

      const teachingAssignment = resolveTeachingAssignment(col);
      const subjectName =
        teachingAssignment?.subject?.name ||
        col.exam?.subject ||
        col.googleForm?.material?.subject ||
        "วิชาทั่วไป";
      const subjectCode = teachingAssignment?.subject?.code || "";
      const subjectLabel = subjectCode ? `${subjectCode} · ${subjectName}` : subjectName;
      const legacySubject = normalizeSubject(col.exam?.subject || col.googleForm?.material?.subject || "");
      const legacyMatches = legacySubject ? teachingAssignmentsBySubject.get(legacySubject) : undefined;
      const subjectKey = teachingAssignment?.id
        || (legacySubject && (!legacyMatches || legacyMatches.size === 0) ? `legacy:${legacySubject}` : `unlinked:${col.id}`);

      const teacherName = teachingAssignment?.owner?.name || teacherDefault;

      if (!subjectMap.has(subjectKey)) {
        subjectMap.set(subjectKey, {
          subject: subjectLabel,
          teacher: teacherName,
          courseworkScore: 0,
          courseworkBonus: 0,
          courseworkMax: 0,
          courseworkItems: [],
        });
      }

      const entry = subjectMap.get(subjectKey)!;
      // Keep the entered score unchanged in storage, but cap earned coursework at
      // the column maximum and classify only the excess as separate bonus points.
      const earnedScore = Math.min(Math.max(studentScore ?? 0, 0), col.maxScore);
      const bonusScore = Math.max((studentScore ?? 0) - col.maxScore, 0);
      entry.courseworkScore += earnedScore;
      entry.courseworkBonus += bonusScore;
      entry.courseworkMax += col.maxScore;
      entry.courseworkItems.push({
        id: col.id,
        title: col.title,
        period: col.period,
        score: studentScore,
        earnedScore,
        bonusScore,
        maxScore: col.maxScore,
      });
    }

    const scores = Array.from(subjectMap.values()).map((item) => ({
      subject: item.subject,
      teacher: item.teacher,
      coursework: item.courseworkMax > 0
        ? `${Number(item.courseworkScore.toFixed(2))}/${Number(item.courseworkMax.toFixed(2))}`
        : "—",
      courseworkScore: Number(item.courseworkScore.toFixed(2)),
      courseworkBonus: Number(item.courseworkBonus.toFixed(2)),
      courseworkMax: Number(item.courseworkMax.toFixed(2)),
      courseworkItems: item.courseworkItems,
    }));

    // Calculate overall stats
    const courseworkColumns = columns.filter((column) => !column.examId);
    const totalTasks = courseworkColumns.length;
    const pendingTasks = courseworkColumns.filter((column) => column.scores[0]?.score == null).length;
    const submittedTasks = totalTasks - pendingTasks;
    const totalEarned = courseworkColumns.reduce(
      (sum, column) => sum + Math.min(Math.max(column.scores[0]?.score ?? 0, 0), column.maxScore),
      0,
    );
    const totalBonus = courseworkColumns.reduce(
      (sum, column) => sum + Math.max((column.scores[0]?.score ?? 0) - column.maxScore, 0),
      0,
    );
    const totalMax = courseworkColumns.reduce((sum, column) => sum + column.maxScore, 0);

    // Dynamic announcements
    const announcements = [
      {
        id: 1,
        title: "ระบบตรวจสอบงานและผลคะแนนเปิดใช้งานแล้ว",
        teacher: "ระบบสารสนเทศ งานของครู",
        time: "วันนี้",
        detail: `ยินดีต้อนรับนักเรียนห้อง ${student.class.name} ทุกคนเข้าสู่ระบบเช็กงานค้างและสรุปคะแนนเก็บ`,
      },
      ...(pendingTasks > 0
        ? [
            {
              id: 2,
              title: `คุณมีงานค้างที่ยังไม่ได้ส่งทั้งหมด ${pendingTasks} งาน`,
              teacher: teacherDefault,
              time: "อัปเดตล่าสุด",
              detail: "กรุณาตรวจสอบรายชื่องานในแท็บ 'งานค้าง / การบ้าน' และรีบดำเนินการส่งเพื่อไม่ให้เสียคะแนนเก็บนะครับ",
            },
          ]
        : [
            {
              id: 2,
              title: "🎉 ยอดเยี่ยมมาก! ส่งงานครบทุกชิ้นแล้ว",
              teacher: teacherDefault,
              time: "อัปเดตล่าสุด",
              detail: "คุณไม่มีงานค้างส่งในระบบในขณะนี้ หมั่นทบทวนบทเรียนเพื่อเตรียมพร้อมสำหรับการสอบนะครับ",
            },
          ]),
    ];

    const uniqueSubjects = Array.from(new Set(assignments.map((a) => a.subject))).filter(Boolean);

    return NextResponse.json({
      student: {
        id: student.studentNo,
        dbId: student.id,
        name: student.name,
        no: student.rollNo,
        class: student.class.name,
        school: student.class.owner?.defaultLearningArea || "งานของครู",
        rank: `ห้อง ${student.class.name}`,
        courseworkScore: (() => {
          const earned = scores.reduce((sum, item) => sum + item.courseworkScore, 0);
          const maximum = scores.reduce((sum, item) => sum + item.courseworkMax, 0);
          return maximum > 0
            ? `${Number(earned.toFixed(2))}/${Number(maximum.toFixed(2))}`
            : "—";
        })(),
        courseworkBonusScore: Number(scores.reduce((sum, item) => sum + item.courseworkBonus, 0).toFixed(2)).toString(),
      },
      summary: {
        totalTasks,
        pendingCount: pendingTasks,
        submittedCount: submittedTasks,
        totalScore: Number(totalEarned.toFixed(2)),
        bonusScore: Number(totalBonus.toFixed(2)),
        maxScore: Number(totalMax.toFixed(2)),
      },
      subjects: ["ทั้งหมด", ...uniqueSubjects],
      assignments,
      scores,
      announcements,
    });
  } catch (error) {
    console.error("[StudentPortal] error:", error);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูลงานได้" }, { status: 500 });
  }
}
