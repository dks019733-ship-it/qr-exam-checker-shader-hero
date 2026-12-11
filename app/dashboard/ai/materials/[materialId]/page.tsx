"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { GeneratedMaterial, MaterialContent, materialsApi } from "@/lib/ai-api";

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:border-transparent disabled:bg-transparent disabled:px-0 disabled:text-slate-800 disabled:opacity-100";

export default function MaterialReviewPage() {
  const router = useRouter();
  const params = useParams<{ materialId: string }>();
  const [material, setMaterial] = useState<GeneratedMaterial | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState<MaterialContent>({});
  const [reviewNotes, setReviewNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const locked = material?.status === "approved";
  const cuteWorksheet = material?.kind === "document" && material.document_type === "ใบงาน" && content.worksheetStyle !== "editable";
  const examDisplayTitle = material?.title.replace(/\s+[—-]\s+.*$/, "").trim() || title;

  useEffect(() => {
    materialsApi.get(params.materialId)
      .then(({ material: row }) => {
        setMaterial(row);
        setTitle(row.title);
        const reviewedContent = row.content || {};
        setContent((row.kind === "exam" || row.kind === "google_form") && reviewedContent.questions
          ? { ...reviewedContent, semester: reviewedContent.semester || "1", academicYear: reviewedContent.academicYear || String(new Date().getFullYear() + 543), totalPoints: reviewedContent.questions.length, questions: reviewedContent.questions.map((question) => ({ ...question, points: 1 })) }
          : row.kind === "document" && row.document_type === "ใบงาน"
            ? { ...reviewedContent, worksheetStyle: reviewedContent.worksheetStyle || "cute" }
            : reviewedContent);
        setReviewNotes(row.review_notes || "");
      })
      .catch((err) => setError(err.message || "โหลดชิ้นงานไม่สำเร็จ"))
      .finally(() => setLoading(false));
  }, [params.materialId]);

  function updateQuestion(index: number, patch: Record<string, unknown>) {
    setContent((current) => ({
      ...current,
      questions: (current.questions || []).map((question, i) => i === index ? { ...question, ...patch } : question),
    }));
  }

  function updateSection(index: number, patch: Record<string, unknown>) {
    setContent((current) => ({
      ...current,
      sections: (current.sections || []).map((section, i) => i === index ? { ...section, ...patch } : section),
    }));
  }

  async function save(status: "pending_review" | "approved") {
    if (!material) return;
    setSaving(true);
    setError("");
    try {
      const { material: saved } = await materialsApi.review(material.id, { title, content, reviewNotes, status });
      setMaterial(saved);
      setTitle(saved.title);
      setContent(saved.content);
      setReviewNotes(saved.review_notes || "");
    } catch (err: any) {
      setError(err.message || "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function reopenForEditing() {
    if (!material) return;
    setSaving(true);
    setError("");
    try {
      const { material: reopened } = await materialsApi.review(material.id, { status: "pending_review" });
      setMaterial(reopened);
    } catch (err: any) {
      setError(err.message || "เปิดข้อสอบเพื่อแก้ไขไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function downloadDocx(version: "exam" | "answer-key" = "exam") {
    if (!material) return;
    try {
      const blob = await materialsApi.exportDocx(material.id, version);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      const suffix = version === "answer-key" ? "-เฉลยสำหรับครู" : "";
      anchor.download = `${title.replace(/[\\/:*?"<>|]/g, "-")}${suffix}.docx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || (version === "answer-key" ? "ดาวน์โหลดเฉลยไม่สำเร็จ" : "ดาวน์โหลด Word ไม่สำเร็จ"));
    }
  }


  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">กำลังโหลด...</div>;
  if (!material) return <main className="mx-auto max-w-3xl p-8"><p role="alert" className="text-sm text-red-700">{error || "ไม่พบชิ้นงาน"}</p><button onClick={() => router.push("/dashboard/ai")} className="mt-4 text-sm text-brand-700">← กลับไปหน้างานของฉัน</button></main>;

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-5 py-8 sm:px-8 print:max-w-none print:px-0 print:py-0" style={material.kind === "document" && material.document_type === "ใบงาน" ? { fontFamily: '"TH SarabunPSK", "Sarabun", sans-serif' } : undefined}>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => router.push(material.kind === "document" ? "/dashboard/documents" : material.kind === "google_form" ? "/dashboard/google-forms" : "/dashboard/exams")} className="text-sm text-brand-700 hover:underline">← กลับไปหน้าจัดการ{material.kind === "document" ? "เอกสาร" : material.kind === "google_form" ? "Google Forms" : "ข้อสอบกระดาษ"}</button>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${locked ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{locked ? "ครูอนุมัติแล้ว" : "รอครูตรวจสอบ"}</span>
      </div>

      <article className={`worksheet-paper rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none ${material.kind === "exam" ? "exam-paper" : ""} ${cuteWorksheet ? "worksheet-paper-cute" : ""}`}>
        {material.kind === "exam" && (
          <div className="exam-print-header mb-5 hidden text-center print:block">
            <h1 className="text-xl font-bold">แบบทดสอบปลายภาค</h1>
            <p className="exam-title-line mt-1 text-lg font-bold">{examDisplayTitle}</p>
            <p className="exam-topic-line mt-1 text-lg font-bold">{material.topic}</p>
            <p className="mt-1 text-base">วิชา {material.subject}  ระดับชั้น{material.grade_level}</p>
            <p className="mt-1 text-base font-bold">ภาคเรียนที่ {content.semester || "______"}  ปีการศึกษา {content.academicYear || "______"}  คะแนนเต็ม {content.questions?.length || 0} คะแนน</p>
          </div>
        )}
        {material.kind === "document" && material.document_type === "ใบงาน" && (
          <div className={`worksheet-banner no-print mb-5 rounded-2xl border p-4 ${cuteWorksheet ? "worksheet-banner-cute" : "worksheet-banner-formal"}`}>
            <p className="text-sm font-bold">{cuteWorksheet ? "ใบงานฉบับน่ารัก · สำหรับพิมพ์เป็น PDF" : "ใบงานฉบับจริงจัง · ดาวน์โหลด Word เพื่อแก้ไขต่อ"}</p>
            <p className="mt-1 text-xs">จัดรูปแบบเป็นใบงานสำหรับนักเรียน มีช่องข้อมูล คำชี้แจง กิจกรรมเป็นข้อ และพื้นที่เขียนคำตอบ ครูตรวจแก้ก่อนอนุมัติได้</p>
          </div>
        )}
        {cuteWorksheet && (
          <div className="worksheet-cute-top mb-5 rounded-2xl border-2 p-5">
            <p className="text-center text-xs font-bold tracking-[0.18em]">ใบงาน · LEARNING WORKSHEET</p>
            <div className="mt-3 flex items-start justify-between gap-4">
              <div className="flex-1">
                <p className="text-xs font-semibold">{material.subject} · {material.grade_level}</p>
                <input aria-label="ชื่อใบงาน" disabled={locked} value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputClass} mt-2 border-0 bg-transparent px-0 text-2xl font-bold`} />
                <p className="mt-1 text-sm">หัวข้อ: {material.topic}</p>
              </div>
              <span className="worksheet-cute-sticker rounded-full px-3 py-2 text-sm font-bold">ลงมือทำกัน!</span>
            </div>
            <div className="worksheet-student-fields mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
              <span className="col-span-2">ชื่อ-นามสกุล ______________________________</span>
              <span>ชั้น {material.grade_level}/........</span><span>เลขที่ _____________</span>
              <span>วันที่ ______ / ______ / ______</span>
            </div>
          </div>
        )}
        <p className={`mb-2 text-sm font-medium text-brand-700 ${cuteWorksheet || material.kind === "exam" ? "print:hidden" : ""}`}>{material.kind === "google_form" ? "แบบทดสอบออนไลน์" : material.kind === "exam" ? "ข้อสอบกระดาษ" : material.document_type || "เอกสาร"} · {material.subject} · {material.grade_level}</p>
        {!cuteWorksheet && <input aria-label="ชื่อชิ้นงาน" disabled={locked} value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputClass} mb-4 text-2xl font-semibold ${material.kind === "exam" ? "print:hidden" : ""}`} />}
        {!cuteWorksheet && <p className={`mb-5 text-sm text-slate-500 ${material.kind === "exam" ? "print:hidden" : ""}`}>หัวข้อ: {material.topic}</p>}
        {!!content.overview?.trim() && <label className={`mb-5 block text-sm font-medium text-slate-700 ${material.kind === "document" && material.document_type === "ใบงาน" ? "print:hidden" : ""}`}>ภาพรวม<textarea disabled={locked} rows={3} value={content.overview || ""} onChange={(e) => setContent((current) => ({ ...current, overview: e.target.value }))} className={`${inputClass} mt-1`} /></label>}

        {material.kind === "exam" && (
          <div className="no-print mb-5 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">ภาคเรียน
              <select disabled={locked} value={content.semester || "1"} onChange={(e) => setContent((current) => ({ ...current, semester: e.target.value }))} className={inputClass + " mt-1"}>
                <option value="1">ภาคเรียนที่ 1</option><option value="2">ภาคเรียนที่ 2</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">ปีการศึกษา
              <input disabled={locked} type="number" min="2500" max="2700" value={content.academicYear || String(new Date().getFullYear() + 543)} onChange={(e) => setContent((current) => ({ ...current, academicYear: e.target.value }))} className={inputClass + " mt-1"} />
            </label>
          </div>
        )}
        {(material.kind === "exam" || material.kind === "google_form") ? (
          <>
            <label className={`mb-5 block text-sm font-medium text-slate-700 ${material.kind === "exam" ? "print:hidden" : ""}`}>คำชี้แจง<textarea disabled={locked} rows={2} value={content.instructions || ""} onChange={(e) => setContent((current) => ({ ...current, instructions: e.target.value }))} className={`${inputClass} mt-1`} /></label>
            <p className="mb-4 hidden text-base print:block">คำชี้แจง : {content.instructions || "ให้นักเรียนเลือกคำตอบที่ถูกต้องที่สุดสำหรับข้อสอบปรนัย และเขียนคำตอบให้ได้ใจความสมบูรณ์สำหรับข้อสอบอัตนัยลงในกระดาษคำตอบ"}</p>
            <div className="space-y-5">
              {(content.questions || []).map((question, index) => {
                const questions = content.questions || [];
                const isChoice = Boolean(question.choices?.length);
                const startsPart = index === 0 || Boolean(questions[index - 1]?.choices?.length) !== isChoice;
                const partNumber = questions.slice(0, index + 1).filter((item, itemIndex) =>
                  itemIndex === 0 || Boolean(questions[itemIndex - 1]?.choices?.length) !== Boolean(item.choices?.length),
                ).length;
                let partEnd = index + 1;
                while (partEnd < questions.length && Boolean(questions[partEnd].choices?.length) === isChoice) partEnd += 1;
                const partItems = questions.slice(index, partEnd);
                const partPoints = partItems.reduce((sum, item) => sum + (Number.isFinite(item.points) ? item.points : 1), 0);
                return <div key={index}>
                  {startsPart && <h2 data-page-break={partNumber > 1 ? "true" : "false"} className="exam-part-title hidden pt-4 text-base font-bold print:block">ตอนที่ {partNumber} · {isChoice ? "แบบปรนัย เลือกคำตอบที่ถูกต้องที่สุด" : "แบบเขียนตอบ"} · {partItems.length} ข้อ · {partPoints} คะแนน</h2>}
                  <section className="exam-question rounded-xl border border-slate-200 p-4 print:break-inside-avoid print:border-0 print:p-0">
                    <label className="block text-sm font-semibold text-slate-800 print:hidden">ข้อ {question.number} · {question.type}<textarea disabled={locked} rows={3} value={question.prompt || ""} onChange={(e) => updateQuestion(index, { prompt: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
                    <p className="hidden text-base font-semibold print:block">ข้อ {question.number}. {question.prompt} ({question.points ?? 1} คะแนน)</p>
                    <div className="hidden print:block">{(question.choices || []).map((choice, choiceIndex) => <p key={choiceIndex} className="text-base">{choice}</p>)}</div>
                    {(question.choices || []).map((choice, choiceIndex) => <input key={choiceIndex} aria-label={`ตัวเลือก ${choiceIndex + 1}`} disabled={locked} value={choice} onChange={(e) => updateQuestion(index, { choices: (question.choices || []).map((item, i) => i === choiceIndex ? e.target.value : item) })} className={`${inputClass} mt-2 print:hidden`} />)}
                    <label className="mt-3 block text-sm font-medium text-slate-700 print:hidden">เฉลย<input disabled={locked} value={question.answer || ""} onChange={(e) => updateQuestion(index, { answer: e.target.value })} className={`${inputClass} mt-1`} /></label>
                    <label className="mt-3 block text-sm font-medium text-slate-700 print:hidden">เหตุผล/คำอธิบาย<textarea disabled={locked} rows={2} value={question.rationale || ""} onChange={(e) => updateQuestion(index, { rationale: e.target.value })} className={`${inputClass} mt-1`} /></label>
                    <p className="mt-3 text-sm text-slate-600 print:hidden">คะแนนข้อนี้: 1 คะแนน</p>
                    {!isChoice && <div className="hidden print:block"><p className="mt-2 text-base font-semibold">คำตอบ</p>{Array.from({ length: 4 }, (_, line) => <div key={line} className="h-8 border-b border-dotted border-slate-400" />)}</div>}
                  </section>
                </div>;
              })}
            </div>
            <p className="mt-4 text-right text-sm font-semibold print:hidden">คะแนนรวม: {content.questions?.length || 0} คะแนน (ข้อละ 1 คะแนน)</p>
          </>
        ) : (
          <div className="space-y-5">
            {material.document_type === "ใบงาน" && !cuteWorksheet && (
              <div className="worksheet-student-fields grid grid-cols-2 gap-3 rounded-xl border bg-slate-50 p-4 text-sm sm:grid-cols-4">
                <label className="col-span-2">ชื่อ-นามสกุล <span className="worksheet-blank" /></label>
                <label>ชั้น {material.grade_level}/........</label>
                <label>เลขที่ <span className="worksheet-blank" /></label>
                <label>วันที่ <span className="worksheet-blank" /></label>
              </div>
            )}
            {!!content.learningObjectives?.length && (
              <section className={`rounded-xl border p-4 ${cuteWorksheet ? "worksheet-instructions-cute" : "border-slate-200 bg-slate-50"} ${material.kind === "document" && material.document_type === "ใบงาน" ? "print:hidden" : ""}`}>
                <h2 className="text-sm font-bold">จุดประสงค์การเรียนรู้</h2>
                {!locked && <label className="no-print mt-2 block text-xs text-slate-600">แก้ไขได้ หนึ่งข้อขึ้นบรรทัดใหม่<textarea rows={Math.max(2, content.learningObjectives.length)} value={content.learningObjectives.join("\n")} onChange={(e) => setContent((current) => ({ ...current, learningObjectives: e.target.value.split("\n").map((item) => item.trim()).filter(Boolean) }))} className={`${inputClass} mt-1`} /></label>}
                <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-6">
                  {content.learningObjectives.map((objective, index) => <li key={`${index}-${objective}`}>{objective}</li>)}
                </ul>
              </section>
            )}
            {content.instructions !== undefined && <label className={`block rounded-xl border p-4 text-sm font-medium ${cuteWorksheet ? "worksheet-instructions-cute" : "border-slate-200 bg-slate-50 text-slate-700"}`}>คำชี้แจง<textarea disabled={locked} rows={2} value={content.instructions || ""} onChange={(e) => setContent((current) => ({ ...current, instructions: e.target.value }))} className={`${inputClass} mt-1`} /></label>}
            {(content.sections || []).map((section, index) => (
              <section key={index} className={`worksheet-section rounded-xl border p-4 print:break-inside-avoid print:p-4 ${cuteWorksheet ? "worksheet-section-cute" : "border-slate-200"}`}>
                <div className="flex items-start gap-2">
                  {cuteWorksheet && <span className="worksheet-section-number flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">{index + 1}</span>}
                  <input aria-label={`หัวข้อส่วนที่ ${index + 1}`} disabled={locked} value={section.heading || ""} onChange={(e) => updateSection(index, { heading: e.target.value })} className={`${inputClass} text-lg font-semibold`} />
                </div>
                <textarea aria-label={`เนื้อหาส่วนที่ ${index + 1}`} disabled={locked} rows={2} value={section.body || ""} onChange={(e) => updateSection(index, { body: e.target.value })} className={`${inputClass} mt-2`} />
                {!locked && <label className="no-print mt-3 block text-xs font-medium text-slate-600">กิจกรรม / คำถาม (หนึ่งข้อขึ้นบรรทัดใหม่)<textarea disabled={locked} rows={Math.max(3, Math.min(8, section.items?.length || 3))} value={(section.items || []).join("\n")} onChange={(e) => updateSection(index, { items: e.target.value.split("\n").map((item) => item.trim()).filter(Boolean) })} className={`${inputClass} mt-1`} placeholder="1. สิ่งที่ให้นักเรียนทำหรือคำถามปลายเปิด" /></label>}
                {!!section.items?.length && <ol className="worksheet-activities mt-3 space-y-4 pl-6 text-sm leading-7">
                  {section.items.map((item, itemIndex) => <li key={`${itemIndex}-${item}`} className="worksheet-activity-item pl-1">
                    <span>{item}</span>
                    {Array.from({ length: Math.min(12, Math.max(0, section.responseLines ?? 3)) }, (_, line) => <div key={line} className="worksheet-answer-line h-7 border-b border-dotted border-slate-300" />)}
                  </li>)}
                </ol>}
                {!locked && <label className="no-print mt-3 inline-flex items-center gap-2 text-xs text-slate-600">จำนวนบรรทัดตอบต่อข้อ<input type="number" min={0} max={12} value={section.responseLines ?? 3} onChange={(e) => updateSection(index, { responseLines: Math.max(0, Math.min(12, Number(e.target.value))) })} className="!w-20 rounded-lg border px-2 py-1" /></label>}
              </section>
            ))}
            {!locked && <button onClick={() => setContent((current) => ({ ...current, sections: [...(current.sections || []), { heading: "หัวข้อใหม่", body: "" }] }))} className="no-print rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">+ เพิ่มหัวข้อ</button>}
          </div>
        )}

        {material.learning_objectives && <p className="mt-6 text-sm text-slate-600">จุดประสงค์ที่ระบุ: {material.learning_objectives}</p>}
        {!locked && <label className="no-print mt-6 block text-sm font-medium text-slate-700">หมายเหตุการตรวจ<textarea rows={2} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} className={`${inputClass} mt-1`} placeholder="จดสิ่งที่แก้ไขหรือควรตรวจเพิ่มเติม" /></label>}
        {error && <p role="alert" className="no-print mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="no-print mt-7 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
          {!locked ? <>
            <button disabled={saving} onClick={() => save("pending_review")} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{saving ? "กำลังบันทึก..." : "บันทึกฉบับตรวจแก้"}</button>
            <button disabled={saving} onClick={() => save("approved")} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{saving ? "กำลังบันทึก..." : "ตรวจแล้ว อนุมัติและล็อกฉบับนี้"}</button>
          </> : <>
            {material.kind === "exam" && <button disabled={saving} onClick={() => void reopenForEditing()} className="rounded-lg border border-brand-300 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50">{saving ? "กำลังเปิด..." : "แก้ไขข้อสอบนี้"}</button>}
            {(material.kind === "exam" || (material.kind === "document" && !cuteWorksheet)) && <button onClick={() => downloadDocx("exam")} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">{material.kind === "exam" ? "ดาวน์โหลดข้อสอบ Word" : "ดาวน์โหลด Word (.docx)"}</button>}
            {material.kind === "exam" && <button onClick={() => downloadDocx("answer-key")} className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">ดาวน์โหลดเฉลยสำหรับครู</button>}
            {(material.kind === "exam" || (material.kind === "document" && material.document_type === "ใบงาน")) && <button onClick={() => material.kind === "exam" ? window.open(`/print/ai-materials/${material.id}`, "_blank", "noopener,noreferrer") : window.print()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{material.kind === "document" ? "พิมพ์ / บันทึกใบงาน PDF" : "ส่งออก PDF"}</button>}
            {(material.kind === "exam" || material.kind === "google_form") && <button onClick={() => router.push("/dashboard/google-forms")} className="rounded-lg border border-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">ไปจัดการ Google Forms</button>}
            {material.kind === "document" && material.document_type === "ใบงาน" && <button onClick={() => router.push("/dashboard/assignments?worksheetMaterialId=" + encodeURIComponent(material.id))} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">มอบหมายเป็นใบงานออนไลน์</button>}
            {material.kind === "document" && material.document_type === "ใบงาน" && <p className="self-center text-xs text-slate-500">{cuteWorksheet ? "พิมพ์บนกระดาษ A4 แล้วเลือก “บันทึกเป็น PDF” เพื่อได้ใบงานพร้อมพิมพ์" : "ดาวน์โหลด Word เพื่อแก้ไขต่อ หรือพิมพ์เป็น PDF ได้เช่นกัน"}</p>}
          </>}
        </div>
      </article>
    </main>
  );
}
