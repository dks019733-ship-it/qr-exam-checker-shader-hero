"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { compressImageBalanced } from "@/lib/client-file-compression";
import { motion, AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  ArrowRight,
  Sparkles,
  ChevronDown,
  ShieldCheck,
  KeyRound,
  Hash,
  School,
  FileText,
  PieChart,
  LogOut,
  Bell,
  Upload,
  ChevronRight,
  Trophy,
  Flame,
  Search,
  BookmarkCheck,
  Zap,
  CheckCircle,
  Calendar,
  ExternalLink,
  Link2,
  RotateCw,
  AlertCircle,
} from "lucide-react";

const STUDENT_WELCOME_MESSAGES = {
  complete: [
    "ยอดเยี่ยมมาก! ตอนนี้คุณส่งงานครบแล้ว รักษาความสม่ำเสมอแบบนี้ต่อไปนะ",
    "ขอบคุณที่รับผิดชอบงานของตนเองได้ดี ตอนนี้ไม่มีงานค้างในระบบแล้ว",
    "ทำได้ดีมาก! คุณจัดการงานที่ได้รับมอบหมายครบถ้วนแล้ว อย่าลืมทบทวนบทเรียนด้วยนะ",
    "ขอชื่นชมในความตั้งใจ ตอนนี้คุณไม่มีงานที่รอส่งในระบบแล้ว",
  ],
  pending: [
    "ยังมีงานที่ต้องส่งอยู่นะ ลองจัดลำดับงานและทยอยทำทีละชิ้น คุณทำได้",
    "ขอเป็นกำลังใจให้จัดการงานที่เหลือ หากติดปัญหาสามารถปรึกษาครูผู้สอนได้",
    "อย่าลืมตรวจสอบกำหนดส่งของแต่ละวิชา วางแผนส่งงานล่วงหน้าเพื่อไม่ให้พลาดกำหนดนะ",
  ],
  urgent: [
    "ขณะนี้มีงานค้างหลายรายการ แนะนำให้ตรวจสอบและทยอยส่งโดยเร็ว หากส่งไม่ทันควรปรึกษาครูผู้สอน",
    "มีงานที่ยังไม่ส่งตั้งแต่ 3 รายการขึ้นไป โปรดวางแผนจัดการงานตามกำหนด เพราะอาจกระทบคะแนนและการพิจารณาผลการเรียน (มส.) ตามเกณฑ์รายวิชา",
    "ขอแจ้งเตือนด้วยความห่วงใย กรุณาตรวจสอบงานค้างและกำหนดส่ง หากมีข้อขัดข้องให้ติดต่อครูผู้สอนเพื่อหาทางแก้ไข",
  ],
};

function chooseStudentWelcomeMessage(pendingCount: number, previousMessage: string) {
  const category = pendingCount >= 3 ? "urgent" : pendingCount > 0 ? "pending" : "complete";
  const messages = STUDENT_WELCOME_MESSAGES[category];
  const available = messages.filter((message) => message !== previousMessage);
  const choices = available.length ? available : messages;
  return choices[Math.floor(Math.random() * choices.length)];
}

interface StudentProfile {
  id: string;
  dbId?: string;
  name: string;
  no: string;
  class: string;
  school: string;
  rank?: string;
  courseworkScore: string;
  courseworkBonusScore: string;
}

interface AssignmentItem {
  id: string;
  groupId?: string | null;
  subject: string;
  teacher: string;
  title: string;
  dueDate: string;
  status: "pending" | "submitted";
  score?: string;
  bonusScore?: number;
  rawScore?: number | null;
  maxScore: number | null;
  points: string;
  type: string;
  priority: "high" | "medium" | "low";
  desc: string;
  actionUrl?: string | null;
  resourceUrl?: string | null;
  period?: string;
  createdAt?: string;
  assignmentId?: string;
  gradeColumnId?: string | null;
  mode?: "TEACHER_CHECK" | "SYSTEM_UPLOAD" | "GOOGLE_FORM";
  dueAt?: string | null;
  files?: { id: string; fileName: string; contentType: string; sizeBytes: number }[];
  worksheet?: { id: string; title: string; content: { instructions?: string; sections?: { heading: string; body: string; items?: string[]; responseLines?: number }[] } } | null;
  submission?: {
    id: string;
    status: string;
    submittedAt: string;
    isLate: boolean;
    score: number | null;
    feedback: string;
    response?: Record<string, string> | null;
    worksheetPdfStatus?: string;
    worksheetPdfRevision?: number;
    revisions?: { id: string; revision: number; submittedAt: string; pdfStatus: string; files: { id: string; fileName: string; contentType: string; sizeBytes: number; kind?: "UPLOAD" | "WORKSHEET_PDF"; revision?: number | null }[] }[];
    files: { id: string; fileName: string; contentType: string; sizeBytes: number; kind?: "UPLOAD" | "WORKSHEET_PDF"; revision?: number | null }[];
  } | null;
}

