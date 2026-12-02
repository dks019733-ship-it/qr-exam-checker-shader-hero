"use client";

import { useEffect, useRef } from "react";
import { BookOpen, ClipboardList, Sparkles } from "lucide-react";
import type { ChatMessage } from "@/lib/ai-api";
import type { TeacherAiProfile } from "@/lib/teacher-ai-profile";
import type { ChatMode } from "./ChatInput";
import { MessageBubble } from "./MessageBubble";
import { TeacherAvatar } from "./TeacherAvatar";

interface Props {
  messages: ChatMessage[];
  isReplying: boolean;
  profile: TeacherAiProfile;
  onPrompt?: (content: string, files: File[], mode: ChatMode) => void;
}

const prompts: { title: string; description: string; prompt: string; mode: ChatMode; icon: typeof BookOpen }[] = [
  {
    title: "วางแผนการสอน",
    description: "จัดกิจกรรมให้เหมาะกับเวลาและระดับชั้น",
    prompt: "ช่วยวางแผนการสอนแบบมีส่วนร่วม ระบุขั้นนำ ขั้นสอน ขั้นสรุป และการประเมินผล",
    mode: "chat",
    icon: BookOpen,
  },
  {
    title: "สร้างใบงาน",
    description: "ร่างโจทย์และคำถามให้นักเรียนฝึก",
    prompt: "ช่วยสร้างใบงานพร้อมคำชี้แจงและเฉลย โดยถามระดับชั้นกับหัวข้อที่ต้องการก่อน",
    mode: "worksheet",
    icon: ClipboardList,
  },
  {
    title: "คิดไอเดียในห้องเรียน",
    description: "หาเกมหรือกิจกรรมสั้น ๆ สำหรับนักเรียน",
    prompt: "ช่วยคิดกิจกรรมกระตุ้นความสนใจในห้องเรียน ใช้เวลาไม่นานและอุปกรณ์น้อย",
    mode: "chat",
    icon: Sparkles,
  },
];

export function ChatWindow({ messages, isReplying, profile, onPrompt }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isReplying]);

  if (messages.length === 0 && !isReplying) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-7 sm:px-8">
        <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center">
          <section className="relative overflow-hidden rounded-[2rem] border border-[#dce8df] bg-white/90 px-5 py-8 text-center shadow-[0_18px_50px_-32px_rgba(17,42,30,0.36)] sm:px-10 sm:py-10">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-[#dcefe3]/70 blur-3xl" />
            <div className="relative flex justify-center"><TeacherAvatar profile={profile} size={112} /></div>
            <span className="relative mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#dce8df] bg-[#eff6f1] px-3 py-1.5 text-xs font-semibold text-[#3d684d]">
              <Sparkles className="h-3.5 w-3.5" /> ผู้ช่วย AI สำหรับคุณครู
            </span>
            <h1 className="relative mt-4 text-2xl font-bold tracking-tight text-[#183d2b] sm:text-3xl">สวัสดีคุณครู · {profile.name}</h1>
            <p className="relative mx-auto mt-2 max-w-xl text-sm leading-7 text-[#617568]">
              อยากเริ่มจากอะไรดี เลือกไอเดียด้านล่างหรือพิมพ์ถามน้องใบได้เลย
            </p>
          </section>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {prompts.map(({ title, description, prompt, mode, icon: Icon }) => (
              <button
                key={title}
                type="button"
                onClick={() => onPrompt?.(prompt, [], mode)}
                disabled={!onPrompt}
                className="group rounded-2xl border border-[#dce8df] bg-white/90 p-4 text-left shadow-[0_8px_28px_-22px_rgba(17,42,30,0.4)] transition hover:-translate-y-0.5 hover:border-[#a8c3ae] hover:shadow-[0_14px_30px_-20px_rgba(17,42,30,0.3)] disabled:cursor-default"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eaf3ec] text-[#286044] transition group-hover:bg-[#dcefe3]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="mt-4 block text-sm font-bold text-[#244532]">{title}</span>
                <span className="mt-1 block text-xs leading-5 text-[#708075]">{description}</span>
              </button>
            ))}
          </div>
          <p className="mt-5 text-center text-[11px] text-[#7a897e]">ตรวจทานคำตอบก่อนนำไปใช้กับนักเรียนทุกครั้ง</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto bg-gradient-to-b from-[#f8fbf8] to-[#f4f8f5] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} profile={profile} />
        ))}
        {isReplying && (
          <div className="flex items-end gap-3">
            <TeacherAvatar profile={profile} size={36} />
            <div className="rounded-2xl rounded-bl-md border border-[#dce8df] bg-white px-4 py-3 text-sm text-[#4e6a57] shadow-sm">
              <span>{profile.name} กำลังเรียบเรียงคำตอบ</span>
              <span aria-hidden="true" className="ml-2 inline-flex gap-1 align-middle">
                <i className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6a9b78]" />
                <i className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#477956] [animation-delay:120ms]" />
                <i className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#286044] [animation-delay:240ms]" />
              </span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
