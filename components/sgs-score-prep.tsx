"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, Loader2 } from "lucide-react";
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

export function SgsScorePrep() {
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
  function courseRows() {
    return students.map((student) => ([0, 1, 2] as Slot[]).map((slot) => scoreText(scoreForSlot(student, slot))));
  }
  function copyCourseScores() {
    if ([0, 1, 2].some((slot) => groups[slot as Slot].length === 0)) {
      setMessage("เลือกงานให้ครบทั้ง 3 ช่องก่อนคัดลอก เพื่อป้องกันคะแนนเลื่อนไปลงผิดช่อง");
      return;
    }
    if (!window.confirm("ยืนยันว่าหน้า SGS เลือกห้อง วิชา ภาคเรียน และเริ่มที่ช่องคะแนนแถวแรกแล้วใช่ไหม? คะแนนที่วางอาจแทนข้อมูลในช่องเดิม")) return;
    void copy(courseRows(), "คะแนน 3 ช่อง");
  }
  async function copySgsTransferPayload() {
    if (subjectId === "all") {
      setMessage("เลือกเพียงหนึ่งรายวิชาก่อนส่งคะแนนเข้า SGS เพื่อป้องกันการนำคะแนนต่างวิชามารวมกัน");
      return;
    }
    if ([0, 1, 2].some((slot) => groups[slot as Slot].length === 0)) {
      setMessage("เลือกงานให้ครบทั้ง 3 ช่องก่อนส่งข้อมูลไปยังส่วนขยาย SGS");
      return;
    }
    const selectedAssignment = assignments.find((item) => item.id === subjectId);
    if (!selectedAssignment) {
      setMessage("ไม่พบข้อมูลรายวิชาที่เลือก กรุณาเลือกวิชาใหม่");
      return;
    }
    const payload = {
      schema: "ngankhongkhru.sgs-transfer.v1",
      subjectId,
      subjectLabel: selectedAssignment.subject.code + " · " + selectedAssignment.subject.name,
      generatedAt: new Date().toISOString(),
      className: data?.classroom?.name || "",
      period,
      periodLabel: periods.find((item) => item.value === period)?.label || period,
      students: students.map((student) => ({
        studentId: student.id,
        rollNo: student.rollNo,
        studentNo: student.studentNo,
        name: student.name,
        scores: {
          slot1: scoreForSlot(student, 0) === null ? null : Number(scoreForSlot(student, 0)!.toFixed(2)),
          slot2: scoreForSlot(student, 1) === null ? null : Number(scoreForSlot(student, 1)!.toFixed(2)),
          slot3: scoreForSlot(student, 2) === null ? null : Number(scoreForSlot(student, 2)!.toFixed(2)),
        },
      })),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload));
      setMessage("คัดลอกชุดข้อมูลสำหรับ SGS แล้ว เปิดส่วนขยาย Chrome แล้ววางข้อมูลในช่อง JSON");
    } catch {
      setMessage("คัดลอกข้อมูลไม่สำเร็จ กรุณาอนุญาตการใช้คลิปบอร์ดในเบราว์เซอร์");
    }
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
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">เลือกงานเก็บคะแนนแยกลง 3 ช่อง ระบบคิดสัดส่วนของแต่ละกลุ่มให้เต็ม 10 คะแนน แล้วคัดลอกคะแนนเรียงตามเลขที่เพื่อวางใน SGS</p>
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
        <section className="mt-5 grid gap-4 lg:grid-cols-3">
          {([0, 1, 2] as Slot[]).map((slot) => {
            const selected = columns.filter((column) => groups[slot].includes(column.id));
            return <article key={slot} className="rounded-2xl border border-[#e2ddcf] bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div><h2 className="font-semibold">ช่อง SGS {slot + 1}</h2><p className="text-xs text-slate-500">เต็ม 10 คะแนน</p></div>
                <span className="rounded-full bg-[#edf2e9] px-3 py-1 text-xs font-bold">{selected.length} งาน</span>
              </div>
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-[#f8f7f2] p-3">
                {!columns.length ? <p className="text-xs text-slate-500">ไม่มีช่องคะแนนในช่วงนี้</p> : columns.map((column) => {
                  const assignedElsewhere = ([0, 1, 2] as Slot[]).some((other) => other !== slot && groups[other].includes(column.id));
                  return <label key={column.id} className="flex cursor-pointer items-start gap-2 text-sm">
                    <input type="checkbox" checked={groups[slot].includes(column.id)} disabled={assignedElsewhere} onChange={() => toggleColumn(slot, column.id)} className="mt-1" />
                    <span className={assignedElsewhere ? "text-slate-400" : ""}>{column.title}<small className="block text-xs text-slate-500">เต็ม {column.maxScore} · {column.teachingAssignment?.subject.code || "ไม่ระบุวิชา"}</small></span>
                  </label>;
                })}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">คะแนนช่องนี้ = คะแนนงานที่เลือก ÷ คะแนนเต็มรวม × 10</p>
            </article>;
          })}
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-[#e2ddcf] bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:p-5">
            <div><h2 className="font-semibold">ตรวจคะแนนก่อนคัดลอก</h2><p className="mt-1 text-xs text-slate-500">{data?.classroom?.name} · {students.length} คน · เรียงตามเลขที่</p></div>
            <button onClick={copyCourseScores} disabled={[0, 1, 2].some((slot) => groups[slot as Slot].length === 0)} className="inline-flex items-center gap-2 rounded-xl bg-[#425a49] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Copy className="h-4 w-4" />คัดลอกคะแนน 3 ช่อง</button>
            <button onClick={copySgsTransferPayload} disabled={subjectId === "all" || [0, 1, 2].some((slot) => groups[slot as Slot].length === 0)} className="inline-flex items-center gap-2 rounded-xl border border-[#425a49] px-4 py-2.5 text-sm font-semibold text-[#425a49] disabled:opacity-40"><Copy className="h-4 w-4" />ส่งข้อมูลให้ส่วนขยาย SGS</button>
          </div>
          <div className="max-w-full overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#f4f2eb] text-xs text-slate-600"><tr><th className="p-3">เลขที่</th><th className="min-w-48 p-3">นักเรียน</th>{([0, 1, 2] as Slot[]).map((slot) => <th key={slot} className="min-w-28 p-3">ช่อง {slot + 1}<br/>เต็ม 10</th>)}</tr></thead>
              <tbody>{students.map((student) => <tr key={student.id} className="border-t">
                <td className="p-3">{student.rollNo || student.studentNo}</td><td className="p-3">{student.name}</td>
                {([0, 1, 2] as Slot[]).map((slot) => <td key={slot} className="p-3 font-semibold tabular-nums">{scoreText(scoreForSlot(student, slot)) || "—"} / 10</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <p className="border-t bg-[#faf9f5] p-4 text-xs leading-5 text-slate-600">คัดลอกเฉพาะตัวเลข 3 ช่อง ไม่มีหัวตารางหรือชื่อ เพื่อไม่ให้ข้อมูลเลื่อนไปผิดช่อง ให้ตรวจห้อง/วิชา/ภาคเรียนใน SGS และคลิกช่องคะแนนแถวแรกก่อนวาง ระบบไม่ส่งหรือบันทึกคะแนนเข้า SGS เอง</p>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e2ddcf] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold">คะแนนพฤติกรรมและกิจกรรม (ถ้าต้องการ)</h2><p className="mt-1 text-xs text-slate-500">กรอกคะแนนเรียงตามนักเรียน แล้วคัดลอกแยกไปวางในหน้าที่ตรงกันของ SGS</p></div>
            <div className="flex flex-wrap gap-3 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={includeBehavior} onChange={(event) => setIncludeBehavior(event.target.checked)} />พฤติกรรม</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={includeActivity} onChange={(event) => setIncludeActivity(event.target.checked)} />กิจกรรม</label>
            </div>
          </div>
          {(includeBehavior || includeActivity) && <div className="mt-4 max-w-full overflow-x-auto"><table className="min-w-full text-left text-sm">
            <thead className="bg-[#f4f2eb] text-xs"><tr><th className="p-3">เลขที่</th><th className="p-3">นักเรียน</th>{includeBehavior && <th className="min-w-32 p-3">พฤติกรรม</th>}{includeActivity && <th className="min-w-32 p-3">กิจกรรม</th>}</tr></thead>
            <tbody>{students.map((student) => <tr key={student.id} className="border-t"><td className="p-3">{student.rollNo || student.studentNo}</td><td className="p-3">{student.name}</td>
              {includeBehavior && <td className="p-2"><input aria-label={"คะแนนพฤติกรรม " + student.name} type="number" min="0" step="0.01" className="w-28 rounded-lg border px-3 py-2" value={extraScores[student.id]?.behavior || ""} onChange={(event) => setExtraScores((current) => ({ ...current, [student.id]: { behavior: event.target.value, activity: current[student.id]?.activity || "" } }))} /></td>}
              {includeActivity && <td className="p-2"><input aria-label={"คะแนนกิจกรรม " + student.name} type="number" min="0" step="0.01" className="w-28 rounded-lg border px-3 py-2" value={extraScores[student.id]?.activity || ""} onChange={(event) => setExtraScores((current) => ({ ...current, [student.id]: { behavior: current[student.id]?.behavior || "", activity: event.target.value } }))} /></td>}
            </tr>)}</tbody>
          </table><div className="flex flex-wrap gap-2 border-t p-3">
            {includeBehavior && <button onClick={() => copyExtra("behavior")} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><Copy className="h-4 w-4" />คัดลอกพฤติกรรม</button>}
            {includeActivity && <button onClick={() => copyExtra("activity")} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><Copy className="h-4 w-4" />คัดลอกกิจกรรม</button>}
          </div></div>}
        </section>
      </>}
    </div>
  </main>;
}