interface ScoreSummaryItem {
  subject: string;
  teacher: string;
  coursework: string;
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

interface AnnouncementItem {
  id: number;
  title: string;
  teacher: string;
  time: string;
  detail: string;
}

export default function StudentPortalPage() {
  const [grade, setGrade] = useState("");
  const [room, setRoom] = useState("");
  const [studentNo, setStudentNo] = useState("");
  const [studentId, setStudentId] = useState("");
  const [loading, setLoading] = useState(false);
  const [initialChecking, setInitialChecking] = useState(true);
  const [loginError, setLoginError] = useState("");

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [welcomeMessage, setWelcomeMessage] = useState("");
  const [welcomeDismissError, setWelcomeDismissError] = useState("");
  const welcomeMessageRef = useRef("");
  const hasShownWelcomeRef = useRef(false);
  const [assignmentLoadError, setAssignmentLoadError] = useState("");
  const [scores, setScores] = useState<ScoreSummaryItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [availableSubjects, setAvailableSubjects] = useState<string[]>(["ทั้งหมด"]);

  // Multiple class selection state
  const [classOptions, setClassOptions] = useState<
    { studentId: string; classId: string; className: string; studentName: string }[] | null
  >(null);

  // Active Tab: "assignments" | "scores" | "announcements"
  const [dashTab, setDashTab] = useState<"assignments" | "scores" | "announcements">("assignments");
  const [filterSubject, setFilterSubject] = useState("ทั้งหมด");
  const [searchQuery, setSearchQuery] = useState("");

  // Submission Modal state
  const [selectedTask, setSelectedTask] = useState<AssignmentItem | null>(null);
  const [viewingTask, setViewingTask] = useState<AssignmentItem | null>(null);
  const [viewTaskError, setViewTaskError] = useState("");
  const [worksheetAnswers, setWorksheetAnswers] = useState<Record<string, string>>({});
  const [worksheetSubmitting, setWorksheetSubmitting] = useState(false);
  const [worksheetError, setWorksheetError] = useState("");
  const [submitLink, setSubmitLink] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const sessionCheckInFlight = useRef(false);
  const openedSharedAssignmentRef = useRef(false);
  const [lineLinked, setLineLinked] = useState(false);
  const [lineLinkCode, setLineLinkCode] = useState("");
  const [lineLinkExpiresAt, setLineLinkExpiresAt] = useState("");
  const [lineLinkLoading, setLineLinkLoading] = useState(false);
  const [lineLinkError, setLineLinkError] = useState("");

  // Check existing session on load.
  useEffect(() => {
    void checkCurrentSession();
  }, []);

  useEffect(() => {
    if (!student?.id) {
      setLineLinked(false);
      return;
    }
    let active = true;
    fetch("/api/student/line-link", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || "ตรวจสอบ LINE OA ไม่สำเร็จ");
        if (active) setLineLinked(Boolean(data.linked));
      })
      .catch(() => { if (active) setLineLinked(false); });
    return () => { active = false; };
  }, [student?.id]);

  async function createStudentLineLink() {
    setLineLinkLoading(true);
    setLineLinkError("");
    try {
      const response = await fetch("/api/student/line-link", { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "สร้างรหัสผูก LINE ไม่สำเร็จ");
      setLineLinkCode(data.code);
      setLineLinkExpiresAt(data.expiresAt);
    } catch (error) {
      setLineLinkError(error instanceof Error ? error.message : "สร้างรหัสผูก LINE ไม่สำเร็จ");
    } finally {
      setLineLinkLoading(false);
    }
  }

  async function refreshStudentLineLinkStatus() {
    try {
      const response = await fetch("/api/student/line-link", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "ตรวจสอบ LINE OA ไม่สำเร็จ");
      setLineLinked(Boolean(data.linked));
      if (data.linked) {
        setLineLinkCode("");
        setLineLinkError("เชื่อมบัญชี LINE OA เรียบร้อยแล้ว");
      } else {
        setLineLinkError("ยังไม่พบการผูกบัญชี กรุณาส่งรหัสในแชต LINE OA ก่อน");
      }
    } catch (error) {
      setLineLinkError(error instanceof Error ? error.message : "ตรวจสอบ LINE OA ไม่สำเร็จ");
    }
  }

  async function copyStudentLineLinkCode() {
    try {
      await navigator.clipboard.writeText("ผูกบัญชี " + lineLinkCode);
      setLineLinkError("คัดลอกข้อความสำหรับส่ง LINE แล้ว");
    } catch {
      setLineLinkError("คัดลอกไม่สำเร็จ กรุณาคัดลอกข้อความด้วยตนเอง");
    }
  }

  // Refresh in the background while the student portal is open. Focus/visibility
  // refreshes make new teacher tasks appear immediately when students return to the tab.
  useEffect(() => {
    if (!student?.id) return;

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void checkCurrentSession(false);
    };
    const intervalId = window.setInterval(refreshIfVisible, 30000);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [student?.id]);

  function openSubmissionFile(fileId: string) {
    setViewTaskError("");
    window.open(
      "/api/files/download?kind=submission&fileId=" + encodeURIComponent(fileId) + "&stream=1",
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function retryWorksheetPdf(task: AssignmentItem, revisionNumber: number) {
    if (!task.assignmentId || !task.submission) return;
    setWorksheetSubmitting(true);
    setWorksheetError("");
    try {
      const response = await fetch("/api/student/assignments/" + encodeURIComponent(task.assignmentId) + "/worksheet/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: revisionNumber }),
      });
      const data = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(data.error || "สร้าง PDF ไม่สำเร็จ");
      const resolvedRevision = Number(data.revision ?? revisionNumber);
      const updateTask = (item: AssignmentItem): AssignmentItem => {
        if (item.assignmentId !== task.assignmentId || !item.submission) return item;
        const files = data.file
          ? [...item.submission.files.filter((file) => file.id !== data.file.id), data.file]
          : item.submission.files;
        const currentRevisions = item.submission.revisions ?? [];
        const hasRevision = currentRevisions.some((revision) => revision.revision === resolvedRevision);
        const revisions = hasRevision
          ? currentRevisions.map((revision) => revision.revision === resolvedRevision
            ? { ...revision, pdfStatus: data.pdfStatus, files: data.file ? [data.file] : revision.files }
            : revision)
          : [...currentRevisions, {
              id: "local-" + resolvedRevision,
              revision: resolvedRevision,
              submittedAt: new Date().toISOString(),
              pdfStatus: data.pdfStatus,
              files: data.file ? [data.file] : [],
            }].sort((a, b) => b.revision - a.revision);
        return {
          ...item,
          submission: {
            ...item.submission,
            worksheetPdfStatus: item.submission.worksheetPdfRevision === resolvedRevision ? data.pdfStatus : item.submission.worksheetPdfStatus,
            files,
            revisions,
          },
        };
      };
      setViewingTask((current) => current ? updateTask(current) : current);
      setAssignments((current) => current.map(updateTask));
      if (data.pdfStatus === "FAILED") setWorksheetError("คำตอบยังบันทึกอยู่ในระบบ แต่สร้าง PDF ไม่สำเร็จ กรุณาลองอีกครั้ง");
      else if (data.pdfStatus === "PROCESSING") setWorksheetError("ระบบกำลังสร้าง PDF กรุณารอสักครู่แล้วตรวจสอบอีกครั้ง");
      else setWorksheetError("");
    } catch (error) {
      setWorksheetError(error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ");
    } finally {
      setWorksheetSubmitting(false);
    }
  }

  async function submitOnlineWorksheet(task: AssignmentItem) {
    if (!task.assignmentId || !task.worksheet) return;
    setWorksheetSubmitting(true);
    setWorksheetError("");
    try {
      const response = await fetch("/api/student/assignments/" + encodeURIComponent(task.assignmentId) + "/worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: worksheetAnswers }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ส่งใบงานไม่สำเร็จ");
      const submittedAt = data.submittedAt || new Date().toISOString();
      const updatedTask = {
        ...task,
        status: "submitted" as const,
        score: "รอครูตรวจ",
        submission: {
          id: data.id || "submitted",
          status: "SUBMITTED",
          submittedAt,
          isLate: Boolean(task.dueAt && new Date(submittedAt) > new Date(task.dueAt)),
          score: null,
          feedback: "",
          response: worksheetAnswers,
          worksheetPdfStatus: data.pdfStatus || "FAILED",
          worksheetPdfRevision: data.pdfRevision || (task.submission?.worksheetPdfRevision ?? 0) + 1,
          revisions: [
            ...(task.submission?.revisions || []).filter((revision) => revision.revision !== (data.pdfRevision || (task.submission?.worksheetPdfRevision ?? 0) + 1)),
            {
              id: data.revisionId || "local-" + (data.pdfRevision || 1),
              revision: data.pdfRevision || (task.submission?.worksheetPdfRevision ?? 0) + 1,
              submittedAt,
              pdfStatus: data.pdfStatus || "FAILED",
              files: data.file ? [data.file] : [],
            },
          ].sort((a, b) => b.revision - a.revision),
          files: [
            ...(task.submission?.files || []).filter((file) => file.kind !== "WORKSHEET_PDF"),
            ...(task.submission?.files || []).filter((file) => file.kind === "WORKSHEET_PDF"),
            ...(data.file ? [data.file] : []),
          ].filter((file, index, all) => all.findIndex((item) => item.id === file.id) === index),
        },
      };
      setViewingTask(updatedTask);
      setAssignments((current) => current.map((item) => item.assignmentId === task.assignmentId ? updatedTask : item));
      setWorksheetError("");
      void checkCurrentSession(false);
    } catch (error) {
      setWorksheetError(error instanceof Error ? error.message : "ส่งใบงานไม่สำเร็จ");
    } finally {
      setWorksheetSubmitting(false);
    }
  }

  async function checkCurrentSession(showInitialLoading = true) {
    if (sessionCheckInFlight.current) return;
    sessionCheckInFlight.current = true;
    if (showInitialLoading) setInitialChecking(true);

    try {
      // Load the student dashboard and assignment list concurrently to avoid a network waterfall.
      const dismissalRequest = hasShownWelcomeRef.current
        ? Promise.resolve(null)
        : fetch("/api/student/welcome-dismissal", { cache: "no-store" }).catch(() => null);
      const [res, taskResponse, dismissalResponse] = await Promise.all([
        fetch("/api/student/portal", { cache: "no-store" }),
        fetch("/api/student/assignments", { cache: "no-store" }).catch(() => null),
        dismissalRequest,
      ]);
      if (res.status === 401) {
        setStudent(null);
        hasShownWelcomeRef.current = false;
        welcomeMessageRef.current = "";
        setWelcomeMessage("");
        return;
      }
      if (!res.ok) {
        if (showInitialLoading) setStudent(null);
        return;
      }

      const data = await res.json();
      setStudent(data.student);

      if (taskResponse?.ok) {
        const taskData = await taskResponse.json();
        setAssignmentLoadError("");
        const managedTasks: AssignmentItem[] = (taskData.assignments || []).map((task: any) => {
          const submitted = Boolean(
            task.submission &&
            task.submission.status !== "RETURNED" &&
            (task.worksheet || task.submission.status !== "PENDING_GRADEBOOK")
          );
          const maxScore = typeof task.maxScore === "number" ? task.maxScore : null;
          const score = task.submission?.score;
          const earnedScore = typeof score === "number" && maxScore !== null
            ? Math.min(Math.max(score, 0), maxScore)
            : score;
          const bonusScore = typeof score === "number" && maxScore !== null
            ? Math.max(score - maxScore, 0)
            : 0;
          const subject = task.subject?.code ? task.subject.code + " · " + task.subject.name : task.subject?.name || "วิชาทั่วไป";
          const type = task.worksheet ? "ใบงานออนไลน์" : task.mode === "TEACHER_CHECK" ? "ตรวจงานกับครู" : task.mode === "SYSTEM_UPLOAD" ? "ส่งในระบบ" : "Google Forms";
          return {
            id: "assignment:" + task.id,
            groupId: task.groupId || null,
            assignmentId: task.id,
            gradeColumnId: task.gradeColumnId,
            mode: task.mode,
            subject,
            teacher: task.teacher,
            title: task.title,
            dueDate: task.dueAt ? new Date(task.dueAt).toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" }) : task.period === "AFTER_MIDTERM" ? "หลังกลางภาค" : task.period ? "ก่อนกลางภาค" : "ไม่กำหนด",
            dueAt: task.dueAt,
            period: task.period || undefined,
            status: submitted ? "submitted" : "pending",
            score: !submitted ? undefined : task.submission.status === "RETURNED" ? "ส่งกลับแก้ไข" : earnedScore !== null && earnedScore !== undefined ? (maxScore === null ? String(earnedScore) + " คะแนน" : String(earnedScore) + "/" + String(maxScore)) : task.submission.status === "REVIEWED" ? "ตรวจแล้ว" : "รอตรวจ",
            bonusScore,
            rawScore: score ?? null,
            maxScore,
            points: maxScore !== null ? String(maxScore) + " คะแนน" : "งานที่มอบหมาย",
            type,
            priority: submitted ? "low" : "high",
            desc: task.description || "ไม่มีรายละเอียดเพิ่มเติม",
            actionUrl: task.googleFormUrl,
            resourceUrl: task.resourceUrl || null,
            createdAt: task.submission?.submittedAt || "",
            files: task.files || [],
            worksheet: task.worksheet || null,
            submission: task.submission || null,
          } as AssignmentItem;
        });
        // One group is one logical task. The database also enforces one group member per classroom.
        // Keep the linked managed task and its submission state rather than rendering duplicate cards.
        const uniqueManagedTasks = Array.from(
          new Map(managedTasks.map((task) => [task.groupId || task.assignmentId || task.id, task])).values(),
        );
        const linkedGradeColumnIds = new Set(
          uniqueManagedTasks.map((task) => task.gradeColumnId).filter((id): id is string => Boolean(id)),
        );
        const standaloneGradebookTasks = (data.assignments || []).filter(
          (item: AssignmentItem) => !linkedGradeColumnIds.has(item.id),
        );
        const nextAssignments = [...standaloneGradebookTasks, ...uniqueManagedTasks];
        setAssignments(nextAssignments);
        setViewingTask((current) => current
          ? nextAssignments.find((item) => item.assignmentId === current.assignmentId) ?? current
          : current);
        if (!openedSharedAssignmentRef.current) {
          const requestedAssignmentId = new URLSearchParams(window.location.search).get("assignmentId");
          const requestedTask = requestedAssignmentId
            ? nextAssignments.find((item) => item.assignmentId === requestedAssignmentId)
            : null;
          if (requestedTask) {
            setDashTab("assignments");
            setViewingTask(requestedTask);
            openedSharedAssignmentRef.current = true;
          }
        }
        if (!hasShownWelcomeRef.current) {
          const nextPendingCount = nextAssignments.filter((item) => item.status === "pending").length;
          const nextMessage = chooseStudentWelcomeMessage(nextPendingCount, welcomeMessageRef.current);
          welcomeMessageRef.current = nextMessage;
          hasShownWelcomeRef.current = true;

          // The dismissal is stored server-side so it follows the student across devices.
          if (dismissalResponse?.ok) {
            const dismissalData = await dismissalResponse.json();
            if (!dismissalData.dismissed) setWelcomeMessage(nextMessage);
          } else if (dismissalResponse?.status !== 401) {
            // Keep the portal usable during a transient network failure.
            setWelcomeMessage(nextMessage);
          }
        }
      } else {
        const failure = taskResponse ? await taskResponse.json().catch(() => null) : null;
        setAssignmentLoadError(failure?.error || "ไม่สามารถโหลดรายการงานได้ กรุณาลองใหม่ภายหลัง");
      }

      setScores(data.scores || []);
      setAnnouncements(data.announcements || []);
      if (data.subjects && Array.isArray(data.subjects)) {
        setAvailableSubjects(data.subjects);
      }
    } catch {
      // Keep an existing session and the last successful task list during transient network errors.
      if (showInitialLoading) setStudent(null);
    } finally {
      sessionCheckInFlight.current = false;
      if (showInitialLoading) setInitialChecking(false);
    }
  }

  async function handleSignIn(e: React.FormEvent, selectedClassId?: string) {
    e.preventDefault();
    if (!grade || !room) {
      setLoginError("กรุณาเลือกชั้นเรียนและห้องก่อนเข้าสู่ระบบ");
      return;
    }
    if (!studentNo.trim() || !studentId.trim()) return;

    setLoading(true);
    setLoginError("");

    try {
      const res = await fetch("/api/student/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grade,
          room,
          studentNo: studentNo.trim(),
          studentId: studentId.trim(),
          classId: selectedClassId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูล");
        setLoading(false);
        return;
      }

      if (data.requiresClassSelection) {
        setClassOptions(data.classes);
        setLoading(false);
        return;
      }

      setClassOptions(null);
      // Fetch fresh portal data
      await checkCurrentSession();
    } catch {
      setLoginError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/student/auth", { method: "DELETE" });
    setStudent(null);
    setStudentNo("");
    setStudentId("");
    hasShownWelcomeRef.current = false;
    welcomeMessageRef.current = "";
    setWelcomeMessage("");
  }

  async function handleDismissWelcome() {
    setWelcomeDismissError("");
    try {
      const response = await fetch("/api/student/welcome-dismissal", { method: "POST" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setWelcomeDismissError(data?.error || "บันทึกการรับทราบไม่สำเร็จ กรุณาลองอีกครั้ง");
        return;
      }
      setWelcomeMessage("");
    } catch {
      setWelcomeDismissError("ไม่สามารถเชื่อมต่อระบบได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง");
    }
  }

  const pendingCount = useMemo(
    () => assignments.filter((item) => item.status === "pending").length,
    [assignments]
  );

  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      const matchSubject = filterSubject === "ทั้งหมด" || item.subject === filterSubject;
      const matchSearch =
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.subject.toLowerCase().includes(searchQuery.toLowerCase());
      return matchSubject && matchSearch;
    });
  }, [assignments, filterSubject, searchQuery]);

  if (initialChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6f2] p-4 text-[#242e24]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#ADC2A9] border-t-transparent" />
        <p className="mt-4 text-xs font-bold text-[#5e6e5e]">กำลังเชื่อมต่อระบบข้อมูลนักเรียน...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6f2] text-[#243027] font-sans selection:bg-[#d9e7d4] selection:text-[#243027] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden">
      {/* Background ambient mesh glow */}
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gradient-to-br from-[#D3E4CD]/50 via-[#ADC2A9]/20 to-transparent rounded-full blur-3xl -translate-y-1/3 translate-x-1/4 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[550px] h-[550px] bg-gradient-to-tr from-[#ADC2A9]/30 via-[#D3E4CD]/20 to-transparent rounded-full blur-3xl translate-y-1/3 -translate-x-1/4 pointer-events-none" />

      {/* Header Bar */}
      <header className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between pb-6">
        <div className="flex items-center gap-3.5 group cursor-pointer">
          <motion.div
            whileHover={{ scale: 1.05, rotate: -3 }}
            className="h-11 w-11 rounded-2xl bg-white border border-[#ADC2A9]/40 shadow-[0_4px_20px_-4px_rgba(153,167,153,0.3)] flex items-center justify-center text-[#99A799]"
          >
            <GraduationCap className="h-6 w-6 text-[#5e6e5e]" />
          </motion.div>
          <div>
            <span className="block text-base font-black tracking-tight text-[#242e24]">ระบบสารสนเทศ งานของครู</span>
            <span className="block text-[10px] font-extrabold text-[#99A799] uppercase tracking-widest">
              ngankhongkhru.com
            </span>
          </div>
        </div>

        {student && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => void checkCurrentSession()}
              title="รีเฟรชข้อมูลล่าสุด"
              className="p-2 rounded-2xl border border-[#ADC2A9]/40 bg-white/80 text-[#5e6e5e] hover:bg-white transition cursor-pointer"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            {lineLinked ? (
              <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10px] font-bold text-emerald-800">LINE OA เชื่อมแล้ว</span>
            ) : (
              <button type="button" onClick={() => { setLineLinkCode(""); setLineLinkError(""); void createStudentLineLink(); }} disabled={lineLinkLoading} className="rounded-xl border border-[#ADC2A9]/40 bg-white/80 px-3 py-2 text-[10px] font-bold text-[#425442] transition hover:bg-white disabled:opacity-50">
                {lineLinkLoading ? "กำลังสร้างรหัส..." : "ผูก LINE OA"}
              </button>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleSignOut}
              className="flex items-center gap-2 px-4 py-2 rounded-2xl border border-[#ADC2A9]/40 bg-white/80 backdrop-blur-md text-xs font-bold text-[#5e6e5e] hover:text-[#242e24] hover:bg-white hover:border-[#99A799] transition shadow-sm cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> ออกจากระบบ
            </motion.button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 my-auto py-4">
        <AnimatePresence mode="wait">
          {!student ? (
            /* 1. STUDENT LOGIN FORM - ULTRA HIGH-END MINIMAL */
            <motion.div
              key="student-login-form"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -24, scale: 0.98 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-md w-full mx-auto"
            >
              <div className="bg-white/85 backdrop-blur-2xl border border-white/90 rounded-[3rem] p-8 sm:p-10 shadow-[0_25px_60px_-15px_rgba(153,167,153,0.25)] relative overflow-hidden">
                <div className="absolute top-0 right-0 w-36 h-36 bg-gradient-to-bl from-[#D3E4CD]/60 to-transparent rounded-full blur-2xl pointer-events-none" />

                <div className="flex justify-center mb-6">
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[11px] font-black bg-[#D3E4CD]/70 text-[#242e24] border border-[#ADC2A9]/40 shadow-sm backdrop-blur-sm">
                    <Sparkles className="h-3.5 w-3.5 text-[#5e6e5e]" /> ระบบเช็กงานและคะแนนเก็บนักเรียน
                  </span>
                </div>

                <div className="text-center space-y-2 mb-8">
                  <h1 className="text-2xl sm:text-3xl font-black text-[#242e24] tracking-tight">
                    เข้าสู่ระบบนักเรียน
                  </h1>
                  <p className="text-xs text-[#5e6e5e] font-medium leading-relaxed">
                    ตรวจสอบการบ้าน งานค้าง และสรุปคะแนนเก็บของคุณ
                  </p>
                </div>

                {loginError && (
                  <div className="mb-5 flex items-center gap-2 rounded-2xl bg-rose-50 p-3.5 text-xs font-bold text-rose-700 border border-rose-200">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                {classOptions ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-amber-50 p-4 text-xs text-amber-900 border border-amber-200 space-y-1">
                      <p className="font-extrabold">พบรหัสนักเรียนในหลายห้องเรียน</p>
                      <p>กรุณาเลือกห้องเรียนของคุณเพื่อเปิดดูข้อมูล:</p>
                    </div>
                    <div className="space-y-2">
                      {classOptions.map((opt) => (
                        <button
                          key={opt.classId}
                          onClick={(e) => handleSignIn(e, opt.classId)}
                          className="flex w-full items-center justify-between rounded-2xl border border-[#ADC2A9]/40 bg-[#FEF5ED]/60 p-4 text-left transition hover:bg-white hover:border-[#99A799]"
                        >
                          <div>
                            <div className="font-black text-sm text-[#242e24]">{opt.className}</div>
                            <div className="text-xs text-[#5e6e5e]">{opt.studentName}</div>
                          </div>
                          <ArrowRight className="h-4 w-4 text-[#5e6e5e]" />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setClassOptions(null)}
                      className="w-full text-center text-xs text-[#5e6e5e] underline pt-2"
                    >
                      ย้อนกลับ
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSignIn} className="space-y-5">
                    {/* Class & Room Selectors */}
                    <div className="space-y-2">
                      <label className="text-xs font-extrabold text-[#242e24] flex items-center gap-1.5">
                        <School className="h-3.5 w-3.5 text-[#99A799]" /> ชั้นเรียน / ห้อง
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="relative">
                          <select
                            value={grade}
                            required
                            onChange={(e) => {
                              setGrade(e.target.value);
                              setRoom("");
                              setLoginError("");
                            }}
                            className="w-full appearance-none bg-[#FEF5ED]/90 border border-[#ADC2A9]/40 rounded-2xl px-4 py-3.5 text-xs font-bold text-[#242e24] focus:outline-none focus:border-[#99A799] focus:bg-white transition cursor-pointer shadow-inner"
                          >
                            <option value="" disabled>เลือกชั้นเรียน</option>
                            <option value="ม.1">มัธยมศึกษาปีที่ 1</option>
                            <option value="ม.2">มัธยมศึกษาปีที่ 2</option>
                            <option value="ม.3">มัธยมศึกษาปีที่ 3</option>
                            <option value="ม.4">มัธยมศึกษาปีที่ 4</option>
                            <option value="ม.5">มัธยมศึกษาปีที่ 5</option>
                            <option value="ม.6">มัธยมศึกษาปีที่ 6</option>
                          </select>
                          <ChevronDown className="h-4 w-4 text-[#99A799] absolute right-3.5 top-3.5 pointer-events-none" />
                        </div>

                        <div className="relative">
                          <select
                            value={room}
                            required
                            disabled={!grade}
                            onChange={(e) => {
                              setRoom(e.target.value);
                              setLoginError("");
                            }}
                            className="w-full appearance-none bg-[#FEF5ED]/90 border border-[#ADC2A9]/40 rounded-2xl px-4 py-3.5 text-xs font-bold text-[#242e24] focus:outline-none focus:border-[#99A799] focus:bg-white transition cursor-pointer shadow-inner"
                          >
                            <option value="" disabled>{grade ? "เลือกห้อง" : "เลือกชั้นเรียนก่อน"}</option>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((r) => (
                              <option key={r} value={r}>
                                ห้อง {r}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="h-4 w-4 text-[#99A799] absolute right-3.5 top-3.5 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Student Number (เลขที่) */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-[#242e24] flex items-center gap-1.5">
                        <Hash className="h-3.5 w-3.5 text-[#99A799]" /> เลขที่
                      </label>
                      <input
                        type="text"
                        placeholder="เช่น 12"
                        value={studentNo}
                        onChange={(e) => setStudentNo(e.target.value)}
                        required
                        className="w-full bg-[#FEF5ED]/90 border border-[#ADC2A9]/40 rounded-2xl px-4 py-3.5 text-xs text-[#242e24] placeholder-[#99A799]/70 font-semibold focus:outline-none focus:border-[#99A799] focus:bg-white transition shadow-inner"
                      />
                    </div>

                    {/* Student ID / PIN Input */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-[#242e24] flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5 text-[#99A799]" /> รหัสประจำตัวนักเรียน
                      </label>
                      <input
                        type="text"
                        placeholder="กรอกรหัสประจำตัวนักเรียน (เช่น 12345 หรือ M401001)"
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        required
                        className="w-full bg-[#FEF5ED]/90 border border-[#ADC2A9]/40 rounded-2xl px-4 py-3.5 text-xs text-[#242e24] placeholder-[#99A799]/70 font-semibold focus:outline-none focus:border-[#99A799] focus:bg-white transition tracking-wider shadow-inner"
                      />
                    </div>

                    {/* Submit Button */}
                    <div className="pt-3">
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#D3E4CD] via-[#ADC2A9] to-[#99A799] text-[#242e24] font-black text-xs hover:shadow-lg hover:shadow-[#ADC2A9]/30 transition duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {loading ? (
                          <div className="h-4 w-4 border-2 border-[#242e24] border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <>
                            เข้าสู่ระบบดูงานและคะแนน <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </motion.button>
                    </div>
                  </form>
                )}

                <div className="mt-8 pt-6 border-t border-[#e5ece2] flex items-center justify-center gap-2 text-[11px] font-bold text-[#99A799]">
                  <ShieldCheck className="h-4 w-4 text-[#ADC2A9]" />
                  <span>ระบบเชื่อมต่อผลคะแนนตรงจากคุณครูประจำวิชา</span>
                </div>
              </div>
            </motion.div>
          ) : (
            /* 2. LOGGED IN STUDENT DASHBOARD (ULTRA MODERN SUITE) */
            <motion.div
              key="student-dashboard"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.4 }}
              className="max-w-4xl w-full mx-auto space-y-6"
            >
              {/* Profile Card Showcase */}
              <div className="bg-white rounded-[2rem] p-5 sm:p-7 border border-[#e4ebe0] shadow-[0_16px_40px_-22px_rgba(36,48,39,0.32)] flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-[#D3E4CD]/40 via-transparent to-transparent rounded-full blur-2xl pointer-events-none" />

                <div className="flex items-center gap-5 relative z-10">
                  <div className="relative">
                    <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-[#dce9d8] to-[#b8cbb4] text-[#242e24] font-black flex items-center justify-center text-xl shadow-md border-2 border-white">
                      {student.no ? student.no : "№"}
                    </div>
                    <span className="absolute -bottom-1 -right-1 h-5 w-5 bg-emerald-500 border-2 border-white rounded-full flex items-center justify-center text-[9px] text-white font-black">
                      ✓
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl sm:text-2xl font-black text-[#242e24] tracking-tight">
                        {student.name}
                      </h2>
                      <span className="text-[10px] font-black bg-[#D3E4CD]/80 text-[#242e24] px-3 py-1 rounded-full border border-[#ADC2A9]/40 shadow-sm">
                        ชั้น {student.class}
                      </span>
                    </div>
                    <p className="text-xs text-[#5e6e5e] font-medium">
                      รหัสประจำตัว: {student.id} <span aria-hidden="true" className="mx-1 text-[#c4cdc0]">•</span> เลขที่ {student.no}
                    </p>
                  </div>
                </div>

                {/* Performance Stat Pills */}
                <div className="flex items-center gap-3 shrink-0 relative z-10">
                  <div
                    onClick={() => setDashTab("assignments")}
                    className={`cursor-pointer px-4 py-3 rounded-2xl border text-center min-w-[100px] shadow-sm transition ${
                      pendingCount > 0
                        ? "bg-amber-50/90 border-amber-300 ring-2 ring-amber-200"
                        : "bg-[#FEF5ED]/90 border-[#ADC2A9]/30"
                    }`}
                  >
                    <div className="text-[10px] text-[#5e6e5e] font-bold flex items-center justify-center gap-1">
                      <Flame className="h-3 w-3 text-amber-500" /> งานค้าง
                    </div>
                    <div className="text-xl font-black text-amber-700 mt-0.5">
                      {pendingCount} งาน
                    </div>
                  </div>

                  <div
                    onClick={() => setDashTab("scores")}
                    className="cursor-pointer bg-[#f7faf5] px-4 py-3 rounded-2xl border border-[#dfe8da] text-center min-w-[170px] shadow-sm hover:border-[#a3bfa0] transition"
                  >
                    <div className="text-[10px] text-[#5e6e5e] font-bold flex items-center justify-center gap-1">
                      <Trophy className="h-3 w-3 text-emerald-600" /> คะแนนเก็บรวม
                    </div>
                    <div className="mt-0.5 text-[9px] font-semibold text-[#7b8778]">คะแนนรวมทั้งหมดที่ยังไม่นำไปหาร</div>
                    <div className="text-xl font-black text-emerald-800 mt-0.5">{student.courseworkScore}</div>
                    <div className="mt-0.5 text-[10px] font-bold text-amber-700">คะแนนพิเศษ +{student.courseworkBonusScore} คะแนน</div>
                  </div>
                </div>
              </div>

              {/* Navigation Pill Bar */}
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex bg-white/80 backdrop-blur-xl p-1.5 rounded-2xl border border-[#ADC2A9]/40 shadow-sm w-full sm:w-auto">
                  <button
                    onClick={() => setDashTab("assignments")}
                    className={`flex-1 sm:flex-initial py-2.5 px-5 rounded-xl text-xs font-black transition duration-300 flex items-center justify-center gap-2 cursor-pointer ${
                      dashTab === "assignments"
                        ? "bg-[#D3E4CD] text-[#242e24] shadow-sm"
                        : "text-[#5e6e5e] hover:text-[#242e24]"
                    }`}
                  >
                    <FileText className="h-4 w-4" /> งานค้าง / การบ้าน ({pendingCount})
                  </button>

                  <button
                    onClick={() => setDashTab("scores")}
                    className={`flex-1 sm:flex-initial py-2.5 px-5 rounded-xl text-xs font-black transition duration-300 flex items-center justify-center gap-2 cursor-pointer ${
                      dashTab === "scores"
                        ? "bg-[#99A799] text-white shadow-sm"
                        : "text-[#5e6e5e] hover:text-[#242e24]"
                    }`}
                  >
                    <PieChart className="h-4 w-4" /> สรุปคะแนนเก็บ
                  </button>

                  <button
                    onClick={() => setDashTab("announcements")}
                    className={`flex-1 sm:flex-initial py-2.5 px-5 rounded-xl text-xs font-black transition duration-300 flex items-center justify-center gap-2 cursor-pointer ${
                      dashTab === "announcements"
                        ? "bg-[#242e24] text-white shadow-sm"
                        : "text-[#5e6e5e] hover:text-[#242e24]"
                    }`}
                  >
                    <Bell className="h-4 w-4" /> ประกาศ ({announcements.length})
                  </button>
                </div>

                {/* Search Bar for Assignments */}
                {dashTab === "assignments" && (
                  <div className="relative flex-1 sm:w-48 w-full">
                    <Search className="h-3.5 w-3.5 text-[#99A799] absolute left-3 top-3" />
                    <input
                      type="text"
                      placeholder="ค้นหางาน หรือวิชา..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-white/90 border border-[#ADC2A9]/40 rounded-xl pl-8 pr-3 py-2 text-xs text-[#242e24] focus:outline-none focus:border-[#99A799]"
                    />
                  </div>
                )}
              </div>

              {/* TAB 1: ASSIGNMENTS & HOMEWORK VIEW */}
              {dashTab === "assignments" && (
                <div className="space-y-4">
                  {/* Subject Pills Filter */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {availableSubjects.map((sub) => (
                      <button
                        key={sub}
                        onClick={() => setFilterSubject(sub)}
                        className={`px-3.5 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap transition cursor-pointer ${
                          filterSubject === sub
                            ? "bg-[#242e24] text-white shadow-sm"
                            : "bg-white/70 text-[#5e6e5e] hover:bg-white border border-[#ADC2A9]/30"
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>

                  {assignmentLoadError && (
                    <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
                      {assignmentLoadError}
                    </div>
                  )}
                  <div className="space-y-3">
                    {filteredAssignments.map((item) => (
                      <motion.div
                        key={item.id}
                        whileHover={{ y: -2 }}
                        className={`bg-white/90 backdrop-blur-xl rounded-3xl p-5 border transition-all duration-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          item.status === "pending"
                            ? "border-amber-200/80 bg-gradient-to-r from-white via-amber-50/20 to-transparent"
                            : "border-[#e5ece2]"
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-lg bg-[#FEF5ED] text-[#5e6e5e] border border-[#ADC2A9]/30">
                              {item.subject}
                            </span>
                            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-lg bg-[#D3E4CD]/60 text-[#242e24]">
                              {item.type}
                            </span>
                            <span className="text-[10px] font-bold text-[#99A799]">
                              • {item.points}
                            </span>
                            {item.priority === "high" && item.status === "pending" && (
                              <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-red-100 text-red-700 flex items-center gap-1">
                                <Zap className="h-2.5 w-2.5" /> ด่วนที่สุด
                              </span>
                            )}
                          </div>

                          <h4 className="break-words [overflow-wrap:anywhere] text-sm font-black text-[#242e24] tracking-tight">
                            {item.title}
                          </h4>
                          <p className="text-xs text-[#5e6e5e] line-clamp-1">{item.desc}</p>

                          <div className="flex items-center gap-3 text-xs text-[#5e6e5e] pt-1">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <Calendar className="h-3.5 w-3.5 text-[#99A799]" /> กำหนดส่ง: {item.dueDate}
                            </span>
                            <span className="text-[11px] text-[#99A799]">โดย {item.teacher}</span>
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-0 border-[#e5ece2]">
                          {item.status === "pending" ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100/80 px-3 py-1.5 rounded-xl border border-amber-200">
                                <span className="h-2 w-2 rounded-full bg-amber-500"></span> {item.submission?.status === "RETURNED" ? "ส่งกลับแก้ไข" : "ยังไม่ได้ส่ง"}
                              </span>
                              <button
                                type="button"
                                onClick={() => { setViewTaskError(""); setWorksheetError(""); setWorksheetAnswers(item.submission?.response || {}); setViewingTask(item); }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#ADC2A9]/50 bg-white px-4 py-2 text-xs font-bold text-[#425442] transition hover:bg-[#FEF5ED]"
                              >
                                <FileText className="h-3.5 w-3.5" /> ดูงาน
                              </button>
                              {item.actionUrl ? (
                                <a
                                  href={item.actionUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#242e24] px-4 py-2 text-xs font-bold text-white shadow-md transition hover:bg-[#5e6e5e]"
                                >
                                  ทำแบบฝึกหัด <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              ) : item.mode === "SYSTEM_UPLOAD" ? (
                                <motion.button
                                  whileHover={{ scale: 1.02 }}
                                  whileTap={{ scale: 0.98 }}
                                  onClick={() => setSelectedTask(item)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#304a38] to-[#1f3427] px-4 py-2 text-xs font-bold text-[#fffefa] shadow-[0_5px_14px_-8px_rgba(31,52,39,0.8)] transition hover:brightness-110"
                                >
                                  ส่งงาน <ChevronRight className="h-3.5 w-3.5" />
                                </motion.button>
                              ) : null}
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100/80 px-3.5 py-1.5 rounded-xl border border-emerald-200">
                                <CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> ส่งแล้ว ({item.score})
                                {item.bonusScore && item.bonusScore > 0 ? <span className="ml-1 text-[10px] font-bold text-amber-700">· คะแนนพิเศษ +{item.bonusScore}</span> : null}
                              </span>
                              <button
                                type="button"
                                onClick={() => { setViewTaskError(""); setViewingTask(item); }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#ADC2A9]/50 bg-white px-4 py-2 text-xs font-bold text-[#425442] transition hover:bg-[#FEF5ED]"
                              >
                                <FileText className="h-3.5 w-3.5" /> ดูงาน
                              </button>
                              {item.actionUrl && (
                                <a
                                  href={item.actionUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-2 rounded-xl border border-[#ADC2A9]/40 bg-white text-xs text-[#5e6e5e] hover:bg-[#FEF5ED] transition"
                                  title="เปิดดูแบบฟอร์ม"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    ))}

                    {filteredAssignments.length === 0 && (
                      <div className="text-center py-12 bg-white/60 rounded-3xl border border-dashed border-[#ADC2A9]/40">
                        <BookmarkCheck className="h-8 w-8 text-[#99A799] mx-auto mb-2" />
                        <p className="text-xs font-bold text-[#5e6e5e]">
                          {pendingCount === 0
                            ? "🎉 ยอดเยี่ยมมาก! ส่งงานครบทุกชิ้นแล้ว"
                            : "ไม่พบรายการงานค้างในวิชาที่เลือก"}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: EXAM SCORES VIEW */}
              {dashTab === "scores" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between px-2">
                    <h3 className="text-sm font-extrabold text-[#242e24]">
                      สรุปคะแนนเก็บและผลการเรียน
                    </h3>
                    <span className="text-xs text-[#5e6e5e]">อัปเดตจากสมุดคะแนน</span>
                  </div>



                  <div className="space-y-4">
                    {scores.length === 0 ? (
                      <div className="rounded-3xl border border-dashed border-[#d9e2d3] bg-white/80 p-10 text-center shadow-sm">
                        <PieChart className="mx-auto mb-3 h-8 w-8 text-[#99A799]" />
                        <p className="text-sm font-bold text-[#425442]">ยังไม่มีข้อมูลคะแนนที่บันทึกในระบบ</p>
                      </div>
                    ) : (
                      scores.map((score, idx) => {
                        const items = score.courseworkItems || [];
                        const periods = [
                          { id: "before", label: "ก่อนกลางภาค", items: items.filter((item) => item.period !== "AFTER_MIDTERM") },
                          { id: "after", label: "หลังกลางภาค", items: items.filter((item) => item.period === "AFTER_MIDTERM") },
                        ];
                        const formatScore = (value: number) => Number(value.toFixed(2)).toString();

                        return (
                          <article key={score.subject + idx} className="overflow-hidden rounded-2xl border border-[#e4e8dd] bg-white shadow-[0_10px_28px_-20px_rgba(36,46,36,0.28)]">
                            <header className="flex flex-col gap-4 border-b border-[#e8ece4] bg-gradient-to-r from-white via-[#fbfaf6] to-[#f4f6f0] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                              <div className="min-w-0">
                                <span className="mb-2 inline-flex rounded-full bg-[#edf2e9] px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#52664f]">รายวิชา</span>
                                <h4 className="break-words text-base font-black leading-snug text-[#263529] sm:text-lg">{score.subject}</h4>
                                <p className="mt-1 text-xs font-medium text-[#788276]">{score.teacher}</p>
                              </div>
                              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#dfe8d9] bg-white px-4 py-3 shadow-sm sm:min-w-52">
                                <div>
                                  <p className="text-[10px] font-bold text-[#788276]">คะแนนรวมทั้งหมดที่ยังไม่นำไปหาร</p>
                                  <p className="mt-0.5 text-xl font-black tracking-tight text-[#315c43]">{score.coursework}</p>
                                </div>
                                {score.courseworkBonus > 0 && (
                                  <span className="shrink-0 rounded-xl bg-amber-50 px-2.5 py-1.5 text-[10px] font-extrabold text-amber-700">+{formatScore(score.courseworkBonus)} พิเศษ</span>
                                )}
                              </div>
                            </header>

                            <div className="grid gap-3 p-4 sm:p-5 md:grid-cols-2">
                              {periods.map((period) => {
                                const earned = period.items.reduce((total, item) => total + (item.score === null ? 0 : item.earnedScore), 0);
                                const maximum = period.items.reduce((total, item) => total + item.maxScore, 0);
                                const pending = period.items.filter((item) => item.score === null).length;
                                const bonus = period.items.reduce((total, item) => total + item.bonusScore, 0);

                                return (
                                  <section key={period.id} className="min-w-0 rounded-2xl border border-[#e7ebe2] bg-[#fbfaf7] p-4 sm:p-5">
                                    <div className="flex items-start justify-between gap-3 border-b border-[#e7ebe2] pb-3">
                                      <div>
                                        <h5 className="text-sm font-extrabold text-[#354639]">{period.label}</h5>
                                        <p className="mt-1 text-[10px] font-medium text-[#899184]">{period.items.length} รายการ{pending > 0 ? ` · รอคะแนน ${pending} รายการ` : ""}</p>
                                      </div>
                                      <div className="shrink-0 rounded-xl bg-white px-3 py-2 text-right shadow-sm ring-1 ring-[#e7ebe2]">
                                        <span className="block text-[9px] font-semibold text-[#899184]">คะแนนดิบ</span>
                                        <span className="text-base font-black text-[#315c43]">{maximum ? `${formatScore(earned)}/${formatScore(maximum)}` : "—"}</span>
                                      </div>
                                    </div>

                                    {period.items.length ? (
                                      <ul className="mt-3 space-y-2">
                                        {period.items.map((item) => (
                                          <li key={item.id} className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-[#edf0e9] bg-white px-3 py-2.5">
                                            <span className="min-w-0 flex-1 break-words text-[11px] leading-5 text-[#5f6c5d]">{item.title}</span>
                                            <span className="shrink-0 text-right">
                                              {item.score === null ? (
                                                <span className="text-[10px] font-semibold text-amber-700">รอคะแนน · เต็ม {formatScore(item.maxScore)}</span>
                                              ) : (
                                                <>
                                                  <span className="block text-xs font-extrabold text-[#425a49]">{formatScore(item.earnedScore)}/{formatScore(item.maxScore)}</span>
                                                  {item.bonusScore > 0 && <span className="mt-0.5 block text-[9px] font-bold text-amber-700">+{formatScore(item.bonusScore)} พิเศษ</span>}
                                                </>
                                              )}
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="mt-4 rounded-xl border border-dashed border-[#e1e7dc] px-3 py-4 text-center text-[11px] text-[#929a8d]">ยังไม่มีรายการในช่วงนี้</p>
                                    )}
                                    {bonus > 0 && <p className="mt-3 text-right text-[10px] font-bold text-amber-700">คะแนนพิเศษช่วงนี้ +{formatScore(bonus)} คะแนน</p>}
                                  </section>
                                );
                              })}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: ANNOUNCEMENTS VIEW */}
              {dashTab === "announcements" && (
                <div className="space-y-3">
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="bg-white/90 backdrop-blur-xl rounded-3xl p-6 border border-[#e5ece2] shadow-sm space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-[#242e24] flex items-center gap-2">
                          <Bell className="h-4 w-4 text-[#99A799]" /> {ann.title}
                        </span>
                        <span className="text-[10px] text-[#99A799]">{ann.time}</span>
                      </div>
                      <p className="text-xs text-[#5e6e5e] leading-relaxed">{ann.detail}</p>
                      <div className="text-[11px] text-[#99A799] font-medium pt-1">โดย {ann.teacher}</div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {lineLinkCode && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" role="presentation">
            <motion.section role="dialog" aria-modal="true" aria-labelledby="student-line-link-title" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="w-full max-w-md rounded-3xl border border-white bg-white p-6 shadow-2xl">
              <h2 id="student-line-link-title" className="text-lg font-black text-[#243027]">ผูกบัญชีนักเรียนกับ LINE OA</h2>
              <p className="mt-2 text-xs leading-6 text-[#5e6e5e]">เปิดแชต LINE Official Account ของโรงเรียน แล้วส่งข้อความตามนี้ภายใน 10 นาที</p>
              {process.env.NEXT_PUBLIC_LINE_OA_URL ? (
                <a href={process.env.NEXT_PUBLIC_LINE_OA_URL} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-[#dce5dc] bg-[#f8faf7] px-4 py-2.5 text-xs font-bold text-[#425442]">เปิด LINE Official Account</a>
              ) : (
                <p className="mt-2 text-[10px] leading-5 text-[#829080]">กรุณาเปิด LINE OA จาก QR Code หรือลิงก์ที่ครูผู้สอนแจ้ง</p>
              )}
              <div className="mt-4 rounded-2xl border border-[#dce5dc] bg-[#f8faf7] p-4 text-center">
                <p className="text-[10px] font-bold text-[#829080]">ข้อความสำหรับส่งใน LINE</p>
                <p className="mt-2 break-all font-mono text-base font-black tracking-wide text-[#273a24]">ผูกบัญชี {lineLinkCode}</p>
                <button type="button" onClick={() => void copyStudentLineLinkCode()} className="mt-3 rounded-xl bg-[#273a24] px-4 py-2 text-xs font-bold text-white">คัดลอกข้อความ</button>
                <button type="button" onClick={() => void refreshStudentLineLinkStatus()} className="mt-2 rounded-xl border border-[#dce5dc] bg-white px-4 py-2 text-xs font-bold text-[#425442]">ตรวจสอบการเชื่อมต่อ</button>
              </div>
              <p className="mt-3 text-[10px] text-[#829080]">รหัสหมดอายุ {lineLinkExpiresAt ? new Date(lineLinkExpiresAt).toLocaleTimeString("th-TH") : "ใน 10 นาที"}</p>
              {lineLinkError && <p role="status" className="mt-2 text-xs text-amber-700">{lineLinkError}</p>}
              <button type="button" onClick={() => setLineLinkCode("")} className="mt-5 w-full rounded-xl border border-[#dce5dc] px-4 py-3 text-xs font-bold text-[#5e6e5e]">ปิด</button>
            </motion.section>
          </div>
        )}
      </AnimatePresence>

      {/* Daily student welcome / reminder modal */}
      <AnimatePresence>
        {student && welcomeMessage && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" role="presentation">
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-welcome-title"
              aria-describedby="student-welcome-description"
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-md overflow-hidden rounded-[2rem] border border-white/80 bg-[#FFFCF8] p-6 shadow-2xl sm:p-8"
            >
              <div className={pendingCount >= 3 ? "mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700" : "mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D3E4CD] text-[#425442]"}>
                {pendingCount >= 3 ? <Bell className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
              </div>
              <p className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#99A799]">ระบบสารสนเทศ งานของครู</p>
              <h2 id="student-welcome-title" className="text-xl font-black leading-snug text-[#242e24]">
                {pendingCount >= 3 ? "แจ้งเตือนงานที่ควรรีบดำเนินการ" : pendingCount > 0 ? "ข้อความถึงคุณ" : "ยินดีต้อนรับ"}
              </h2>
              <p id="student-welcome-description" className="mt-3 break-words text-sm leading-7 text-[#5e6e5e]">{welcomeMessage}</p>
              {pendingCount >= 3 && (
                <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-800">
                  มีงานค้าง {pendingCount} รายการ · ความเสี่ยงต่อการพิจารณา มส. ขึ้นอยู่กับเกณฑ์ของครูผู้สอนและสถานศึกษา
                </p>
              )}
              {welcomeDismissError && (
                <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold leading-5 text-rose-800">
                  {welcomeDismissError}
                </p>
              )}
              <button
                type="button"
                onClick={() => void handleDismissWelcome()}
                className="mt-6 w-full rounded-2xl bg-[#425442] px-5 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-[#344434] focus:outline-none focus:ring-2 focus:ring-[#ADC2A9] focus:ring-offset-2"
              >
                รับทราบและเข้าสู่ระบบ
              </button>
            </motion.section>
          </div>
        )}
      </AnimatePresence>

      {/* Assignment details modal — view-only; submission remains a separate action. */}
      <AnimatePresence>
        {viewingTask && (
          <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewingTask(null); }}>
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-assignment-view-title"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="max-h-[88dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl border border-white bg-white p-5 shadow-2xl sm:p-7"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#e5ece2] pb-4">
                <div className="min-w-0 space-y-2">
                  <span className="inline-flex rounded-lg bg-[#D3E4CD]/70 px-2.5 py-1 text-[10px] font-black text-[#425442]">{viewingTask.subject}</span>
                  <h2 id="student-assignment-view-title" className="break-words [overflow-wrap:anywhere] text-lg font-black leading-snug text-[#242e24]">{viewingTask.title}</h2>
                  <p className="text-xs text-[#5e6e5e]">กำหนดส่ง: {viewingTask.dueDate} · โดย {viewingTask.teacher}</p>
                </div>
                <button type="button" onClick={() => setViewingTask(null)} aria-label="ปิดรายละเอียดงาน" className="shrink-0 rounded-full bg-[#FEF5ED] px-3 py-2 text-sm font-bold text-[#5e6e5e] transition hover:bg-[#D3E4CD]">✕</button>
              </div>

              <div className="mt-5 space-y-4">
                <section className="rounded-2xl border border-[#ADC2A9]/30 bg-[#FEF5ED]/70 p-4">
                  <p className="mb-2 text-xs font-black text-[#242e24]">รายละเอียดงาน</p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-7 text-[#5e6e5e]">{viewingTask.desc || "ครูไม่ได้ระบุรายละเอียดเพิ่มเติม"}</p>
                </section>

                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-[#F4F6F1] px-3 py-2 font-semibold text-[#5e6e5e]">{viewingTask.type}</span>
                  <span className="rounded-lg bg-[#F4F6F1] px-3 py-2 font-semibold text-[#5e6e5e]">{viewingTask.points}</span>
                  {viewingTask.status === "submitted" && <span className="rounded-lg bg-emerald-50 px-3 py-2 font-bold text-emerald-800">สถานะ: ส่งแล้ว</span>}
                  {viewingTask.status === "pending" && <span className="rounded-lg bg-amber-50 px-3 py-2 font-bold text-amber-800">สถานะ: {viewingTask.submission?.status === "RETURNED" ? "ครูส่งกลับให้แก้ไข" : "ยังไม่ได้ส่ง"}</span>}
                </div>

                {!!viewingTask.files?.length && (
                  <section className="rounded-2xl border border-[#ADC2A9]/30 p-4">
                    <p className="mb-2 text-xs font-black text-[#242e24]">ไฟล์คำสั่งงานจากครู</p>
                    <div className="space-y-1">
                      {viewingTask.files.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={async () => {
                            setViewTaskError("");
                            try {
                              const response = await fetch("/api/files/download?kind=assignment&fileId=" + encodeURIComponent(file.id));
                              const result = await response.json().catch(() => null);
                              if (!response.ok || !result?.url) throw new Error(result?.error || "เปิดไฟล์ไม่สำเร็จ");
                              window.open(result.url, "_blank", "noopener,noreferrer");
                            } catch (error) {
                              setViewTaskError(error instanceof Error ? error.message : "เปิดไฟล์ไม่สำเร็จ");
                            }
                          }}
                          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-xs font-semibold text-[#4d5f4a] transition hover:bg-[#FEF5ED]"
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 flex-1 break-words">{file.fileName}</span>
                          <span className="shrink-0 underline">เปิดไฟล์</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {viewingTask.submission && (
                  <section className="rounded-2xl border border-[#ADC2A9]/30 bg-white p-4 text-xs leading-6 text-[#5e6e5e]">
                    <p className="font-black text-[#242e24]">ข้อมูลการส่งล่าสุด</p>
                    <p>เวลาส่ง: {new Date(viewingTask.submission.submittedAt).toLocaleString("th-TH")}</p>
                    {viewingTask.submission.feedback && <p className="mt-1 break-words">ความคิดเห็นครู: {viewingTask.submission.feedback}</p>}
                    {viewingTask.submission.score !== null && <p>คะแนน: {viewingTask.submission.score}{viewingTask.maxScore !== null ? " / " + viewingTask.maxScore : ""}</p>}
                    {viewingTask.submission.worksheetPdfStatus === "PROCESSING" && <p className="mt-1 text-amber-700">กำลังสร้าง PDF จากคำตอบของคุณ</p>}
                    {viewingTask.submission.worksheetPdfStatus === "FAILED" && <p className="mt-1 text-amber-700">บันทึกคำตอบแล้ว แต่ยังสร้าง PDF ไม่สำเร็จ</p>}
                  </section>
                )}
                {!!viewingTask.submission?.revisions?.length && (
                  <section className="rounded-2xl border border-[#ADC2A9]/30 bg-white p-4">
                    <p className="mb-2 text-xs font-black text-[#242e24]">ประวัติการส่งใบงานและ PDF</p>
                    <div className="space-y-2">
                      {viewingTask.submission.revisions.slice().sort((a, b) => b.revision - a.revision).map((revision) => {
                        const pdfFile = revision.files[0] ?? viewingTask.submission?.files.find((file) => file.kind === "WORKSHEET_PDF" && file.revision === revision.revision);
                        const statusLabel = revision.pdfStatus === "READY" ? "PDF พร้อมเปิด" : revision.pdfStatus === "FAILED" ? "สร้าง PDF ไม่สำเร็จ" : revision.pdfStatus === "PROCESSING" ? "กำลังสร้าง PDF" : "รอสร้าง PDF";
                        return (
                          <div key={revision.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F8FAF7] px-3 py-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#344532]">ฉบับที่ {revision.revision}</p>
                              <p className="text-[11px] text-[#778574]">{new Date(revision.submittedAt).toLocaleString("th-TH")} · {statusLabel}</p>
                            </div>
                            {pdfFile && <button type="button" onClick={() => openSubmissionFile(pdfFile.id)} className="rounded-lg px-2 py-1 text-xs font-semibold text-[#496344] underline">เปิด PDF</button>}
                            {(revision.pdfStatus !== "READY" || !pdfFile) && (
                              <button type="button" disabled={worksheetSubmitting} onClick={() => void retryWorksheetPdf(viewingTask, revision.revision)} className="rounded-lg border border-[#ADC2A9] bg-white px-2 py-1 text-xs font-semibold text-[#496344] disabled:opacity-50">
                                {worksheetSubmitting ? "กำลังดำเนินการ" : "สร้าง PDF อีกครั้ง"}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {viewingTask.resourceUrl && (
                  <a href={viewingTask.resourceUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#ADC2A9]/40 bg-[#F4F6F1] px-4 py-3 text-xs font-bold text-[#304a38] transition hover:bg-[#eaf0e7]">
                    <Link2 className="h-3.5 w-3.5" /> เปิดลิงก์ประกอบงาน <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                {viewingTask.mode === "GOOGLE_FORM" && viewingTask.actionUrl && (
                  <a href={viewingTask.actionUrl} target="_blank" rel="noopener noreferrer" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#242e24] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#5e6e5e]">
                    เปิด Google Forms <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                {viewingTask.worksheet && (
                  <section className="space-y-4 rounded-2xl border border-[#ADC2A9]/40 bg-white p-4">
                    <div>
                      <p className="text-sm font-black text-[#242e24]">{viewingTask.worksheet.title}</p>
                      {viewingTask.worksheet.content.instructions && <p className="mt-1 whitespace-pre-wrap text-xs leading-6 text-[#687565]">{viewingTask.worksheet.content.instructions}</p>}
                      <p className="mt-2 text-[11px] text-[#71816c]">พิมพ์คำตอบลงบนเส้นบรรทัดด้านล่าง ระบบจะส่งคำตอบให้ครูตรวจ</p>
                    </div>
                    {(viewingTask.worksheet.content.sections || []).map((section, sectionIndex) => (
                      <section key={sectionIndex} className="space-y-3 border-t border-[#edf0e9] pt-3">
                        <h3 className="text-sm font-bold text-[#304a38]">{section.heading}</h3>
                        {section.body && <p className="whitespace-pre-wrap text-xs leading-6 text-[#687565]">{section.body}</p>}
                        {(section.items || []).map((prompt, itemIndex) => {
                          const answerKey = sectionIndex + "_" + itemIndex;
                          const savedAnswer = viewingTask.submission?.response?.[answerKey];
                          const readOnly = viewingTask.status === "submitted" && viewingTask.submission?.status !== "RETURNED";
                          return (
                            <label key={answerKey} className="block">
                              <span className="mb-1 block text-xs font-semibold leading-6 text-[#263b2a]">{itemIndex + 1}. {prompt}</span>
                              <textarea
                                rows={Math.max(2, Math.min(12, section.responseLines ?? 3))}
                                readOnly={readOnly}
                                value={readOnly ? (savedAnswer || "") : (worksheetAnswers[answerKey] ?? "")}
                                onChange={(event) => setWorksheetAnswers((current) => ({ ...current, [answerKey]: event.target.value }))}
                                placeholder="พิมพ์คำตอบของนักเรียนตรงนี้..."
                                className="w-full resize-y rounded-lg border-0 border-b border-[#b9c8b5] bg-transparent px-2 py-1 text-base leading-[28px] text-[#1d2d1b] outline-none focus:bg-[#f8faf7] focus:ring-1 focus:ring-[#8ca58a] sm:text-sm"
                                style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 27px, #cbd5c8 27px, #cbd5c8 28px)", backgroundSize: "100% 28px" }}
                              />
                            </label>
                          );
                        })}
                      </section>
                    ))}
                    {viewingTask.submission?.status === "RETURNED" && (
                      <p className="rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-900">ครูส่งใบงานกลับให้แก้ไข กรุณาปรับปรุงคำตอบแล้วส่งใหม่ {viewingTask.submission.feedback}</p>
                    )}
                    {viewingTask.status === "submitted" && viewingTask.submission?.status !== "RETURNED" && (
                      <p className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold leading-5 text-emerald-800">ส่งงานแล้ว คะแนนรอคุณครูตรวจสอบ</p>
                    )}
                    {worksheetError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{worksheetError}</p>}
                  </section>
                )}

                {viewTaskError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{viewTaskError}</p>}
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-[#e5ece2] pt-4">
                <button type="button" onClick={() => setViewingTask(null)} className="rounded-xl border border-[#ADC2A9]/50 px-4 py-2.5 text-xs font-bold text-[#5e6e5e] transition hover:bg-[#FEF5ED]">ปิด</button>
                {viewingTask.worksheet && viewingTask.status === "pending" && (
                  <button type="button" disabled={worksheetSubmitting} onClick={() => void submitOnlineWorksheet(viewingTask)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#304a38] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1f3427] disabled:opacity-50">
                    {worksheetSubmitting ? "กำลังส่งใบงาน..." : "ส่งใบงานให้ครูตรวจ"}
                  </button>
                )}
                {viewingTask.status === "pending" && viewingTask.mode === "SYSTEM_UPLOAD" && (
                  <button
                    type="button"
                    onClick={() => { setSelectedTask(viewingTask); setViewingTask(null); setSelectedFiles([]); setUploadError(""); }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#242e24] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#5e6e5e]"
                  >
                    ไปหน้าส่งงาน <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </motion.section>
          </div>
        )}
      </AnimatePresence>

      {/* Submission Modal Sheet */}
      <AnimatePresence>
        {selectedTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[2.5rem] border border-white bg-white p-6 shadow-2xl sm:p-8 space-y-5 relative"
            >
              <div className="flex items-start justify-between border-b border-[#e5ece2] pb-4">
                <div>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#D3E4CD] text-[#242e24]">
                    {selectedTask.subject}
                  </span>
                  <h3 className="mt-1 break-words [overflow-wrap:anywhere] text-base font-black text-[#242e24]">{selectedTask.title}</h3>
                  <p className="text-xs text-[#5e6e5e]">กำหนดส่ง: {selectedTask.dueDate}</p>
                </div>
                <button
                  onClick={() => setSelectedTask(null)}
                  className="p-1 rounded-full bg-[#FEF5ED] text-[#5e6e5e] hover:bg-[#D3E4CD] transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-[#5e6e5e] bg-[#FEF5ED] p-3.5 rounded-2xl border border-[#ADC2A9]/30">
                  {selectedTask.desc}
                </p>

                {selectedTask.resourceUrl && (
                  <a href={selectedTask.resourceUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#ADC2A9]/40 bg-[#F4F6F1] px-4 py-3 text-xs font-bold text-[#304a38] transition hover:bg-[#eaf0e7]">
                    <Link2 className="h-3.5 w-3.5" /> เปิดลิงก์ประกอบงาน <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {selectedTask.mode === "GOOGLE_FORM" && selectedTask.actionUrl ? (
                  <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 space-y-2">
                    <p className="text-xs font-bold text-blue-900">งานนี้ทำผ่าน Google Forms</p>
                    <a href={selectedTask.actionUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition">เปิด Google Forms <ExternalLink className="h-3.5 w-3.5" /></a>
                  </div>
                ) : selectedTask.mode === "TEACHER_CHECK" ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-6 text-emerald-900">{selectedTask.submission?.status === "PENDING_GRADEBOOK" ? "มีบันทึกการส่งเดิม แต่ยังไม่มีคะแนนในสมุดออนไลน์ ระบบจึงยังนับเป็นงานค้าง" : selectedTask.submission?.status === "RETURNED" ? "ครูส่งงานกลับให้แก้ไข กรุณาปรับปรุงงานแล้วนำมาส่งครูอีกครั้ง" : selectedTask.submission?.status === "REVIEWED" ? "ครูตรวจงานนี้แล้ว" : "งานนี้ให้ทำลงสมุดหรือกระดาษ แล้วนำไปส่งให้ครูตรวจในชั้นเรียน ไม่ต้องอัปโหลดไฟล์ในระบบ"}{selectedTask.submission?.feedback && <p className="mt-2 font-semibold">ความคิดเห็นครู: {selectedTask.submission.feedback}</p>}{selectedTask.submission?.submittedAt && <p className="mt-1">บันทึกการส่งล่าสุด: {new Date(selectedTask.submission.submittedAt).toLocaleString("th-TH")}</p>}</div>
                    {!!selectedTask.files?.length && <div className="rounded-2xl border border-[#ADC2A9]/30 bg-[#FEF5ED]/70 p-4"><p className="mb-2 text-xs font-bold text-[#242e24]">ไฟล์คำสั่งงานจากครู</p>{selectedTask.files.map((file) => <button key={file.id} type="button" onClick={async () => { const response = await fetch("/api/files/download?kind=assignment&fileId=" + encodeURIComponent(file.id)); const result = await response.json(); if (response.ok && result.url) window.open(result.url, "_blank", "noopener,noreferrer"); else setUploadError(result.error || "เปิดไฟล์ไม่สำเร็จ"); }} className="flex w-full items-center justify-between gap-3 py-1 text-left text-xs font-semibold text-[#4d5f4a] hover:underline"><span className="min-w-0 flex-1 truncate" title={file.fileName}>{file.fileName}</span><span className="shrink-0">ดาวน์โหลด</span></button>)}</div>}
                  </div>
                ) : selectedTask.mode === "SYSTEM_UPLOAD" ? (
                  <div className="space-y-3">
                    {!!selectedTask.files?.length && <div className="rounded-2xl border border-[#ADC2A9]/30 bg-[#FEF5ED]/70 p-4"><p className="mb-2 text-xs font-bold text-[#242e24]">ไฟล์จากครู</p>{selectedTask.files.map((file) => <button key={file.id} type="button" onClick={async () => { const response = await fetch("/api/files/download?kind=assignment&fileId=" + encodeURIComponent(file.id)); const result = await response.json(); if (response.ok && result.url) window.open(result.url, "_blank", "noopener,noreferrer"); else setUploadError(result.error || "เปิดไฟล์ไม่สำเร็จ"); }} className="flex w-full items-center justify-between gap-3 py-1 text-left text-xs font-semibold text-[#4d5f4a] hover:underline"><span className="min-w-0 flex-1 truncate" title={file.fileName}>{file.fileName}</span><span className="shrink-0">ดาวน์โหลด</span></button>)}</div>}
                    {selectedTask.submission && <div className={selectedTask.submission.status === "RETURNED" ? "rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950" : "rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"}><p className="font-bold">{selectedTask.submission.status === "PENDING_GRADEBOOK" ? "ยังไม่มีคะแนนในสมุดออนไลน์ · ยังนับเป็นงานค้าง" : selectedTask.submission.status === "RETURNED" ? "ครูส่งงานกลับให้แก้ไข" : selectedTask.submission.status === "REVIEWED" ? "ครูตรวจงานแล้ว" : "ส่งงานแล้ว"}{selectedTask.submission.isLate ? " · ส่งล่าช้า" : ""}</p><p className="mt-1">เวลาส่งล่าสุด: {new Date(selectedTask.submission.submittedAt).toLocaleString("th-TH")}</p>{selectedTask.submission.feedback && <p className="mt-2">ความคิดเห็นครู: {selectedTask.submission.feedback}</p>}{!!selectedTask.submission.files.length && <p className="mt-2">ส่งแล้ว {selectedTask.submission.files.length} ไฟล์</p>}</div>}
                    {selectedTask.submission?.status !== "REVIEWED" && <div className="space-y-2"><label className="text-xs font-bold text-[#242e24] flex items-center gap-1.5"><Upload className="h-3.5 w-3.5 text-[#99A799]" /> {selectedTask.submission?.status === "RETURNED" ? "เลือกไฟล์ฉบับแก้ไข" : "เลือกไฟล์งาน (PDF, รูปภาพ, DOC/DOCX)"}</label><input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={(event) => setSelectedFiles(Array.from(event.target.files || []))} className="block w-full rounded-2xl border border-[#ADC2A9]/40 bg-[#FEF5ED]/90 p-3 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#D3E4CD] file:px-3 file:py-2 file:text-xs file:font-bold" />{selectedFiles.length > 0 && <p className="text-xs text-[#5e6e5e]">รอส่งอีก {selectedFiles.length} ไฟล์</p>}</div>}
                    {uploadError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{uploadError}</p>}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">งานนี้มาจากสมุดคะแนนเดิม โปรดดำเนินการตามวิธีที่ครูกำหนด งานจะไม่ถูกบันทึกว่าส่งแล้วจากการกดปุ่มในหน้าจอนี้</div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setSelectedTask(null)}
                  className="px-5 py-2.5 rounded-xl border border-[#ADC2A9]/40 text-xs font-bold text-[#5e6e5e] hover:bg-[#FEF5ED] transition cursor-pointer"
                >
                  ปิด
                </button>
                {selectedTask.mode === "SYSTEM_UPLOAD" && selectedTask.submission?.status !== "REVIEWED" ? (
                  <button disabled={uploading || selectedFiles.length === 0} onClick={async () => {
                    if (!selectedTask.assignmentId || !selectedFiles.length) return;
                    setUploading(true);
                    setUploadError("");
                    const pendingFiles = [...selectedFiles];
                    try {
                      const alreadyUploaded = new Set((selectedTask.submission?.files || []).map((item) => item.fileName.toLocaleLowerCase()));
                      while (pendingFiles.length > 0) {
                        const originalFile = pendingFiles[0];
                        const file = await compressImageBalanced(originalFile);
                        if (alreadyUploaded.has(file.name.toLocaleLowerCase())) {
                          pendingFiles.shift();
                          setSelectedFiles([...pendingFiles]);
                          continue;
                        }
                        const presignResponse = await fetch("/api/files/drive-upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignmentId: selectedTask.assignmentId, fileName: file.name, contentType: file.type, sizeBytes: file.size }) });
                        const presign = await presignResponse.json();
                        if (!presignResponse.ok) throw new Error(presign.error || "เตรียมอัปโหลดไม่สำเร็จ");
                        const safeFileName = String(presign.fileName || file.name);
                        if (alreadyUploaded.has(safeFileName.toLocaleLowerCase())) {
                          pendingFiles.shift();
                          setSelectedFiles([...pendingFiles]);
                          continue;
                        }
                        const uploadResponse = await fetch(presign.sessionUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
                        if (!uploadResponse.ok) throw new Error("อัปโหลดไฟล์ " + file.name + " ไปยัง Google Drive ไม่สำเร็จ");
                        const uploaded = await uploadResponse.json();
                        if (!uploaded?.id) throw new Error("Google Drive ไม่ได้ส่งรหัสไฟล์กลับมา");
                        const completeResponse = await fetch("/api/files/drive-complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignmentId: selectedTask.assignmentId, driveFileId: uploaded.id, fileName: safeFileName, contentType: file.type, sizeBytes: file.size }) });
                        const complete = await completeResponse.json();
                        if (!completeResponse.ok) throw new Error(complete.error || "บันทึกไฟล์ไม่สำเร็จ");
                        const submittedAt = complete.submission.submittedAt as string;
                        alreadyUploaded.add(String(complete.file.fileName).toLocaleLowerCase());
                        setSelectedTask((current) => current ? {
                          ...current,
                          submission: {
                            id: complete.submission.id,
                            status: "SUBMITTED",
                            submittedAt,
                            isLate: Boolean(current.dueAt && new Date(submittedAt) > new Date(current.dueAt)),
                            score: null,
                            feedback: "",
                            files: [...(current.submission?.files || []), complete.file],
                          },
                        } : current);
                        pendingFiles.shift();
                        setSelectedFiles([...pendingFiles]);
                      }
                      setSelectedFiles([]);
                      await checkCurrentSession();
                    } catch (error) {
                      setSelectedFiles([...pendingFiles]);
                      setUploadError(error instanceof Error ? error.message : "ส่งงานไม่สำเร็จ");
                    } finally {
                      setUploading(false);
                    }
                  }} className="px-6 py-2.5 rounded-xl bg-[#242e24] text-white text-xs font-bold hover:bg-[#5e6e5e] transition shadow-md disabled:opacity-50 disabled:cursor-not-allowed">{uploading ? "กำลังส่งไฟล์..." : selectedTask.submission?.status === "RETURNED" ? "ส่งงานฉบับแก้ไข" : "ยืนยันการส่งงาน"}</button>
                ) : (
                  <button onClick={() => { setSelectedTask(null); setSelectedFiles([]); setUploadError(""); }} className="px-6 py-2.5 rounded-xl bg-[#242e24] text-white text-xs font-bold hover:bg-[#5e6e5e] transition shadow-md">{selectedTask.mode === "TEACHER_CHECK" ? "รับทราบ" : "ปิด"}</button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="relative z-10 text-center text-xs text-[#99A799] space-y-1 py-4">
        <p className="font-bold text-[#242e24]">งานของครู • Student Task & Grade Suite</p>
        <p className="text-[11px]">© 2026 ngankhongkhru.com • สงวนลิขสิทธิ์</p>
      </footer>
    </div>
  );
}
