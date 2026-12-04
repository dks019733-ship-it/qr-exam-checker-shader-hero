"use client";
import { useState } from "react";
import { ChevronDown, ClipboardList, Image, MessageCircle, Sparkles } from "lucide-react";
import type { ChatMode } from "./ChatInput";
const tools: { mode: ChatMode; title: string; description: string; icon: typeof MessageCircle }[] = [
  { mode: "chat", title: "แชททั่วไป", description: "ถามเรื่องการสอน วางแผน และขอคำแนะนำ", icon: MessageCircle },
  { mode: "worksheet", title: "สร้างใบงานข้อความ", description: "สร้างใบงาน คำถาม และแบบฝึกหัด", icon: ClipboardList },
  { mode: "image", title: "สร้างภาพใบงาน", description: "สร้างภาพประกอบใบงานด้วย AI", icon: Image },
];
export function AiToolMenu({ mode, onChange }: { mode: ChatMode; onChange: (mode: ChatMode) => void }) {
  const [open, setOpen] = useState(false);
  return <div className="relative">
    <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="inline-flex items-center gap-2 rounded-xl border border-[#dce8df] bg-white px-3 py-2 text-xs font-semibold text-[#526b58] transition hover:bg-[#eff6f1]">
      <Sparkles className="h-4 w-4" /><span>เครื่องมือ AI</span><ChevronDown className={"h-3.5 w-3.5 transition-transform " + (open ? "rotate-180" : "")} />
    </button>
    {open && <>
      <button type="button" aria-label="ปิดรายการเครื่องมือ" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
      <div role="menu" aria-label="เลือกเครื่องมือ AI" className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-[#dce8df] bg-white p-2 shadow-[0_18px_48px_-18px_rgba(17,42,30,0.28)]">
        <p className="px-3 pb-2 pt-1 text-[10px] font-bold tracking-wide text-[#819187]">เลือกเครื่องมือสำหรับผู้ช่วย AI</p>
        {tools.map(({ mode: itemMode, title, description, icon: Icon }) => <button key={itemMode} type="button" role="menuitemradio" aria-checked={mode === itemMode} onClick={() => { onChange(itemMode); setOpen(false); }} className={"flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition " + (mode === itemMode ? "bg-[#edf5ef] text-[#244532]" : "text-[#526b58] hover:bg-[#f6f9f6]")}>
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eaf3ec] text-[#286044]"><Icon className="h-4 w-4" /></span>
          <span className="min-w-0"><span className="block text-xs font-semibold">{title}</span><span className="mt-0.5 block text-[11px] leading-4 text-[#7a897e]">{description}</span></span>
          {mode === itemMode && <span className="ml-auto mt-1 text-[10px] font-bold text-[#286044]">เลือกอยู่</span>}
        </button>)}
      </div>
    </>}
  </div>;
}
