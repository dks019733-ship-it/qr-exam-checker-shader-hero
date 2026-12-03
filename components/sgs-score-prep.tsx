"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Loader2 } from "lucide-react";
import { compareByRollNo } from "@/lib/student-sort";

type Period = "MIDTERM" | "AFTER_MIDTERM";
type Student = { id: string; rollNo: string; studentNo: string; name: string };
type GradeColumn = {
  id: string; title: string; period: Period; maxScore: number; examId: string | null;
  googleFormId: string | null; scores: { studentId: string; score: number | null }[];
  teachingAssignment: { id: string; subject: { code: string; name: string } } | null;
};
type Data = { classes: { id: string; name: string }[]; classroom?: { id: string; name: string }; students?: Student[]; columns?: GradeColumn[]; teachingAssignments?: { id: string; subject: { code: string; name: string } }[] };
type Slot = 0 | 1 | 2;
const periods: { value: Period; label: string }[] = [{ value: "MIDTERM", label: "กลางภาค" }, { value: "AFTER_MIDTERM", label: "หลังกลางภาค" }];
const scoreText = (value: number | null) => value === null ? "" : Number(value.toFixed(2)).toString();

export function SgsScorePrep({ canAccessTestLab = false }: { canAccessTestLab?: boolean }) {
  const [classes, setClasses] = useState<Data["classes"]>([]);
  const [classId, setClassId] = useState("");
  const [period, setPeriod] = useState<Period>("AFTER_MIDTERM");
  const [subjectId, setSubjectId] = useState("all");
  const [data, setData] = useState<Data | null>(null);
  const [groups, setGroups] = useState<Record<Slot, string[]>>({ 0: [], 1: [], 2: [] });
  const [includeBehavior, setIncludeBehavior] = useState(false);
  const [includeActivity, setIncludeActivity] = useState(false);
  const [extraScores, setExtraScores] = useState<Record<string, { behavior: string; activity: string }>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/gradebook").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "โหลดห้องเรียนไม่สำเร็จ");
      setClasses(body.classes || []);
      setClassId(body.classes?.[0]?.id || "");
    }).catch((error) => setMessage(error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ")).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!classId) { setData(null); return; }
    setLoading(true);
    fetch("/api/gradebook?classId=" + encodeURIComponent(classId), { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "โหลดคะแนนไม่สำเร็จ");
        setData(body);
        setGroups({ 0: [], 1: [], 2: [] });
        setExtraScores({});
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : "โหลดคะแนนไม่สำเร็จ"))
      .finally(() => setLoading(false));
  }, [classId]);

  const students = useMemo(() => [...(data?.students || [])].sort(compareByRollNo), [data?.students]);
  const assignments = data?.teachingAssignments || [];
  const columns = useMemo(() => (data?.columns || []).filter((column) =>
    column.period === period && !column.examId && (subjectId === "all" || column.teachingAssignment?.id === subjectId),
  ), [data?.columns, period, subjectId]);

  function scoreFor(column: GradeColumn, studentId: string) {
    return column.scores.find((score) => score.studentId === studentId)?.score ?? null;
  }
  function scoreForSlot(student: Student, slot: Slot) {
    const selected = columns.filter((column) => groups[slot].includes(column.id));
    if (!selected.length) return null;
    const max = selected.reduce((total, column) => total + column.maxScore, 0);
    if (!max) return null;
    const earned = selected.reduce((total, column) => total + Math.max(0, scoreFor(column, student.id) ?? 0), 0);
    return Math.min(10, Math.max(0, earned / max * 10));
  }
  function toggleColumn(slot: Slot, columnId: string) {
    setGroups((current) => {
      const alreadySelected = current[slot].includes(columnId);
      if (alreadySelected) return { ...current, [slot]: current[slot].filter((id) => id !== columnId) };
      const next = { ...current, [slot]: [...current[slot], columnId] };
      for (const other of [0, 1, 2] as Slot[]) if (other !== slot) next[other] = next[other].filter((id) => id !== columnId);
      return next;
    });
  }
  async function copy(values: string[][], label: string) {
    try {
      await navigator.clipboard.writeText(values.map((row) => row.join("\t")).join("\n"));
      setMessage(label + " คัดลอกแล้ว ไปคลิกช่องแรกใน SGS แล้วกด Ctrl+V");
    } catch {
      setMessage("คัดลอกไม่สำเร็จ กรุณาอนุญาตการใช้คลิปบอร์ดในเบราว์เซอร์");
    }
  }
  async function copySgsSlot(slot: Slot) {
    if (groups[slot].length === 0) {
      setMessage("เลือกงานคะแนนในช่อง " + (slot + 1) + " ก่อนคัดลอก");
      return;
    }
    const missing = students.filter((student) => scoreForSlot(student, slot) === null);
    if (missing.length) {
      setMessage("ยังไม่มีคะแนนช่อง " + (slot + 1) + " ของนักเรียน " + missing.length + " คน กรุณาตรวจคะแนนก่อน");
      return;
    }
    const rows = [
      ["ชื่อนักเรียน", "คะแนน"],
      ...students.map((student) => [student.name, scoreText(scoreForSlot(student, slot))])
    ];
    await copy(rows, "คะแนนช่อง " + (slot + 1) + " พร้อมชื่อ");
  }
  function copyExtra(key: "behavior" | "activity") {
    void copy(students.map((student) => [extraScores[student.id]?.[key] || ""]), key === "behavior" ? "คะแนนพฤติกรรม" : "คะแนนกิจกรรม");
  }

  return <main className="min-h-screen bg-[#f3f1e9] p-4 text-[#303832] sm:p-8">
    <div className="mx-auto max-w-6xl">
      <Link href="/dashboard/gradebook" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft className="h-4 w-4" />กลับสมุดคะแนน</Link>
      <header className="mt-5 rounded-2xl border border-[#e2ddcf] bg-white p-5 shadow-sm sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#718171]">SGS · เตรียมคะแนน</p>
        <h1 className="mt-2 text-2xl font-semibold">จัดคะแนนเพื่อวางลง SGS</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">เลือกงานเก็บคะแนนแยกลง 3 ช่อง ระบบคิดสัดส่วนให้เต็ม 10 คะแนน จากนั้นคัดลอกคะแนนพร้อมชื่อของช่องที่ต้องการ แล้วไปคลิกช่องคะแนนแถวแรกใน SGS และกด Ctrl+V</p>\n        {canAccessTestLab && <Link href="/dashboard/gradebook/sgs/mock" className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-[#cbd9ca] bg-[#f5f8f3] px-3 py-2 text-sm font-semibold text-[#35533d] transition hover:bg-[#edf4eb]">เปิด SGS Test Lab (ข้อมูลจำลอง)</Link>}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-xs font-semibold text-slate-600">ห้องเรียน
            <select className="rounded-xl border bg-white px-3 py-3 text-sm" value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-slate-600">ช่วงคะแนน
            <select className="rounded-xl border bg-white px-3 py-3 text-sm" value={period} onChange={(event) => { setPeriod(event.target.value as Period); setGroups({ 0: [], 1: [], 2: [] }); }}>
              {periods.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-slate-600">รายวิชา
            <select className="rounded-xl border bg-white px-3 py-3 text-sm" value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setGroups({ 0: [], 1: [], 2: [] }); }}>
              <option value="all">ทุกวิชา</option>
              {assignments.map((item) => <option key={item.id} value={item.id}>{item.subject.code} · {item.subject.name}</option>)}
            </select>
          </label>
        </div>
      </header>

      {message && <p role="status" className="mt-4 rounded-xl border bg-white p-3 text-sm">{message}</p>}
      {loading ? <div className="mt-6 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />กำลังโหลดคะแนน</div> : !students.length ? <div className="mt-5 rounded-2xl border bg-white p-6 text-sm">ห้องนี้ยังไม่มีรายชื่อนักเรียน</div> : <>
        <section aria-label="แบ่งงานเก็บคะแนนลงช่อง SGS" className="mt-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {([0, 1, 2] as Slot[]).map((slot) => {
            const selected = columns.filter((column) => groups[slot].includes(column.id));
            return <article key={slot} className="flex min-w-0 flex-col rounded-2xl border border-[#e2ddcf] bg-white p-4 shadow-[0_8px_24px_-20px_rgba(48,56,50,.35)] sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div><h2 className="text-base font-semibold text-[#263b2b] sm:text-lg">ช่อง SGS {slot + 1}</h2><p className="mt-0.5 text-xs text-slate-500">เต็ม 10 คะแนน</p></div>
                <span className="shrink-0 rounded-full bg-[#edf2e9] px-3 py-1.5 text-xs font-semibold text-[#425a49]">{selected.length} งาน</span>
              </div>
              <div className="mt-4 max-h-72 min-h-28 space-y-1.5 overflow-y-auto overscroll-contain rounded-2xl border border-[#ebe8de] bg-[#f8f7f2] p-2 sm:p-3">
                {!columns.length ? <p className="text-xs text-slate-500">ไม่มีช่องคะแนนในช่วงนี้</p> : columns.map((column) => {
                  const assignedElsewhere = ([0, 1, 2] as Slot[]).some((other) => other !== slot && groups[other].includes(column.id));
                  return <label key={column.id} className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-2.5 text-sm transition sm:p-3 ${groups[slot].includes(column.id) ? "border-[#b8c9b5] bg-white shadow-sm" : "border-transparent hover:border-[#dce4d9] hover:bg-white"} ${assignedElsewhere ? "cursor-not-allowed opacity-50" : ""}`}>
                    <input type="checkbox" checked={groups[slot].includes(column.id)} disabled={assignedElsewhere} onChange={() => toggleColumn(slot, column.id)} className="mt-0.5 !h-4 !w-4 !min-w-4 shrink-0 accent-[#425a49]" />
                    <span className="min-w-0 flex-1 break-words leading-5 text-[#354239]">{column.title}<small className="mt-0.5 block text-xs leading-4 text-slate-500">เต็ม {column.maxScore} · {column.teachingAssignment?.subject.code || "ไม่ระบุวิชา"}</small></span>
                  </label>;
                })}
              </div>
              <p className="mt-3 rounded-xl bg-[#f7f6f1] px-3 py-2 text-xs leading-5 text-slate-600">คะแนนช่องนี้ = คะแนนที่ได้ ÷ คะแนนเต็มรวม × 10</p>
            </article>;
          })}
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-[#e2ddcf] bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div><h2 className="font-semibold">ตรวจคะแนนก่อนคัดลอก</h2><p className="mt-1 text-xs text-slate-500">{data?.classroom?.name} · {students.length} คน · เรียงตามเลขที่</p></div>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">{([0, 1, 2] as Slot[]).map((slot) => <button key={slot} onClick={() => void copySgsSlot(slot)} disabled={groups[slot].length === 0} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#425a49] px-3 py-2.5 text-sm font-semibold text-[#425a49] transition hover:bg-[#f2f6f0] disabled:cursor-not-allowed disabled:opacity-40"><Copy className="h-4 w-4" />คัดลอกช่อง {slot + 1} พร้อมชื่อ</button>)}</div>
          </div>
          <div className="hidden max-w-full overflow-x-auto sm:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#f4f2eb] text-xs text-slate-600"><tr><th className="p-3">เลขที่</th><th className="min-w-48 p-3">นักเรียน</th>{([0, 1, 2] as Slot[]).map((slot) => <th key={slot} className="min-w-28 p-3">ช่อง {slot + 1}<br/>เต็ม 10</th>)}</tr></thead>
              <tbody>{students.map((student) => <tr key={student.id} className="border-t">
                <td className="p-3">{student.rollNo || student.studentNo}</td><td className="p-3">{student.name}</td>
                {([0, 1, 2] as Slot[]).map((slot) => <td key={slot} className="p-3 font-semibold tabular-nums">{scoreText(scoreForSlot(student, slot)) || "—"} / 10</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-2 p-3 sm:hidden">{students.map((student) => <article key={student.id} className="rounded-xl border border-[#e9e5db] bg-white p-3">
            <div className="mb-2 flex items-start justify-between gap-3"><span className="text-xs text-slate-500">เลขที่ {student.rollNo || student.studentNo}</span><span className="min-w-0 break-words text-right text-sm font-medium text-[#303832]">{student.name}</span></div>
            <div className="grid grid-cols-3 gap-2">{([0, 1, 2] as Slot[]).map((slot) => <div key={slot} className="rounded-lg bg-[#f7f6f1] px-2 py-2 text-center"><span className="block text-[10px] text-slate-500">ช่อง {slot + 1}</span><strong className="text-sm tabular-nums">{scoreText(scoreForSlot(student, slot)) || "—"} / 10</strong></div>)}</div>
          </article>)}</div>
          <p className="border-t bg-[#faf9f5] p-4 text-xs leading-5 text-slate-600">เลือกคัดลอกทีละช่อง โดยข้อมูลจะมีชื่อและคะแนน ระบบส่วนขยายจะจับคู่ชื่อกับแถวใน SGS ให้อัตโนมัติ ครูเพียงคลิกช่องคะแนนแถวแรกของคอลัมน์ปลายทางแล้วกด Ctrl+V ตรวจสอบข้อมูลก่อนยืนยันทุกครั้ง</p>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e2ddcf] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="font-semibold">คะแนนพฤติกรรมและกิจกรรม (ถ้าต้องการ)</h2><p className="mt-1 text-xs text-slate-500">กรอกคะแนนเรียงตามนักเรียน แล้วคัดลอกแยกไปวางในหน้าที่ตรงกันของ SGS</p></div>
            <div className="flex flex-wrap gap-2 text-sm">
              <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e9e5db] px-3"><input className="!h-4 !w-4 !min-w-4 accent-[#425a49]" type="checkbox" checked={includeBehavior} onChange={(event) => setIncludeBehavior(event.target.checked)} />พฤติกรรม</label>
              <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e9e5db] px-3"><input className="!h-4 !w-4 !min-w-4 accent-[#425a49]" type="checkbox" checked={includeActivity} onChange={(event) => setIncludeActivity(event.target.checked)} />กิจกรรม</label>
            </div>
          </div>
          {(includeBehavior || includeActivity) && <div className="mt-4"><div className="hidden max-w-full overflow-x-auto sm:block"><table className="min-w-full text-left text-sm">
            <thead className="bg-[#f4f2eb] text-xs"><tr><th className="p-3">เลขที่</th><th className="p-3">นักเรียน</th>{includeBehavior && <th className="min-w-32 p-3">พฤติกรรม</th>}{includeActivity && <th className="min-w-32 p-3">กิจกรรม</th>}</tr></thead>
            <tbody>{students.map((student) => <tr key={student.id} className="border-t"><td className="p-3">{student.rollNo || student.studentNo}</td><td className="p-3">{student.name}</td>
              {includeBehavior && <td className="p-2"><input aria-label={"คะแนนพฤติกรรม " + student.name} type="number" min="0" step="0.01" className="w-28 rounded-lg border px-3 py-2" value={extraScores[student.id]?.behavior || ""} onChange={(event) => setExtraScores((current) => ({ ...current, [student.id]: { behavior: event.target.value, activity: current[student.id]?.activity || "" } }))} /></td>}
              {includeActivity && <td className="p-2"><input aria-label={"คะแนนกิจกรรม " + student.name} type="number" min="0" step="0.01" className="w-28 rounded-lg border px-3 py-2" value={extraScores[student.id]?.activity || ""} onChange={(event) => setExtraScores((current) => ({ ...current, [student.id]: { behavior: current[student.id]?.behavior || "", activity: event.target.value } }))} /></td>}
            </tr>)}</tbody>
          </table></div>
          <div className="mt-4 space-y-2 sm:hidden">{students.map((student) => <article key={student.id} className={`grid ${includeBehavior && includeActivity ? "grid-cols-[minmax(0,1fr)_minmax(92px,auto)_minmax(92px,auto)]" : "grid-cols-[minmax(0,1fr)_minmax(100px,auto)]"} items-center gap-2 rounded-xl border p-2.5`}>
            <div className="min-w-0"><span className="block text-[10px] text-slate-500">เลขที่ {student.rollNo || student.studentNo}</span><span className="block break-words text-xs font-medium">{student.name}</span></div>
            {includeBehavior && <input aria-label={"คะแนนพฤติกรรม " + student.name} type="number" min="0" step="0.01" placeholder="พฤติกรรม" className="!min-w-0 rounded-lg border px-2 py-2 text-xs" value={extraScores[student.id]?.behavior || ""} onChange={(event) => setExtraScores((current) => ({ ...current, [student.id]: { behavior: event.target.value, activity: current[student.id]?.activity || "" } }))} />}
            {includeActivity && <input aria-label={"คะแนนกิจกรรม " + student.name} type="number" min="0" step="0.01" placeholder="กิจกรรม" className="!min-w-0 rounded-lg border px-2 py-2 text-xs" value={extraScores[student.id]?.activity || ""} onChange={(event) => setExtraScores((current) => ({ ...current, [student.id]: { behavior: current[student.id]?.behavior || "", activity: event.target.value } }))} />}
          </article>)}</div>
          <div className="flex flex-wrap gap-2 border-t p-3">
            {includeBehavior && <button onClick={() => copyExtra("behavior")} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><Copy className="h-4 w-4" />คัดลอกพฤติกรรม</button>}
            {includeActivity && <button onClick={() => copyExtra("activity")} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><Copy className="h-4 w-4" />คัดลอกกิจกรรม</button>}
          </div></div>}
        </section>
      </>}
    </div>
  </main>;
}
