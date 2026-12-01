"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardCopy, RotateCcw, ShieldCheck } from "lucide-react";

type Scenario = "normal" | "duplicate" | "missing" | "extra" | "blank" | "disabled" | "merged";

const sourceStudents = [
  { id: "mock-01", name: "นักเรียนทดสอบ ก", score: "7.5", oldScore: "5" },
  { id: "mock-02", name: "นักเรียนทดสอบ ข", score: "8.25", oldScore: "6" },
  { id: "mock-03", name: "นักเรียนทดสอบ ค", score: "6", oldScore: "" },
  { id: "mock-04", name: "นักเรียนทดสอบ ง", score: "9", oldScore: "7" },
  { id: "mock-05", name: "นักเรียนทดสอบ จ", score: "5.5", oldScore: "4" },
  { id: "mock-06", name: "นักเรียนทดสอบ ฉ", score: "10", oldScore: "8" },
  { id: "mock-07", name: "นักเรียนทดสอบ ช", score: "7", oldScore: "" },
  { id: "mock-08", name: "นักเรียนทดสอบ ซ", score: "8.5", oldScore: "6.5" },
];

const targetOrder = [2, 0, 5, 1, 7, 4, 3, 6];
const scenarioOptions: { value: Scenario; label: string }[] = [
  { value: "normal", label: "ปกติ — รายชื่อครบและเรียงต่างจากต้นทาง" },
  { value: "duplicate", label: "ชื่อซ้ำในตารางปลายทาง" },
  { value: "missing", label: "รายชื่อขาด 1 คน" },
  { value: "extra", label: "มีชื่อที่ไม่อยู่ในข้อมูลต้นทาง" },
  { value: "blank", label: "มีแถวชื่อว่าง" },
  { value: "disabled", label: "ช่องคะแนนแถวแรกปิดใช้งาน" },
  { value: "merged", label: "ตารางมีเซลล์รวม (colspan)" },
];

