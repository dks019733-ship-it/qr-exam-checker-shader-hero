"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { GeneratedMaterial, materialsApi } from "@/lib/ai-api";

const sarabun = { fontFamily: '"TH SarabunPSK", "TH Sarabun New", sans-serif' };

export default function ExamPrintPage() {
  const params = useParams<{ materialId: string }>();
  const [material, setMaterial] = useState<GeneratedMaterial | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    materialsApi.get(params.materialId)
      .then(({ material: item }) => {
        if (item.kind !== "exam" || item.status !== "approved") throw new Error("ข้อสอบนี้ยังไม่ผ่านการอนุมัติ");
        setMaterial(item);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "เปิดข้อสอบไม่สำเร็จ"));
  }, [params.materialId]);

  if (error) return <main className="p-8 text-red-700">{error}</main>;
  if (!material) return <main className="p-8 text-slate-500">กำลังเตรียมเอกสาร...</main>;

  const content = material.content;
  const title = material.title.replace(/\s+[—-]\s+.*$/, "").trim();
  const questions = content.questions || [];
  const parts: { choice: boolean; items: typeof questions }[] = [];
  for (const question of questions) {
    const choice = Boolean(question.choices?.length);
    const last = parts[parts.length - 1];
    if (!last || last.choice !== choice) parts.push({ choice, items: [question] });
    else last.items.push(question);
  }

  return (
    <main className="exam-document mx-auto min-h-screen max-w-[210mm] bg-white px-6 py-8 text-black sm:px-[20mm]">
      <style jsx global>{`
        .exam-document { font-family: "TH SarabunPSK", "TH Sarabun New", sans-serif; font-size: 16pt; line-height: 1; }
        .exam-document h1 { font-size: 20pt; line-height: 1.1; }
        .exam-document .exam-title { font-size: 18pt; }
        .exam-document p { margin: 0; }
        .exam-document .question { margin-top: 8pt; break-inside: avoid; }
        .exam-document .choice { padding-left: 12mm; }
        .exam-document .answer-lines div { height: 8mm; border-bottom: 1px dotted #777; }
        @media print {
          @page { size: A4 portrait; margin: 20mm; }
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
          body * { visibility: hidden; }
          .exam-document, .exam-document * { visibility: visible; }
          .exam-document { position: absolute; inset: 0 auto auto 0; width: 170mm; max-width: none; min-height: 0; padding: 0 !important; margin: 0 !important; }
          .no-print { display: none !important; }
          .part-break { break-before: page; }
        }
      `}</style>
      <div className="no-print mb-6 flex items-center justify-between gap-3 border-b pb-4 text-sm">
        <span>ตัวอย่างเอกสารสำหรับ PDF</span>
        <button onClick={() => window.print()} className="rounded-lg bg-[#405b48] px-4 py-2 font-semibold text-white">พิมพ์ / บันทึกเป็น PDF</button>
      </div>
      <header className="mb-4 text-center">
        <h1 className="font-bold">แบบทดสอบปลายภาค</h1>
        <p className="exam-title mt-1 font-bold">{title}</p>
        <p className="mt-1 font-bold">{material.topic}</p>
        <p className="mt-1">วิชา {material.subject}  ระดับชั้น{material.grade_level}</p>
        <p className="mt-1 font-bold">ภาคเรียนที่ {content.semester || "______"}  ปีการศึกษา {content.academicYear || "______"}  คะแนนเต็ม {questions.length} คะแนน</p>
      </header>
      <p className="mb-3">คำชี้แจง : {content.instructions || "ให้นักเรียนเลือกคำตอบที่ถูกต้องที่สุดสำหรับข้อสอบปรนัย และเขียนคำตอบให้ได้ใจความสมบูรณ์สำหรับข้อสอบอัตนัยลงในกระดาษคำตอบ"}</p>
      {parts.map((part, partIndex) => {
        const points = part.items.reduce((sum, item) => sum + (Number.isFinite(item.points) ? item.points : 1), 0);
        return <section key={partIndex} className={partIndex > 0 ? "part-break" : ""}>
          <h2 className="mb-2 font-bold">ตอนที่ {partIndex + 1}  {part.choice ? "แบบปรนัย เลือกคำตอบที่ถูกต้องที่สุด" : "แบบเขียนตอบ"}  จำนวน {part.items.length} ข้อ  คะแนนเต็ม {points} คะแนน</h2>
          {part.items.map((question) => <div key={question.number} className="question">
            <p className="font-semibold">ข้อ {question.number}. {question.prompt} ({question.points ?? 1} คะแนน)</p>
            {part.choice
              ? (question.choices || []).map((choice, index) => <p key={index} className="choice">{choice}</p>)
              : <div className="answer-lines mt-2"><p className="font-semibold">คำตอบ</p>{Array.from({ length: 4 }, (_, index) => <div key={index} />)}</div>}
          </div>)}
        </section>;
      })}
    </main>
  );
}
