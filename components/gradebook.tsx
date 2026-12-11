"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronUp, Download, FileSpreadsheet, Loader2, Pencil, Plus, RefreshCw, Save, Search, Trash2, Upload, X } from "lucide-react";
import { compareByRollNo } from "@/lib/student-sort";
import { canShowWorksheetScore, worksheetGradebookCellStatus } from "@/lib/worksheet-status";

type Period = "MIDTERM" | "AFTER_MIDTERM";
type Classroom = { id: string; name: string };
type Student = { id: string; rollNo: string; studentNo: string; name: string };
type Score = { studentId: string; score: number | null };
type PendingFormScore = { id: string; responseId: string; rollNo: string; studentName: string; room: string; manualReviewRequired: boolean; score: number; submittedAt: string | null };
type Column = { id: string; title: string; period: Period; maxScore: number; examId: string | null; googleFormId: string | null; scores: Score[]; pendingFormScores: PendingFormScore[]; assignment: { id: string; worksheetMaterialId: string | null; submissions: { studentId: string; status: "SUBMITTED" | "REVIEWED" | "RETURNED" }[] } | null; exam: { title: string } | null; googleForm: { material: { title: string } } | null; teachingAssignment: { id: string; subject: { id: string; code: string; name: string } } | null };
type ExamOption = { id: string; title: string; classId: string | null; _count: { questions: number }; gradeColumn: { id: string } | null };
type FormOption = { id: string; material: { title: string }; gradeColumn: { id: string } | null };
type TeachingAssignmentOption = { id: string; subject: { id: string; code: string; name: string }; classroom: Classroom };
type Payload = { classes: Classroom[]; classroom?: Classroom; students?: Student[]; matchingStudents?: (Student & { className: string })[]; columns?: Column[]; exams: ExamOption[]; googleForms: FormOption[]; teachingAssignments?: TeachingAssignmentOption[] };
type SheetScore = { columnId: string; score: number };
type SheetRow = { room?: string; rollNo?: string; studentNo?: string; name?: string; scores: SheetScore[] };

const periods: { id: Period; label: string }[] = [
  { id: "MIDTERM", label: "ก่อนกลางภาค" },
  { id: "AFTER_MIDTERM", label: "หลังกลางภาค" },
];
const inputClass = "w-full rounded-xl border border-[#ddd7c9] bg-[#fffefa] px-3 py-2.5 text-sm text-[#303832] shadow-sm outline-none transition focus:border-[#9b8050] focus:ring-2 focus:ring-[#e8dfca] disabled:cursor-not-allowed disabled:bg-[#f2f0e9]";
const keyOf = (columnId: string, studentId: string) => `${columnId}:${studentId}`;
const normalScore = (score: number | null, maxScore: number) => Math.min(Math.max(score ?? 0, 0), maxScore);

