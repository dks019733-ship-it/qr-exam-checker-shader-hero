"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { chatApi, ChatSession } from "@/lib/ai-api";
import { defaultTeacherAiProfile, getTeacherAiProfileStorageKey, sanitizeTeacherAiProfile, type TeacherAiProfile } from "@/lib/teacher-ai-profile";
import { Sidebar } from "@/components/ai-chat/Sidebar";
import { ChatWindow } from "@/components/ai-chat/ChatWindow";
import { ChatInput, type ChatMode } from "@/components/ai-chat/ChatInput";
import { TeacherAvatar } from "@/components/ai-chat/TeacherAvatar";

export default function ChatIndexPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [profile, setProfile] = useState<TeacherAiProfile>(defaultTeacherAiProfile);
  const [isStarting, setIsStarting] = useState(false);
  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    chatApi.listSessions().then((res) => setSessions(res.sessions)).catch(() => setSessions([]));
    void getTeacherAiProfileStorageKey()
      .then((key) => {
        const stored = localStorage.getItem(key);
        if (stored) setProfile(sanitizeTeacherAiProfile(JSON.parse(stored)));
      })
      .catch(() => undefined);
  }, []);

  async function handleNewSession() {
    try {
      const { session } = await chatApi.createSession();
      router.push(`/dashboard/ai/chat/${session.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เริ่มบทสนทนาไม่สำเร็จ");
    }
  }

  async function handleSend(content: string, files: File[], mode: ChatMode) {
    if ((!content.trim() && files.length === 0) || isStarting) return;
    setError(null);
    setIsStarting(true);
    try {
      let sessionId = pendingSessionId;
      if (!sessionId) {
        const { session } = await chatApi.createSession();
        sessionId = session.id;
        setPendingSessionId(sessionId);
        setSessions((current) => [session, ...current]);
      }
      await chatApi.sendMessage(sessionId, content, profile, files, mode);
      setPendingSessionId(null);
      router.push(`/dashboard/ai/chat/${sessionId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้ง");
      setIsStarting(false);
    }
  }

  function handlePrompt(content: string, files: File[], mode: ChatMode) {
    void handleSend(content, files, mode);
  }

  return (
    <div className="flex h-[100dvh] min-h-[32rem] overflow-hidden bg-[#f7faf8] text-[#183126]">
      <Sidebar sessions={sessions} onNewSession={handleNewSession} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-[#dce8df] bg-white/90 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden h-9 w-9 items-center justify-center rounded-xl bg-[#eaf3ec] text-[#286044] sm:flex"><Sparkles className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#244532]">EduAssist Pro</p>
              <p className="hidden text-xs text-[#748378] sm:block">ผู้ช่วย AI สำหรับการสอน งานสร้างข้อสอบ และใบงาน</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/dashboard/ai" className="hidden items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#637367] transition hover:bg-[#eff6f1] hover:text-[#286044] sm:inline-flex">
              <ArrowLeft className="h-3.5 w-3.5" />เลือกเครื่องมือ
            </Link>
            <Link href="/dashboard/ai/profile" aria-label="ปรับแต่งตัวละคร AI" className="flex items-center gap-2 rounded-xl border border-[#dce8df] bg-white py-1.5 pl-1.5 pr-3 text-xs font-semibold text-[#526b58] transition hover:bg-[#f6faf6]">
              <TeacherAvatar profile={profile} size={30} /><span className="hidden sm:inline">ปรับแต่ง AI</span>
            </Link>
          </div>
        </header>

        <ChatWindow messages={[]} isReplying={isStarting} profile={profile} onPrompt={handlePrompt} />
        {error && <p role="alert" className="px-4 pb-2 text-center text-sm text-red-700">{error}</p>}
        <ChatInput onSend={handleSend} disabled={isStarting} />
      </main>
    </div>
  );
}