export function SgsMockLab() {
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [tableVersion, setTableVersion] = useState(0);
  const [message, setMessage] = useState("");

  const targetStudents = useMemo(() => {
    let rows = targetOrder.map((index) => ({ ...sourceStudents[index] }));
    if (scenario === "duplicate" && rows.length > 1) rows[1] = { ...rows[1], name: rows[0].name };
    if (scenario === "missing") rows = rows.slice(0, -1);
    if (scenario === "extra" && rows.length) rows[rows.length - 1] = { ...rows[rows.length - 1], name: "นักเรียนที่ไม่อยู่ในข้อมูล" };
    if (scenario === "blank" && rows.length > 1) rows[1] = { ...rows[1], name: "" };
    return rows;
  }, [scenario]);

  async function copySampleScores() {
    const rows = [
      ["ชื่อนักเรียน", "คะแนน"],
      ...sourceStudents.map((student) => [student.name, student.score]),
    ];
    try {
      await navigator.clipboard.writeText(rows.map((row) => row.join("\\t")).join("\\n"));
      setMessage("คัดลอกข้อมูลทดสอบแล้ว คลิกช่องคะแนนแถวแรกในตารางด้านล่าง แล้วกด Ctrl+V");
    } catch {
      setMessage("คัดลอกไม่สำเร็จ กรุณาอนุญาต Clipboard ใน Chrome แล้วลองอีกครั้ง");
    }
  }

  function resetTable() {
    setTableVersion((value) => value + 1);
    setMessage("คืนค่าตารางจำลองแล้ว");
  }

  return (
    <main className="min-h-screen bg-[#f3f7f3] px-4 py-6 text-[#26382b] sm:px-8 sm:py-9">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard/gradebook/sgs" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-[#1d4b35]">
          <ArrowLeft className="h-4 w-4" /> กลับหน้าเตรียมคะแนน SGS
        </Link>

        <header className="mt-5 rounded-2xl border border-[#dfe8df] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#607b66]">
            <ShieldCheck className="h-4 w-4" /> SGS · Test Lab
            <span className="rounded-full bg-amber-50 px-2.5 py-1 normal-case tracking-normal text-amber-800">ข้อมูลจำลองเท่านั้น</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">ห้องทดลองการโอนคะแนน</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            ใช้ทดสอบส่วนขยาย Chrome กับตารางจำลอง โดยไม่เชื่อมต่อ SGS และไม่อ่านหรือแก้ไขคะแนนจริง
            ชุดข้อมูลนี้จำลองบริบทห้อง 3/3 · สังคมพื้นฐาน 5 · ส23102 แต่รายชื่อนักเรียนเป็นข้อมูลสมมติทั้งหมด
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copySampleScores()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1d4b35] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#153b29]">
              <ClipboardCopy className="h-4 w-4" /> คัดลอกคะแนนทดสอบพร้อมชื่อ
            </button>
            <button type="button" onClick={resetTable} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#dce5dc] px-4 py-2.5 text-sm font-semibold text-[#425a49] transition hover:bg-[#f4f7f3]">
              <RotateCcw className="h-4 w-4" /> คืนค่าตาราง
            </button>
          </div>
          {message && <p role="status" className="mt-4 rounded-xl border border-[#dce5dc] bg-[#f7faf6] p-3 text-sm text-[#425a49]">{message}</p>}
        </header>

        <section className="mt-5 rounded-2xl border border-[#dfe8df] bg-white p-5 shadow-sm sm:p-6">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:items-end">
            <label className="grid gap-2 text-sm font-semibold text-slate-700">
              สถานการณ์ทดสอบ
              <select value={scenario} onChange={(event) => { setScenario(event.target.value as Scenario); setMessage(""); setTableVersion((value) => value + 1); }} className="min-h-11 rounded-xl border border-[#dce5dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#6e9274] focus:ring-2 focus:ring-[#dce9d9]">
                {scenarioOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <p className="text-xs leading-5 text-slate-500">
              แนะนำให้เริ่มจาก “ปกติ” ก่อน จากนั้นเลือกสถานการณ์ผิดปกติเพื่อยืนยันว่าระบบปฏิเสธการจับคู่เมื่อข้อมูลไม่ปลอดภัย
            </p>
          </div>
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-[#dfe8df] bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8eee7] p-4 sm:p-5">
            <div>
              <h2 className="font-semibold">ตารางคะแนน SGS จำลอง</h2>
              <p className="mt-1 text-xs text-slate-500">{targetStudents.length} แถว · เรียงลำดับต่างจากข้อมูลต้นทาง</p>
            </div>
            <span className="rounded-full bg-[#eef4ed] px-3 py-1.5 text-xs font-semibold text-[#426348]">โหมดทดสอบ</span>
          </div>
          <div className="max-w-full overflow-x-auto">
            <table key={scenario + "-" + tableVersion} className="min-w-full text-left text-sm">
              <thead className="bg-[#f4f7f2] text-xs text-slate-600">
                <tr><th className="w-20 p-3">ลำดับ</th><th className="min-w-56 p-3">ชื่อนักเรียน (ข้อมูลสมมติ)</th><th className="min-w-40 p-3">คะแนน</th></tr>
              </thead>
              <tbody>
                {targetStudents.map((student, index) => (
                  <tr key={student.id} className="border-t border-[#edf0eb]">
                    <td className="p-3 text-slate-500">{index + 1}</td>
                    <td colSpan={scenario === "merged" && index === 0 ? 2 : 1} className="p-3">{student.name || <span className="text-rose-600">[ชื่อว่าง]</span>}</td>
                    {!(scenario === "merged" && index === 0) && <td className="p-2">
                      <input
                        aria-label={"คะแนนแถว " + (index + 1)}
                        data-sgs-mock-score
                        type="number"
                        min="0"
                        max="10"
                        step="0.01"
                        defaultValue={student.oldScore}
                        disabled={scenario === "disabled" && index === 0}
                        className="min-h-10 w-32 rounded-lg border border-[#dce5dc] px-3 py-2 tabular-nums outline-none focus:border-[#6e9274] focus:ring-2 focus:ring-[#dce9d9] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[#e8eee7] bg-[#fafbf9] p-4 text-xs leading-5 text-slate-600">
            วิธีทดสอบ: คัดลอกข้อมูลทดสอบ → คลิกช่องคะแนนของแถวแรก → กด Ctrl+V → ตรวจหน้าต่างยืนยันและผลลัพธ์
            การเปลี่ยนค่าจะเกิดเฉพาะใน DOM ของหน้านี้เท่านั้น รีเฟรชหน้าแล้วข้อมูลจะกลับค่าเดิม ไม่มีการบันทึกลงฐานข้อมูล
          </p>
        </section>

        <aside className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          <strong>ข้อจำกัดสำคัญ:</strong> ผ่านหน้า Test Lab หมายถึงส่วนขยายทำงานกับโครงสร้างจำลองได้เท่านั้น
          ยังไม่ใช่หลักฐานว่า SGS จริงยอมรับการกรอกหรือบันทึกคะแนนบนเซิร์ฟเวอร์ ต้องทดสอบแยกในบัญชีครูเมื่อ SGS เปิดให้บริการ
        </aside>
      </div>
    </main>
  );
}