export function Gradebook({ initialClassId = "" }: { initialClassId?: string }) {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [classId, setClassId] = useState(initialClassId);
  const [period, setPeriod] = useState<Period>("AFTER_MIDTERM");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [maxScore, setMaxScore] = useState("10");
  const [sourceType, setSourceType] = useState("manual");
  const [sourceId, setSourceId] = useState("");
  const [teachingAssignmentId, setTeachingAssignmentId] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("__auto__");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [needsGoogleReauth, setNeedsGoogleReauth] = useState(false);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [importRows, setImportRows] = useState<SheetRow[]>([]);
  const [importFile, setImportFile] = useState("");
  const [pendingAssignments, setPendingAssignments] = useState<Record<string, string>>({});
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const [loadedWidthStorageKey, setLoadedWidthStorageKey] = useState("");
  const [columnOrder, setColumnOrder] = useState<string[]>([]);
  const [loadedColumnOrderStorageKey, setLoadedColumnOrderStorageKey] = useState("");
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editingColumnTitle, setEditingColumnTitle] = useState("");
  const [showStickyTaskHeader, setShowStickyTaskHeader] = useState(false);
  const stickyHeaderSentinelRef = useRef<HTMLDivElement>(null);
  const stickyHeaderScrollRef = useRef<HTMLDivElement>(null);
  const gradeTableScrollRef = useRef<HTMLDivElement>(null);
  const [resizingColumn, setResizingColumn] = useState<{ columnId: string; startX: number; startWidth: number } | null>(null);
  const columnWidthStorageKey = `gradebook-column-widths:${classId}:${period}:${subjectFilter}`;
  const columnOrderStorageKey = `gradebook-column-order:${classId}:${period}:${subjectFilter}`;
  const teachingAssignments = useMemo(() => payload?.teachingAssignments || [], [payload?.teachingAssignments]);
  const allColumns = payload?.columns || [];
  const columns = useMemo(() => {
    if (subjectFilter === "all" || subjectFilter === "__auto__") return allColumns;
    if (subjectFilter === "__unassigned__") return allColumns.filter((column) => !column.teachingAssignment);
    return allColumns.filter((column) => column.teachingAssignment?.id === subjectFilter);
  }, [allColumns, subjectFilter]);

  const load = useCallback(async (selectedId = classId) => {
    const response = await fetch(selectedId ? `/api/gradebook?classId=${encodeURIComponent(selectedId)}` : "/api/gradebook");
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error || "โหลดสมุดคะแนนไม่สำเร็จ");
    const data = body as Payload;
    setPayload(data);
    if (!selectedId && data.classes[0]) setClassId(data.classes[0].id);
    setDraft({});
  }, [classId]);

  useEffect(() => { if (!initialClassId) void load("").catch((error) => setMessage(error.message)); }, [initialClassId]);
  useEffect(() => { if (classId) void load(classId).catch((error) => setMessage(error.message)); }, [classId]);
  useEffect(() => {
    if (payload?.classroom?.id !== classId || subjectFilter !== "__auto__") return;
    const firstLinked = teachingAssignments.find((item) =>
      allColumns.some((column) => column.teachingAssignment?.id === item.id),
    );
    setSubjectFilter(firstLinked?.id || (allColumns.some((column) => !column.teachingAssignment) ? "__unassigned__" : teachingAssignments[0]?.id || "all"));
  }, [payload?.classroom?.id, classId, subjectFilter, teachingAssignments, allColumns]);
  useEffect(() => {
    if (!teachingAssignments.some((item) => item.id === teachingAssignmentId)) {
      setTeachingAssignmentId(teachingAssignments.length === 1 ? teachingAssignments[0].id : "");
    }
  }, [teachingAssignments, teachingAssignmentId]);
  useEffect(() => {
    let savedWidths: Record<string, number> = {};
    try {
      const raw = window.localStorage.getItem(columnWidthStorageKey);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        savedWidths = Object.fromEntries(
          Object.entries(parsed).filter((entry): entry is [string, number] =>
            typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= 112 && entry[1] <= 420,
          ),
        );
      }
    } catch {
      savedWidths = {};
    }
    setColumnWidths(savedWidths);
    setLoadedWidthStorageKey(columnWidthStorageKey);
  }, [columnWidthStorageKey]);
  useEffect(() => {
    if (loadedWidthStorageKey !== columnWidthStorageKey) return;
    try {
      window.localStorage.setItem(columnWidthStorageKey, JSON.stringify(columnWidths));
    } catch {
      // Keep the gradebook usable when browser storage is unavailable or full.
    }
  }, [columnWidths, loadedWidthStorageKey, columnWidthStorageKey]);

  useEffect(() => {
    let savedOrder: string[] = [];
    try {
      const raw = window.localStorage.getItem(columnOrderStorageKey);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) savedOrder = parsed.filter((id): id is string => typeof id === "string");
    } catch {
      savedOrder = [];
    }
    setColumnOrder(savedOrder);
    setLoadedColumnOrderStorageKey(columnOrderStorageKey);
  }, [columnOrderStorageKey]);
  useEffect(() => {
    if (loadedColumnOrderStorageKey !== columnOrderStorageKey) return;
    try {
      window.localStorage.setItem(columnOrderStorageKey, JSON.stringify(columnOrder));
    } catch {
      // Keep manual ordering available for the current session if storage is unavailable.
    }
  }, [columnOrder, loadedColumnOrderStorageKey, columnOrderStorageKey]);

  useEffect(() => {
    const sentinel = stickyHeaderSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setShowStickyTaskHeader(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    }, { threshold: 0 });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [classId, period, subjectFilter]);

  useEffect(() => {
    if (showStickyTaskHeader && stickyHeaderScrollRef.current && gradeTableScrollRef.current) {
      stickyHeaderScrollRef.current.scrollLeft = gradeTableScrollRef.current.scrollLeft;
    }
  }, [showStickyTaskHeader]);

  const students = payload?.students || [];
  const sortedStudents = useMemo(() => [...students].sort(compareByRollNo), [students]);
  const visibleStudents = useMemo(() => {
    const query = studentSearch.normalize("NFC").trim().toLocaleLowerCase("th-TH");
    if (!query) return sortedStudents;
    return sortedStudents.filter((student) =>
      [student.name, student.rollNo, student.studentNo].some((value) =>
        String(value || "").normalize("NFC").toLocaleLowerCase("th-TH").includes(query),
      ),
    );
  }, [sortedStudents, studentSearch]);
  const matchingStudents = payload?.matchingStudents || sortedStudents.map((student) => ({ ...student, className: payload?.classroom?.name || "" }));
  const periodColumns = useMemo(() => {
    const items = columns.filter((column) => column.period === period);
    const positions = new Map(columnOrder.map((id, index) => [id, index]));
    return [...items].sort((a, b) => (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }, [columns, period, columnOrder]);
  const unmatchedFormScores = useMemo(() => columns.flatMap((column) => column.pendingFormScores.map((pending) => ({ column, pending }))), [columns]);
  const scoreAt = (column: Column, studentId: string) => {
    if (column.assignment?.worksheetMaterialId) {
      const submission = column.assignment.submissions.find((item) => item.studentId === studentId);
      if (!canShowWorksheetScore(true, submission?.status)) return null;
    }
    return column.scores.find((score) => score.studentId === studentId)?.score ?? null;
  };
  const worksheetStatusAt = (column: Column, studentId: string) => {
    const submission = column.assignment?.submissions.find((item) => item.studentId === studentId);
    return worksheetGradebookCellStatus(
      Boolean(column.assignment?.worksheetMaterialId),
      submission?.status,
      scoreAt(column, studentId) !== null,
    );
  };
  const scoreValue = (column: Column, studentId: string) => {
    const key = keyOf(column.id, studentId);
    if (Object.prototype.hasOwnProperty.call(draft, key)) return draft[key];
    const saved = scoreAt(column, studentId);
    return saved === null ? "" : String(normalScore(saved, column.maxScore));
  };
  const sum = (student: Student, subset: Column[]) => subset.reduce(
    (total, column) => total + normalScore(scoreAt(column, student.id), column.maxScore),
    0,
  );
  const bonusSum = (student: Student, subset: Column[]) => subset.reduce(
    (total, column) => total + Math.max((scoreAt(column, student.id) ?? 0) - column.maxScore, 0),
    0,
  );
  const maxSum = (subset: Column[]) => subset.reduce((total, column) => total + column.maxScore, 0);

  async function addColumn(event: React.FormEvent) {
    event.preventDefault();
    if (!classId) return;
    setBusy(true); setMessage(""); setNeedsGoogleReauth(false);
    try {
      const response = await fetch("/api/gradebook", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ classId, title, period, maxScore: Number(maxScore), sourceType, sourceId, teachingAssignmentId: teachingAssignmentId || null }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "เพิ่มช่องคะแนนไม่สำเร็จ");
      setShowAdd(false); setTitle(""); setSourceId("");
      setSubjectFilter(teachingAssignmentId || "all");
      let notice = sourceType === "online" ? "สร้างงานส่งออนไลน์เป็นฉบับร่างแล้ว ไปหน้า “มอบหมายและติดตามงาน” เพื่อแนบไฟล์โจทย์ก่อนเผยแพร่" : body.taskSynced ? "เพิ่มงานในสมุดออนไลน์และซิงก์ไปหน้ามอบหมาย/นักเรียนแล้ว" : sourceType === "exam" ? "บันทึกช่องคะแนนข้อสอบแล้ว (ข้อสอบไม่แสดงเป็นงานค้าง)" : "เพิ่มช่องคะแนนแล้ว";
      if (sourceType === "google_form") {
        const sync = await fetch(`/api/gradebook/columns/${body.id}/sync`, { method: "POST" });
        const result = await sync.json().catch(() => null);
        if (!sync.ok && sync.status === 403 && result?.action === "reauthorize") setNeedsGoogleReauth(true);
        notice = sync.ok ? `เพิ่มแล้วและนำเข้าคะแนน ${result.imported} คน${result.pending ? ` · รอจับคู่กับรายชื่อ ${result.pending} รายการ` : ""}${result.skipped ? ` · ข้าม ${result.skipped} รายการ` : ""}` : `เพิ่มช่องแล้ว แต่ซิงก์ไม่สำเร็จ: ${result?.error || "กรุณากดซิงก์อีกครั้ง"}`;
      }
      await load(classId); setMessage(notice);
    } catch (error) { setMessage(error instanceof Error ? error.message : "เพิ่มช่องคะแนนไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function updateColumnTitle(column: Column) {
    const nextTitle = editingColumnTitle.trim();
    if (!nextTitle) { setMessage("กรุณากรอกชื่องาน"); return; }
    if (nextTitle.length > 120) { setMessage("ชื่องานต้องไม่เกิน 120 ตัวอักษร"); return; }
    if (nextTitle === column.title) { setEditingColumnId(null); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/gradebook/columns/${column.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: nextTitle }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "แก้ไขชื่องานไม่สำเร็จ");
      setEditingColumnId(null);
      await load(classId);
      setMessage("แก้ไขชื่องานแล้ว โดยคงคะแนนเดิมไว้");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "แก้ไขชื่องานไม่สำเร็จ");
    } finally { setBusy(false); }
  }

  function moveColumn(columnId: string, direction: -1 | 1) {
    const currentIndex = periodColumns.findIndex((column) => column.id === columnId);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= periodColumns.length) return;
    const next = [...periodColumns];
    [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
    setColumnOrder(next.map((column) => column.id));
  }

  async function updateColumnSubject(column: Column, nextAssignmentId: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/gradebook/columns/${column.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teachingAssignmentId: nextAssignmentId || null }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "เปลี่ยนรายวิชาไม่สำเร็จ");
      setSubjectFilter(nextAssignmentId || "all");
      setSelectedColumns([]);
      await load(classId);
      setMessage("เชื่อมรายวิชากับช่องคะแนนแล้ว");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "เปลี่ยนรายวิชาไม่สำเร็จ");
    } finally { setBusy(false); }
  }

  async function saveScore(column: Column, student: Student) {
    const key = keyOf(column.id, student.id);
    if (!Object.prototype.hasOwnProperty.call(draft, key)) return;
    const raw = draft[key].trim();
    const score = raw === "" ? null : Number(raw);
    if (score !== null && !Number.isFinite(score)) {
      setMessage(`กรุณากรอกคะแนนของ ${student.name} เป็นตัวเลข`); return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/gradebook/scores", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ columnId: column.id, studentId: student.id, score }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "บันทึกคะแนนไม่สำเร็จ");
      await load(classId); setMessage("บันทึกคะแนนแล้ว");
    } catch (error) { setMessage(error instanceof Error ? error.message : "บันทึกคะแนนไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function syncForm(column: Column) {
    setBusy(true); setMessage(""); setNeedsGoogleReauth(false);
    try {
      const response = await fetch(`/api/gradebook/columns/${column.id}/sync`, { method: "POST" });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 403 && body?.action === "reauthorize") setNeedsGoogleReauth(true);
        throw new Error(body?.error || "ซิงก์คะแนนไม่สำเร็จ");
      }
      await load(classId);
      let detail = `นำเข้าคะแนน ${body.imported} คน`;
      if (body.pending) detail += ` · รอจับคู่รายชื่อ ${body.pending} รายการ`;
      if (body.skipped) detail += ` · ข้าม ${body.skipped} รายการ (ตรวจเลขที่/ห้อง/ชื่อให้ตรงกับห้องนี้)`;
      if (body.ungraded) detail += ` · ยังไม่มีคะแนนที่ตรวจแล้ว ${body.ungraded} รายการ`;
      if (!body.imported && !body.pending) {
        if (!body.responsesSeen) detail += " · ยังไม่มีคำตอบในฟอร์ม";
        else if (body.ungraded === body.responsesSeen) detail += " · Google Forms ยังไม่ส่งคะแนนให้ระบบ ตรวจว่าเปิดเป็นแบบทดสอบและตรวจ/เผยแพร่คะแนนแล้ว";
        else if (!body.skipped) detail += " · ไม่พบแถวที่จับคู่กับนักเรียนในห้องนี้";
      }
      setMessage(`${detail} · พบคำตอบ ${body.responsesSeen ?? 0} รายการ`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "ซิงก์คะแนนไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function matchPendingScore(column: Column, pending: PendingFormScore) {
    const studentId = pendingAssignments[pending.id];
    if (!studentId) {
      setMessage("กรุณาเลือกนักเรียนที่จะจับคู่กับคะแนนนี้");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/gradebook/columns/${column.id}/pending/${pending.id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "จับคู่คะแนนไม่สำเร็จ");
      await load(classId);
      setMessage(`จับคู่คะแนน ${pending.score} ให้กับนักเรียนแล้ว`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "จับคู่คะแนนไม่สำเร็จ");
    } finally { setBusy(false); }
  }

  async function deleteColumn(column: Column) {
    if (!window.confirm(`ลบช่องคะแนน “${column.title}” และคะแนนในช่องนี้หรือไม่`)) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/gradebook/columns/${column.id}`, { method: "DELETE" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "ลบช่องคะแนนไม่สำเร็จ");
      await load(classId); setMessage("ลบช่องคะแนนแล้ว");
    } catch (error) { setMessage(error instanceof Error ? error.message : "ลบช่องคะแนนไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function deleteSelectedColumns() {
    const selected = columns.filter((column) => selectedColumns.includes(column.id));
    if (!selected.length || !window.confirm(`ลบช่องคะแนน ${selected.length} ช่องและคะแนนในช่องหรือไม่?`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/gradebook/columns", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: selected.map((column) => column.id) }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "ลบช่องคะแนนไม่สำเร็จ");
      setSelectedColumns([]); await load(classId); setMessage(`ลบช่องคะแนน ${body.deleted} ช่องแล้ว`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "ลบช่องคะแนนไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  function exportCsv() {
    const safe = (value: unknown) => { const text = String(value ?? ""); return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`; };
    const rows: unknown[][] = [["เลขที่", "รหัสนักเรียน", "ชื่อ-นามสกุล", ...columns.map((column) => `${column.title} (${periods.find((item) => item.id === column.period)?.label}, เต็ม ${column.maxScore})`), ...periods.map((item) => `${item.label} (รวมเต็ม ${maxSum(columns.filter((column) => column.period === item.id))})`), "รวมคะแนนเก็บ (ไม่รวมพิเศษ)", "คะแนนเต็ม", "คะแนนพิเศษ"]];
    for (const student of sortedStudents) rows.push([student.rollNo, student.studentNo, student.name, ...columns.map((column) => { const score = scoreAt(column, student.id); return score === null ? "" : normalScore(score, column.maxScore); }), ...periods.map((item) => sum(student, columns.filter((column) => column.period === item.id))), sum(student, columns), maxSum(columns), bonusSum(student, columns)]);
    const blob = new Blob(["\uFEFF" + rows.map((row) => row.map(safe).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `คะแนน-${payload?.classroom?.name || "ห้องเรียน"}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  async function downloadScoreTemplate() {
    const XLSX = await import("xlsx");
    const activeColumns = columns;
    const headers = ["เลขที่", "รหัสนักเรียน", "ชื่อ-นามสกุล", ...activeColumns.map((column) => `${column.title} (${periods.find((item) => item.id === column.period)?.label}, เต็ม ${column.maxScore})`)];
    const rows = [headers, ...sortedStudents.map((student) => [student.rollNo, student.studentNo, student.name, ...activeColumns.map(() => "")])];
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "คะแนน");
    XLSX.writeFile(book, `แม่แบบคะแนน-${payload?.classroom?.name || "ห้องเรียน"}.xlsx`);
  }

  async function readScoreFile(file?: File) {
    setImportRows([]); setImportFile(file?.name || ""); setMessage("");
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: false });
      const sheet = book.Sheets[book.SheetNames[0]];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false });
      const normalize = (value: unknown) => String(value ?? "").normalize("NFC").trim().replace(/[\s_-]+/g, "").toLocaleLowerCase("th-TH");
      const rollHeaders = new Set(["เลขที่", "ลําดับ", "ลำดับ", "ลำดับที่", "เลขที่นักเรียน", "rollno", "no"]);
      const studentHeaders = new Set(["รหัสนักเรียน", "รหัสประจําตัว", "รหัสประจำตัว", "studentno", "studentid"]);
      const nameHeaders = new Set(["ชื่อ", "ชื่อสกุล", "ชื่อ-สกุล", "ชื่อ-นามสกุล", "ชื่อนามสกุล", "นักเรียน", "name", "fullname"]);
      const roomHeaders = new Set(["ห้อง", "ห้องเรียน", "ชั้น", "ชั้น/ห้อง", "ระดับชั้น/ห้อง", "class", "classroom"]);
      let headerIndex = -1;
      let rollIndex = -1; let studentIndex = -1; let nameIndex = -1; let roomIndex = -1;
      let scoreColumns: { index: number; columnId: string }[] = [];
      for (let rowIndex = 0; rowIndex < Math.min(matrix.length, 30); rowIndex++) {
        const headers = (matrix[rowIndex] || []).map(normalize);
        const r = headers.findIndex((value) => rollHeaders.has(value));
        const s = headers.findIndex((value) => studentHeaders.has(value));
        const n = headers.findIndex((value) => nameHeaders.has(value));
        const room = headers.findIndex((value) => roomHeaders.has(value));
        if (r < 0 && s < 0 && n < 0) continue;
        headerIndex = rowIndex; rollIndex = r; studentIndex = s; nameIndex = n; roomIndex = room;
        scoreColumns = headers.flatMap((header, index) => {
          const matches = columns.filter((column) => {
            const simple = normalize(column.title);
            const exportHeader = normalize(`${column.title} (${periods.find((item) => item.id === column.period)?.label}, เต็ม ${column.maxScore})`);
            return header === simple || header === exportHeader || (simple.length >= 3 && header.startsWith(simple) && header.includes(normalize(periods.find((item) => item.id === column.period)?.label || "")));
          });
          return matches.length === 1 ? [{ index, columnId: matches[0].id }] : [];
        });
        if (scoreColumns.length) break;
      }
      if (headerIndex < 0) throw new Error("หาแถวหัวตารางไม่เจอ ต้องมีคอลัมน์เลขที่/รหัสนักเรียน/ชื่อ");
      if (!scoreColumns.length) throw new Error("ไม่พบหัวคอลัมน์คะแนนที่ตรงกับงานในสมุดคะแนน ดาวน์โหลดแม่แบบแล้วใส่คะแนนในไฟล์นั้นได้เลย");
      const parsed: SheetRow[] = [];
      for (const row of matrix.slice(headerIndex + 1)) {
        const value = (index: number) => index < 0 ? "" : String(row[index] ?? "").trim();
        const scores = scoreColumns.flatMap(({ index, columnId }) => {
          const raw = value(index);
          if (!raw) return [];
          const score = Number(raw.replace(/,/g, ""));
          return Number.isFinite(score) ? [{ columnId, score }] : [];
        });
        const rollNo = value(rollIndex); const studentNo = value(studentIndex); const name = value(nameIndex);
        if ((rollNo || studentNo || name) && scores.length) parsed.push({ room: value(roomIndex), rollNo, studentNo, name, scores });
      }
      if (!parsed.length) throw new Error("พบหัวตารางแล้ว แต่ไม่พบแถวที่มีคะแนนเป็นตัวเลข");
      setImportRows(parsed.slice(0, 1000));
      setMessage(parsed.length > 1000 ? `อ่านได้ ${parsed.length} แถว จำกัดนำเข้าครั้งละ 1,000 แถว` : `อ่านไฟล์สำเร็จ ${parsed.length} แถว · ${scoreColumns.length} ช่องคะแนน`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "อ่านไฟล์ไม่สำเร็จ"); }
  }

  async function importScores() {
    if (!classId || !importRows.length) return;
    setBusy(true);
    try {
      const response = await fetch("/api/gradebook/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ classId, rows: importRows }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "นำเข้าคะแนนไม่สำเร็จ");
      await load(classId);
      setMessage(`นำเข้า ${body.importedScores} คะแนนให้ ${body.matchedStudents} คน${body.unmatchedRows ? ` · จับคู่ไม่ได้/ไม่มีคะแนน ${body.unmatchedRows} แถว` : ""}${body.roomMismatches ? ` · ข้ามคนต่างห้อง ${body.roomMismatches} แถว` : ""}${body.invalidScores ? ` · ข้ามคะแนนไม่ใช่ตัวเลข ${body.invalidScores} ช่อง` : ""}`);
      setImportRows([]); setImportFile(""); setShowImport(false);
    } catch (error) { setMessage(error instanceof Error ? error.message : "นำเข้าคะแนนไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  return <main className="gradebook-page min-h-screen bg-[#f3f1e9] p-4 text-[#303832] sm:p-8"><div className="mx-auto max-w-7xl">
    <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft className="h-4 w-4" />กลับหน้าแรก</Link>
    <header className="mt-5 rounded-2xl border bg-white p-6 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-semibold">สมุดคะแนนออนไลน์</h1><p className="mt-2 text-sm text-slate-600">บันทึกคะแนนงาน/บทในช่วงกลางภาคหรือหลังกลางภาค พร้อมรวมคะแนนตามช่องใน SGS</p></div><div className="flex flex-wrap gap-2"><Link href="/dashboard/gradebook/sgs" className="rounded-lg bg-[#425a49] px-3 py-2 text-sm text-white">เตรียมคะแนนลง SGS</Link><button onClick={exportCsv} disabled={!students.length} className="inline-flex items-center rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><Download className="mr-2 h-4 w-4" />ส่งออกคะแนน</button><Link href="/dashboard/classes" className="rounded-lg border px-3 py-2 text-sm">จัดการห้องเรียน</Link></div></div>
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
        <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">ห้องเรียน
          <select className={inputClass} value={classId} onChange={(event) => { setClassId(event.target.value); setStudentSearch(""); setTeachingAssignmentId(""); setSubjectFilter("__auto__"); setSelectedColumns([]); }}>
            <option value="">เลือกห้องเรียน</option>{payload?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">รายวิชา
          <select className={inputClass} value={subjectFilter === "__auto__" ? "all" : subjectFilter} onChange={(event) => { setSubjectFilter(event.target.value); setSelectedColumns([]); }} disabled={!classId || payload?.classroom?.id !== classId}>
            <option value="all">ทุกวิชา</option>
            <option value="__unassigned__">ยังไม่ผูกรายวิชา</option>
            {teachingAssignments.map((item) => <option key={item.id} value={item.id}>{item.subject.code} · {item.subject.name}</option>)}
          </select>
        </label>
        <span className="self-end pb-2 text-xs text-slate-500 sm:col-span-2 lg:ml-auto">{students.length} คน · {columns.length} ช่องคะแนน</span>
      </div>
    </header>
    {message && <div role="status" className="mt-4 rounded-xl border bg-white p-3 text-sm"><p>{message}</p>{needsGoogleReauth && <button type="button" onClick={() => void signIn("google", { callbackUrl: window.location.href })} className="mt-3 rounded-lg bg-[#425a49] px-4 py-2 font-medium text-white">เชื่อมต่อ Google ใหม่</button>}</div>}
    {!payload ? <div className="mt-6 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />กำลังโหลดสมุดคะแนน</div> : !payload.classes.length ? <section className="mt-5 rounded-2xl border bg-white p-8 text-center"><p className="font-medium">ยังไม่มีห้องเรียน</p><Link href="/dashboard/classes" className="mt-3 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">ไปจัดการห้องเรียน</Link></section> : !classId ? null : <>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{periods.map((item) => { const items = columns.filter((column) => column.period === item.id); return <button key={item.id} onClick={() => setPeriod(item.id)} className={`rounded-2xl border bg-white p-4 text-left shadow-sm ${period === item.id ? "border-slate-900 ring-1 ring-slate-900" : ""}`}><span className="text-sm font-medium">{item.label}</span><div className="mt-2 text-xl font-semibold">รวมเต็ม {maxSum(items)} คะแนน</div><p className="mt-1 text-xs text-slate-500">{items.length} งาน/บท · รวมตรงตามคะแนนเต็ม เช่น 3 งาน งานละ 10 รวม 30</p></button>; })}</div>
      {unmatchedFormScores.length > 0 && <section className="mt-5 overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-sm">
        <div className="border-b border-amber-200 bg-amber-50 p-4"><h2 className="font-semibold text-amber-950">คะแนนจากฟอร์มที่ยังจับคู่กับนักเรียนไม่ได้ ({unmatchedFormScores.length})</h2><p className="mt-1 text-sm text-amber-900">ตรวจเลขที่และชื่อ แล้วเลือกนักเรียนให้ถูกต้องก่อนบันทึกคะแนน</p></div>
        <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-3">งาน / ฟอร์ม</th><th className="p-3">เลขที่ในฟอร์ม</th><th className="p-3">ชื่อในฟอร์ม</th><th className="p-3">ห้องในฟอร์ม</th><th className="p-3">คะแนน</th><th className="p-3">จับคู่เป็นนักเรียน</th><th className="p-3"></th></tr></thead><tbody>{unmatchedFormScores.map(({ column, pending }) => <tr key={pending.id} className="border-t">
          <td className="p-3"><div className="font-medium">{column.title}</div>{pending.submittedAt && <div className="text-xs text-slate-500">{new Date(pending.submittedAt).toLocaleString("th-TH")}</div>}</td>
          <td className="p-3">{pending.rollNo || "—"}</td><td className="p-3">{pending.studentName === "ไม่ระบุชื่อในฟอร์ม" ? "ไม่ได้กรอกชื่อ" : pending.studentName}</td>
          <td className="p-3">{pending.room || "—"}{pending.manualReviewRequired && <div className="text-xs font-medium text-amber-700">ห้องไม่ตรง กรุณาตรวจสอบ</div>}</td>
          <td className="p-3 font-semibold">{pending.score} / {column.maxScore}</td>
          <td className="p-3"><select className={inputClass} value={pendingAssignments[pending.id] || ""} onChange={(event) => setPendingAssignments((current) => ({ ...current, [pending.id]: event.target.value }))}><option value="">เลือกนักเรียน</option>{matchingStudents.map((student) => <option key={student.id} value={student.id}>{student.className} · {student.rollNo || student.studentNo} · {student.name} ({student.studentNo})</option>)}</select></td>
          <td className="p-3"><button onClick={() => void matchPendingScore(column, pending)} disabled={busy || !pendingAssignments[pending.id]} className="whitespace-nowrap rounded-lg bg-[#425a49] px-3 py-2 text-xs font-medium text-white disabled:opacity-50">จับคู่และบันทึก</button></td>
        </tr>)}</tbody></table></div>
      </section>}
      <section className="mt-5 overflow-hidden rounded-2xl border border-[#e2ddcf] bg-[#fffefa] shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e9e3d7] p-4 sm:p-5"><div><h2 className="font-semibold">{periods.find((item) => item.id === period)?.label}</h2><p className="mt-1 text-xs text-slate-500">คะแนนจาก Google Forms นำเข้าตามคะแนนจริงในฟอร์ม ครูแก้คะแนนได้โดยไม่จำกัดคะแนนเต็ม</p></div><div className="flex flex-wrap gap-2">{selectedColumns.length > 0 && <button onClick={() => void deleteSelectedColumns()} disabled={busy} className="rounded-xl border border-red-200 px-3 py-2 text-sm text-red-700">ลบที่เลือก ({selectedColumns.length})</button>}<button onClick={() => { setShowImport((value) => !value); setMessage(""); }} className="inline-flex items-center rounded-xl border border-[#d9dfd5] px-3 py-2 text-sm"><FileSpreadsheet className="mr-1.5 h-4 w-4" />นำเข้าคะแนน Excel</button><button onClick={() => { setSourceType("manual"); setSourceId(""); setTitle(""); setMaxScore("10"); setShowAdd((value) => !value); }} className="inline-flex items-center rounded-xl bg-[#425a49] px-3 py-2 text-sm text-white"><Plus className="mr-1.5 h-4 w-4" />เพิ่มงาน / บท</button></div></div>
        {showImport && <div className="border-b border-[#e9e3d7] bg-[#f7f6f0] p-4"><div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><div><p className="text-sm font-medium">นำคะแนนจาก Excel เข้า {payload?.classroom?.name}</p><p className="mt-1 text-xs text-slate-600">จับคู่นักเรียนด้วยเลขที่หรือรหัส แล้วใช้ชื่อช่วยยืนยัน · ถ้าไฟล์มีคอลัมน์ห้อง ระบบจะกันข้อมูลต่างห้อง · ช่องว่างไม่เปลี่ยนคะแนนเดิม · คะแนนเดิมของงานเดียวกันจะถูกแทนด้วยคะแนนในไฟล์</p><div className="mt-3 flex flex-wrap gap-2"><label className="inline-flex cursor-pointer items-center rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-[#d9dfd5]"><Upload className="mr-2 h-4 w-4" />{importFile || "เลือกไฟล์ Excel"}<input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(event) => void readScoreFile(event.target.files?.[0])} /></label><button onClick={downloadScoreTemplate} disabled={!students.length || !columns.length} className="inline-flex items-center rounded-lg border bg-white px-3 py-2 text-sm disabled:opacity-50"><Download className="mr-2 h-4 w-4" />ดาวน์โหลดแม่แบบคะแนน</button></div></div><button onClick={() => void importScores()} disabled={busy || !importRows.length} className="inline-flex items-center justify-center rounded-lg bg-[#425a49] px-4 py-2 text-sm text-white disabled:opacity-50"><FileSpreadsheet className="mr-2 h-4 w-4" />นำเข้า {importRows.reduce((sum, row) => sum + row.scores.length, 0)} คะแนน</button></div>{importRows.length > 0 && <div className="mt-3 overflow-x-auto rounded-xl border border-[#e2e6de] bg-white"><table className="min-w-full text-left text-xs"><thead className="bg-[#eef1eb] text-slate-600"><tr><th className="p-2">ห้อง</th><th className="p-2">เลขที่</th><th className="p-2">ชื่อ</th><th className="p-2">จำนวนคะแนน</th></tr></thead><tbody>{importRows.slice(0, 4).map((row, index) => <tr key={`${row.studentNo}-${row.rollNo}-${index}`} className="border-t"><td className="p-2">{row.room || "—"}</td><td className="p-2">{row.rollNo || "—"}</td><td className="p-2">{row.name || "—"}</td><td className="p-2">{row.scores.length}</td></tr>)}</tbody></table>{importRows.length > 4 && <p className="border-t p-2 text-slate-500">ตัวอย่าง 4 จาก {importRows.length} แถว</p>}</div>}</div>}
        {showAdd && <form onSubmit={addColumn} className="grid gap-3 border-b bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid gap-1 text-xs font-medium">รายวิชา / รหัสวิชา
            <select required={teachingAssignments.length > 0} className={inputClass} value={teachingAssignmentId} onChange={(event) => setTeachingAssignmentId(event.target.value)} disabled={!teachingAssignments.length}>
              <option value="">{teachingAssignments.length ? "เลือกรายวิชาที่สอน" : "ยังไม่ได้เพิ่มรายวิชาในห้องนี้"}</option>
              {teachingAssignments.map((item) => <option key={item.id} value={item.id}>{item.subject.code} · {item.subject.name}</option>)}
            </select>
            {!teachingAssignments.length && <span className="text-[11px] font-normal text-amber-700">เพิ่มรายวิชาที่สอนและเลือกห้องนี้ก่อน จึงจะเชื่อมคะแนนกับรายวิชาได้</span>}
          </label>
          <label className="grid gap-1 text-xs font-medium">หัวข้องาน / บท<input required maxLength={120} className={inputClass} placeholder="เช่น บทที่ 1 หรือ ใบงานที่ 1" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label className="grid gap-1 text-xs font-medium">ช่วงคะแนน<select className={inputClass} value={period} onChange={(event) => setPeriod(event.target.value as Period)}>{periods.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-medium">คะแนนเต็ม<input required type="number" min="0.01" step="0.01" className={inputClass} value={maxScore} onChange={(event) => setMaxScore(event.target.value)} /></label>
          <label className="grid gap-1 text-xs font-medium">นำคะแนนจาก<select className={inputClass} value={sourceType} onChange={(event) => { setSourceType(event.target.value); setSourceId(""); }}><option value="manual">กรอกเอง</option><option value="online">ส่งออนไลน์</option><option value="exam">ข้อสอบที่ตรวจแล้ว</option><option value="google_form">Google Forms</option></select></label>
          {(sourceType === "exam" || sourceType === "google_form") && <label className="grid gap-1 text-xs font-medium">เลือกรายการ<select required className={inputClass} value={sourceId} onChange={(event) => { setSourceId(event.target.value); if (!title) { const selected = sourceType === "exam" ? payload.exams.find((item) => item.id === event.target.value)?.title : payload.googleForms.find((item) => item.id === event.target.value)?.material.title; if (selected) setTitle(selected); } }}><option value="">เลือกรายการ</option>{sourceType === "exam" ? payload.exams.filter((item) => item.classId === classId && !item.gradeColumn).map((item) => <option key={item.id} value={item.id}>{item.title} ({item._count.questions} ข้อ)</option>) : payload.googleForms.filter((item) => !item.gradeColumn).map((item) => <option key={item.id} value={item.id}>{item.material.title}</option>)}</select></label>}
          <div className="flex items-end gap-2"><button disabled={busy || (sourceType !== "exam" && !teachingAssignmentId)} className="inline-flex items-center rounded-lg bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"><Save className="mr-1.5 h-4 w-4" />บันทึกช่อง</button><button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border bg-white px-3 py-2 text-sm">ยกเลิก</button></div>
        </form>}
        {periodColumns.length > 0 && <div className="border-b border-[#e9e3d7] bg-[#faf9f5] p-4 sm:px-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-[#35483a]">จัดการชื่องานและลำดับคอลัมน์</h3>
            <p className="mt-1 text-xs text-slate-500">เปลี่ยนชื่อหรือใช้ปุ่มลูกศรจัดลำดับงานได้ คะแนนเดิมจะไม่ถูกเปลี่ยนแปลง · ลำดับนี้บันทึกไว้ในเบราว์เซอร์เครื่องนี้</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {periodColumns.map((column, index) => <div key={column.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-[#e2ddcf] bg-white p-2">
              {editingColumnId === column.id ? <>
                <input autoFocus maxLength={120} value={editingColumnTitle} onChange={(event) => setEditingColumnTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void updateColumnTitle(column); if (event.key === "Escape") setEditingColumnId(null); }} className="min-w-0 flex-1 rounded-lg border border-[#c9d4c8] px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-[#78927d]/20" aria-label={`แก้ไขชื่องาน ${column.title}`} />
                <button type="button" onClick={() => void updateColumnTitle(column)} disabled={busy} title="บันทึกชื่อ" className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"><Check className="h-4 w-4" /></button>
                <button type="button" onClick={() => setEditingColumnId(null)} title="ยกเลิก" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
              </> : <>
                <span className="w-6 shrink-0 text-center text-xs tabular-nums text-slate-400">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#303832]" title={column.title}>{column.title}</span>
                <button type="button" onClick={() => { setEditingColumnId(column.id); setEditingColumnTitle(column.title); }} disabled={busy} title={`แก้ไขชื่อ ${column.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#425a49] disabled:opacity-40"><Pencil className="h-4 w-4" /></button>
                <div className="flex shrink-0">
                  <button type="button" onClick={() => moveColumn(column.id, -1)} disabled={busy || index === 0} title="เลื่อนงานขึ้น" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-25"><ChevronUp className="h-4 w-4" /></button>
                  <button type="button" onClick={() => moveColumn(column.id, 1)} disabled={busy || index === periodColumns.length - 1} title="เลื่อนงานลง" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-25"><ChevronDown className="h-4 w-4" /></button>
                </div>
              </>}
            </div>)}
          </div>
        </div>}
        {!students.length ? <div className="p-8 text-center text-sm text-slate-500">ห้องนี้ยังไม่มีรายชื่อนักเรียน <Link className="underline" href="/dashboard/classes">เพิ่มรายชื่อนักเรียน</Link></div> : <>
        <div className="flex flex-col gap-2 border-t border-[#e9e3d7] bg-[#faf9f5] p-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div><label htmlFor="gradebook-student-search" className="block text-sm font-semibold text-[#35483a]">ค้นหานักเรียน</label><p className="mt-0.5 text-xs text-slate-500">ค้นหาจากชื่อ เลขที่ หรือรหัสนักเรียน</p></div>
          <div className="relative w-full sm:max-w-sm">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="gradebook-student-search" type="search" autoComplete="off" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="พิมพ์ชื่อหรือเลขที่นักเรียน..." className="!w-full !rounded-xl !border !border-[#d9dfd5] !bg-white !py-2.5 !pl-9 !pr-10 !text-sm !text-[#303832] placeholder:!text-slate-400 focus:!border-[#78927d] focus:!ring-2 focus:!ring-[#78927d]/20" />
            {studentSearch && <button type="button" aria-label="ล้างคำค้นหา" onClick={() => setStudentSearch("")} className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>}
          </div>
          <span className="shrink-0 text-xs tabular-nums text-slate-500">{visibleStudents.length} / {students.length} คน</span>
        </div>
        {visibleStudents.length ? <>
        <div className="space-y-3 p-3 lg:hidden">
          {visibleStudents.map((student) => (
            <article key={student.id} className="rounded-2xl border border-[#e2ddcf] bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3 border-b border-[#eee9df] pb-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">เลขที่ {student.rollNo || student.studentNo}</p>
                  <h3 className="mt-1 break-words text-sm font-bold leading-6 text-[#303832]">{student.name}</h3>
                  <p className="text-xs text-slate-500">{student.studentNo}</p>
                </div>
                <div className="shrink-0 rounded-xl bg-[#f4f1e8] px-3 py-2 text-right">
                  <p className="text-[10px] font-semibold text-slate-500">รวมช่วงนี้</p>
                  <p className="text-sm font-bold tabular-nums text-[#304b38]">{sum(student, periodColumns).toFixed(2).replace(/\.00$/, "")} / {maxSum(periodColumns)}</p>
                  {bonusSum(student, periodColumns) > 0 && <p className="mt-1 text-[10px] font-bold tabular-nums text-amber-700">คะแนนพิเศษ +{bonusSum(student, periodColumns).toFixed(2).replace(/\.00$/, "")}</p>}
                </div>
              </div>
              {periodColumns.length ? (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {periodColumns.map((column) => (
                    <label key={column.id} className="block min-w-0 rounded-xl border border-[#eee9df] bg-[#fcfbf8] p-3">
                      <span className="block break-words text-xs font-semibold leading-5 text-[#526052]">{column.title}</span>
                      <span className="mb-2 block text-[10px] text-slate-500">คะแนนเต็ม {column.maxScore}</span>
                      {worksheetStatusAt(column, student.id) ? <span role="status" className="block rounded-lg border border-[#e5e9df] bg-white px-3 py-3 text-center text-xs font-semibold text-[#667361]">{worksheetStatusAt(column, student.id)}</span> : <input aria-label={`${student.name} ${column.title}`} type="number" min="0" step="0.01" className={`${inputClass} text-center tabular-nums`} value={scoreValue(column, student.id)} onChange={(event) => setDraft((current) => ({ ...current, [keyOf(column.id, student.id)]: event.target.value }))} onBlur={() => void saveScore(column, student)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />}
                    </label>
                  ))}
                </div>
              ) : <p className="mt-3 rounded-xl bg-[#f7f6f0] p-3 text-xs text-slate-500">ยังไม่มีช่องคะแนนในช่วงนี้</p>}
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#eee9df] pt-3 text-xs">
                <span className="text-slate-500">รวมทุกช่วง</span>
                <div className="text-right">
                  <strong className="tabular-nums text-[#304b38]">{sum(student, columns).toFixed(2).replace(/\.00$/, "")} / {maxSum(columns)}</strong>
                  {bonusSum(student, columns) > 0 && <p className="mt-1 font-bold tabular-nums text-amber-700">คะแนนพิเศษ +{bonusSum(student, columns).toFixed(2).replace(/\.00$/, "")}</p>}
                </div>
              </div>
            </article>
          ))}
        </div>
        <p className="hidden px-3 pt-3 text-[11px] text-slate-500 lg:block">ลากขอบด้านขวาของหัวคอลัมน์คะแนนเพื่อปรับความกว้าง ระบบจะจำขนาดแยกตามห้อง ช่วงคะแนน และรายวิชา</p>
        <div ref={stickyHeaderSentinelRef} aria-hidden="true" className="hidden h-px lg:block" />
        <div
          className="sticky top-0 z-40 hidden h-0 lg:block"
          aria-hidden={!showStickyTaskHeader}
        >
          <div
          ref={stickyHeaderScrollRef}
          className={"gradebook-sticky-header-scroll absolute left-0 right-0 top-0 max-w-full overflow-x-auto overscroll-x-contain border-y border-[#d8dfd5] bg-white shadow-md transition-[opacity,transform] duration-100 " + (showStickyTaskHeader ? "translate-y-0 opacity-100" : "-translate-y-full pointer-events-none opacity-0")}
          onScroll={(event) => {
            const table = gradeTableScrollRef.current;
            if (table && Math.abs(table.scrollLeft - event.currentTarget.scrollLeft) > 0.5) {
              table.scrollLeft = event.currentTarget.scrollLeft;
            }
          }}
          aria-label="หัวตารางชื่องาน"
        >
          <div className="flex min-w-max text-xs font-semibold text-[#35483a]">
            <div className="sticky left-0 z-10 flex w-14 min-w-14 items-center border-r bg-[#f5f7f3] px-3 py-3">เลขที่</div>
            <div className="sticky left-14 z-10 flex w-48 min-w-48 items-center border-r bg-[#f5f7f3] px-3 py-3">นักเรียน</div>
            {periodColumns.map((column) => <div key={column.id} style={{ width: columnWidths[column.id] ?? 160, minWidth: 112, maxWidth: 420 }} className="flex shrink-0 items-center border-r bg-white px-3 py-3" title={column.title}>{column.title}</div>)}
          </div>
          </div>
        </div>
        <div ref={gradeTableScrollRef} onScroll={(event) => {
          const sticky = stickyHeaderScrollRef.current;
          if (sticky && Math.abs(sticky.scrollLeft - event.currentTarget.scrollLeft) > 0.5) {
            sticky.scrollLeft = event.currentTarget.scrollLeft;
          }
        }} className="hidden max-w-full overflow-x-auto overscroll-x-contain lg:block"><table className="min-w-max border-separate border-spacing-0 text-left text-sm"><thead><tr className="bg-slate-50 text-xs text-slate-600"><th className="sticky left-0 z-20 w-14 min-w-14 max-w-14 bg-slate-50 p-3">เลขที่</th><th className="sticky left-14 z-20 w-48 min-w-48 max-w-48 bg-slate-50 p-3">นักเรียน</th>{periodColumns.map((column) => <th key={column.id} style={{ width: columnWidths[column.id] ?? 160, minWidth: 112, maxWidth: 420 }} className="relative border-l p-3"><div className="flex items-start justify-between gap-2"><label className="flex items-center gap-2"><input type="checkbox" className="!w-4 !min-w-4 !p-0 !m-0 shrink-0" checked={selectedColumns.includes(column.id)} onChange={(event) => setSelectedColumns((current) => event.target.checked ? [...new Set([...current, column.id])] : current.filter((id) => id !== column.id))} aria-label={`เลือกช่องคะแนน ${column.title}`} /><span>{column.title}</span></label><button title="ลบช่องคะแนน" onClick={() => void deleteColumn(column)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></div>
                  <select aria-label={"รายวิชาของ " + column.title} className="mt-2 w-full rounded-lg border border-[#ddd7c9] bg-white px-2 py-1.5 text-[11px] font-normal" value={column.teachingAssignment?.id || ""} onChange={(event) => void updateColumnSubject(column, event.target.value)} disabled={busy || !teachingAssignments.length}>
                    <option value="">ยังไม่ผูกกับรายวิชา</option>
                    {teachingAssignments.map((item) => <option key={item.id} value={item.id}>{item.subject.code} · {item.subject.name}</option>)}
                  </select>
                  <div className="mt-1 font-normal">เต็ม {column.maxScore}</div>{column.googleFormId && <><button onClick={() => void syncForm(column)} disabled={busy} className="mt-2 inline-flex items-center text-[11px] font-medium text-blue-700"><RefreshCw className="mr-1 h-3 w-3" />ซิงก์ฟอร์ม</button><Link href={`/dashboard/gradebook/review/${column.id}`} className="mt-1 block text-[11px] font-medium text-emerald-700 hover:underline">ตรวจคำตอบรายคน</Link></>}{column.examId && <div className="mt-2 text-[11px] font-normal text-emerald-700">เชื่อมข้อสอบแล้ว</div>}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`ปรับความกว้างช่องคะแนน ${column.title}`}
                    title="ลากเพื่อปรับความกว้าง"
                    className="absolute right-0 top-0 z-10 h-full w-2 cursor-col-resize touch-none bg-transparent transition-colors hover:bg-[#9b8050]/20 active:bg-[#9b8050]/40"
                    onPointerDown={(event) => {
                      event.preventDefault();
                      const header = event.currentTarget.parentElement;
                      const startWidth = columnWidths[column.id] ?? header?.getBoundingClientRect().width ?? 160;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setResizingColumn({ columnId: column.id, startX: event.clientX, startWidth });
                    }}
                    onPointerMove={(event) => {
                      if (resizingColumn?.columnId !== column.id) return;
                      const nextWidth = Math.min(420, Math.max(112, resizingColumn.startWidth + event.clientX - resizingColumn.startX));
                      setColumnWidths((current) => ({ ...current, [column.id]: nextWidth }));
                    }}
                    onPointerUp={() => setResizingColumn((current) => current?.columnId === column.id ? null : current)}
                    onPointerCancel={() => setResizingColumn((current) => current?.columnId === column.id ? null : current)}
                    onKeyDown={(event) => {
                      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                      event.preventDefault();
                      const currentWidth = columnWidths[column.id] ?? 160;
                      const delta = event.key === "ArrowRight" ? 12 : -12;
                      setColumnWidths((current) => ({ ...current, [column.id]: Math.min(420, Math.max(112, currentWidth + delta)) }));
                    }}
                    tabIndex={0}
                  />
                </th>)}<th className="min-w-28 border-l bg-amber-50 p-3">รวมช่วงนี้<br /><span className="font-normal">/{maxSum(periodColumns)}</span></th><th className="min-w-28 border-l bg-slate-100 p-3">รวมทั้งหมด<br /><span className="font-normal">/{maxSum(columns)}</span></th><th className="min-w-28 border-l bg-amber-50 p-3">คะแนนพิเศษ</th></tr></thead><tbody>{visibleStudents.map((student) => <tr key={student.id} className="border-t hover:bg-slate-50/70"><td className="sticky left-0 z-10 w-14 min-w-14 max-w-14 bg-white p-3">{student.rollNo || student.studentNo}</td><td className="sticky left-14 z-10 w-48 min-w-48 max-w-48 bg-white p-3"><div className="font-medium">{student.name}</div><div className="text-xs text-slate-500">{student.studentNo}</div></td>{periodColumns.map((column) => <td key={column.id} style={{ width: columnWidths[column.id] ?? 160, minWidth: 112, maxWidth: 420 }} className="border-l p-2">{worksheetStatusAt(column, student.id) ? <span role="status" className="block min-w-24 rounded-lg bg-[#f7f8f5] px-2 py-3 text-center text-xs font-semibold text-[#667361]">{worksheetStatusAt(column, student.id)}</span> : <input aria-label={`${student.name} ${column.title}`} type="number" min="0" step="0.01" className={`${inputClass} w-24 text-center`} value={scoreValue(column, student.id)} onChange={(event) => setDraft((current) => ({ ...current, [keyOf(column.id, student.id)]: event.target.value }))} onBlur={() => void saveScore(column, student)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />}</td>)}<td className="border-l bg-amber-50/50 p-3 font-semibold">{sum(student, periodColumns).toFixed(2).replace(/\.00$/, "")} / {maxSum(periodColumns)}</td><td className="border-l bg-slate-50 p-3 font-semibold">{sum(student, columns).toFixed(2).replace(/\.00$/, "")} / {maxSum(columns)}</td><td className="border-l bg-amber-50/50 p-3 font-bold tabular-nums text-amber-800">{bonusSum(student, columns).toFixed(2).replace(/\.00$/, "")}</td></tr>)}</tbody></table></div>
        </> : <div className="px-4 py-10 text-center text-sm text-slate-500">{studentSearch ? `ไม่พบนักเรียนที่ตรงกับ “${studentSearch}”` : "ยังไม่มีรายชื่อนักเรียนในห้องนี้"}</div>}
        </>}
        <div className="border-t bg-slate-50 px-4 py-3 text-xs text-slate-500">คะแนนที่กรอกเกินคะแนนเต็มจะถูกแยกเป็นคะแนนพิเศษ ไม่รวมในคะแนนเก็บปกติ · คลิกคะแนนเพื่อแก้ไข ระบบบันทึกเมื่อออกจากช่อง</div>
      </section>
      <p className="mt-3 text-xs text-slate-500">เลือกช่วงให้ตรงกับ SGS แล้วเพิ่มช่องงาน/บทพร้อมคะแนนเต็มแต่ละช่อง ยอดรวมแสดงตรง ๆ เช่น 3 งาน งานละ 10 คะแนน รวม 30 · คะแนนข้อสอบเข้าหลังครูยืนยัน · Google Forms จับคู่ด้วยเลขที่ ห้อง และชื่อ</p>
    </>}
  </div></main>;
}
