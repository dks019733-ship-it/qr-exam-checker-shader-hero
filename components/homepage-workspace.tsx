"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  LockKeyhole,
  ScanLine,
  Search,
  ShieldCheck,
  Moon,
  Sun,
  Sparkles,
  Users,
} from "lucide-react";

type FeatureKey = "answer_sheet" | "attendance" | "assignments" | "exams" | "gradebook" | "ai";
type FeatureState = "AVAILABLE" | "UNAVAILABLE" | "MAINTENANCE";

export type HomepageAvailability = Record<FeatureKey, {
  status: FeatureState;
  reason: string;
  untilAt: string | null;
}>;

type Tool = {
  id: string;
  title: string;
  description: string;
  href: string;
  group: "ห้องเรียนและรายวิชา" | "ข้อสอบและ QR" | "สมุดคะแนนและผู้ช่วย AI";
  feature?: FeatureKey;
  icon: typeof Users;
  details: string[];
  samples: string[];
};

type Props = {
  signedIn: boolean;
  availability: HomepageAvailability;
  signInAction: (formData: FormData) => void | Promise<void>;
  signOutSlot?: ReactNode;
  ownerPanel?: ReactNode;
};

const TOOLS: Tool[] = [
  {
    id: "classes",
    title: "จัดการห้องเรียนและนักเรียน",
    description: "สร้างห้องเรียน นำเข้ารายชื่อ และจัดการข้อมูลนักเรียนในที่เดียว",
    href: "/dashboard/classes",
    group: "ห้องเรียนและรายวิชา",
    icon: Users,
    details: ["สร้างและจัดการห้องเรียน", "นำเข้ารายชื่อนักเรียนจากไฟล์ตาราง", "ใช้ข้อมูลห้องเรียนร่วมกับเครื่องมืออื่น"],
    samples: ["รายชื่อนักเรียน", "ข้อมูลห้องเรียน", "การจัดกลุ่มชั้นเรียน"],
  },
  {
    id: "attendance",
    title: "เช็กชื่อเข้าเรียน",
    description: "บันทึก มา สาย ลา ขาด แยกตามรายวิชาและวันที่ พร้อมสรุปสถานะ",
    href: "/dashboard/attendance",
    feature: "attendance",
    group: "ห้องเรียนและรายวิชา",
    icon: CalendarCheck2,
    details: ["บันทึกสถานะเข้าเรียนรายคาบ", "ดูประวัติการเข้าเรียน", "สรุปข้อมูลรายบุคคลและรายห้อง"],
    samples: ["บันทึกการเข้าเรียน", "สรุปเวลาเรียน", "ประวัติรายวัน"],
  },
  {
    id: "assignments",
    title: "มอบหมายและติดตามงาน",
    description: "สร้างใบงาน กำหนดการส่ง และติดตามงานของนักเรียน",
    href: "/dashboard/assignments",
    feature: "assignments",
    group: "ห้องเรียนและรายวิชา",
    icon: ClipboardList,
    details: ["สร้างและมอบหมายงาน", "ติดตามสถานะการส่ง", "ตรวจงานและจัดการคะแนน"],
    samples: ["รายการงานที่มอบหมาย", "สถานะการส่งงาน", "ไฟล์ประกอบงาน"],
  },
  {
    id: "subjects",
    title: "รายวิชาที่สอน",
    description: "แยกรายวิชาและห้องเรียนที่รับผิดชอบให้จัดการได้เป็นระบบ",
    href: "/dashboard/subjects",
    group: "ห้องเรียนและรายวิชา",
    icon: BookOpen,
    details: ["จัดการรหัสวิชาและชื่อรายวิชา", "กำหนดห้องเรียนที่รับผิดชอบ", "แยกข้อมูลตามรายวิชา"],
    samples: ["ข้อมูลรายวิชา", "ห้องเรียนที่สอน", "รายละเอียดวิชา"],
  },
  {
    id: "exams",
    title: "สร้างและจัดการข้อสอบ",
    description: "กำหนดข้อสอบ เฉลย และติดตามผลตรวจในพื้นที่เดียว",
    href: "/dashboard/exams",
    feature: "exams",
    group: "ข้อสอบและ QR",
    icon: FileCheck2,
    details: ["สร้างข้อสอบและกำหนดเฉลย", "จัดการชุดข้อสอบ", "ตรวจสอบผลและรายงาน"],
    samples: ["คลังข้อสอบ", "เฉลยคำตอบ", "รายงานผลสอบ"],
  },
  {
    id: "qr-grader",
    title: "ตรวจข้อสอบด้วย QR",
    description: "สแกนคำตอบ คำนวณคะแนน และตรวจทานก่อนยืนยัน",
    href: "/dashboard/scan",
    feature: "answer_sheet",
    group: "ข้อสอบและ QR",
    icon: ScanLine,
    details: ["อ่านข้อมูลจาก QR บนกระดาษคำตอบ", "ตรวจสอบคะแนนและรายการที่ต้องทบทวน", "ยืนยันผลเข้าสู่ระบบคะแนน"],
    samples: ["รายการตรวจข้อสอบ", "ผลคะแนน", "รายการรอตรวจทาน"],
  },
  {
    id: "answer-sheet",
    title: "กระดาษคำตอบ",
    description: "สร้าง QR และพิมพ์กระดาษคำตอบสำหรับห้องเรียน",
    href: "/dashboard/answer-sheet",
    feature: "answer_sheet",
    group: "ข้อสอบและ QR",
    icon: FileSpreadsheet,
    details: ["กำหนดรูปแบบกระดาษคำตอบ", "สร้างรหัส QR ประจำชุด", "เตรียมเอกสารสำหรับพิมพ์"],
    samples: ["แบบกระดาษคำตอบ", "ชุดเอกสารสำหรับพิมพ์", "การตั้งค่าข้อสอบ"],
  },
  {
    id: "google-forms",
    title: "Google Forms",
    description: "จัดการแบบทดสอบออนไลน์และนำคะแนนเข้าสู่พื้นที่จัดการคะแนน",
    href: "/dashboard/google-forms",
    feature: "ai",
    group: "ข้อสอบและ QR",
    icon: FileSpreadsheet,
    details: ["จัดการแบบทดสอบออนไลน์", "นำข้อมูลคำตอบมาประมวลผล", "ตรวจสอบผลก่อนนำไปใช้งาน"],
    samples: ["แบบทดสอบออนไลน์", "ผลตอบกลับ", "ข้อมูลคะแนน"],
  },
  {
    id: "gradebook",
    title: "สมุดคะแนนออนไลน์",
    description: "รวมคะแนนงานและข้อสอบ แยกตามห้องและรายวิชา",
    href: "/dashboard/gradebook",
    feature: "gradebook",
    group: "สมุดคะแนนและผู้ช่วย AI",
    icon: BarChart3,
    details: ["จัดการคะแนนรายวิชาและรายห้อง", "รวมคะแนนจากงานและข้อสอบ", "ตรวจสอบและส่งออกผลคะแนน"],
    samples: ["ตารางคะแนน", "คะแนนรายกิจกรรม", "สรุปผลการเรียน"],
  },
  {
    id: "ai",
    title: "ผู้ช่วย AI สำหรับครู",
    description: "ช่วยวางแผนการสอน สร้างข้อสอบ และร่างใบงานให้ครูตรวจทาน",
    href: "/dashboard/ai",
    feature: "ai",
    group: "สมุดคะแนนและผู้ช่วย AI",
    icon: Sparkles,
    details: ["ช่วยร่างเนื้อหาและเอกสารการสอน", "ช่วยสร้างแนวข้อสอบและใบงาน", "ครูตรวจแก้ก่อนนำไปใช้"],
    samples: ["ร่างข้อสอบ", "ใบงานประกอบการสอน", "แนวทางจัดการเรียนรู้"],
  },
  {
    id: "documents",
    title: "เอกสารและใบงาน",
    description: "สร้าง แก้ไข และดาวน์โหลดเอกสารประกอบการสอน",
    href: "/dashboard/documents",
    feature: "ai",
    group: "สมุดคะแนนและผู้ช่วย AI",
    icon: FileText,
    details: ["จัดทำเอกสารประกอบการสอน", "แก้ไขและจัดรูปแบบเอกสาร", "ดาวน์โหลดเอกสารเพื่อนำไปใช้"],
    samples: ["เอกสารการสอน", "ใบงาน", "ไฟล์ที่จัดเตรียมไว้"],
  },
];

const GROUPS: Tool["group"][] = [
  "ห้องเรียนและรายวิชา",
  "ข้อสอบและ QR",
  "สมุดคะแนนและผู้ช่วย AI",
];

const HERO_TABS = [
  { id: "qr", label: "ตรวจข้อสอบ QR", icon: ScanLine },
  { id: "forms", label: "Google Forms", icon: FileSpreadsheet },
  { id: "classroom", label: "ห้องเรียน", icon: Users },
  { id: "ai", label: "ผู้ช่วย AI", icon: Sparkles },
] as const;

type HeroTab = (typeof HERO_TABS)[number]["id"];

function SignInCta({ action, label, className }: {
  action: Props["signInAction"];
  label: string;
  className: string;
}) {
  return (
    <form action={action}>
      <button type="submit" className={className}>
        {label}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}

function WorkspaceAction({ signedIn, href, action, label, className }: {
  signedIn: boolean;
  href: string;
  action: Props["signInAction"];
  label: string;
  className: string;
}) {
  if (!signedIn) return <SignInCta action={action} label={label} className={className} />;
  return (
    <Link href={href} className={className}>
      {label}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

function StatusLabel({ feature, availability, signedIn }: {
  feature?: FeatureKey;
  availability: HomepageAvailability;
  signedIn: boolean;
}) {
  if (!feature) {
    return <span className="rounded-full border border-[#d6e8dc] bg-[#edf6ef] px-2.5 py-1 text-[10px] font-semibold text-[#286044]">{signedIn ? "พร้อมใช้งาน" : "เข้าสู่ระบบเพื่อเริ่ม"}</span>;
  }
  const state = availability[feature];
  if (state.status === "MAINTENANCE") {
    return <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">ปิดปรับปรุง</span>;
  }
  if (state.status === "UNAVAILABLE") {
    return <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">ยังไม่พร้อมใช้งาน</span>;
  }
  return <span className="rounded-full border border-[#d6e8dc] bg-[#edf6ef] px-2.5 py-1 text-[10px] font-semibold text-[#286044]">พร้อมใช้งาน</span>;
}

function HeroPreview({ activeTab, onTabChange }: {
  activeTab: HeroTab;
  onTabChange: (tab: HeroTab) => void;
}) {
  return (
    <div id="workspace-console" className="relative">
      <div className="absolute -right-2 -top-4 z-10 hidden items-center gap-2 rounded-full border border-[#c8dfce] bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#174b34] shadow-lg sm:flex">
        <span className="h-2 w-2 rounded-full bg-[#328454]" />
        ตัวอย่างหน้าจอระบบ
      </div>
      <div className="overflow-hidden rounded-[2rem] border border-[#c8dfce] bg-white shadow-[0_28px_70px_-35px_rgba(2,38,28,.35)]">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#02261c] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#569d82]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#2e7d61]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#b9d9cc]" />
            <span className="ml-1.5 text-xs font-semibold tracking-wide">ภาพรวมการทำงาน</span>
          </div>
          <span className="rounded-full border border-[#286044] bg-[#064e3b] px-3 py-1 font-mono text-[10px] text-[#dcece5]">ข้อมูลตัวอย่าง</span>
        </div>

        <div className="bg-white px-4 pt-4 sm:px-5">
          <div className="flex gap-1 overflow-x-auto rounded-full border border-[#d2e2da] bg-[#f1f6f3] p-1">
            {HERO_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-pressed={activeTab === id}
                className={"inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition " + (
                  activeTab === id ? "bg-[#064e3b] text-white shadow-sm" : "text-[#53685b] hover:bg-white hover:text-[#064e3b]"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-[330px] p-4 sm:p-5">
          {activeTab === "qr" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e2ebe4] bg-[#f7faf8] px-3.5 py-3">
                <div><p className="text-xs font-bold text-[#294734]">ผลตรวจข้อสอบตัวอย่าง</p><p className="mt-0.5 text-[11px] text-[#7a897e]">วิทยาศาสตร์พื้นฐาน · ม.4/1</p></div>
                <span className="rounded-full bg-[#e8f3ea] px-3 py-1 text-[10px] font-bold text-[#286044]">รอตรวจทาน</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[#064e3b] p-3 text-white"><p className="text-[10px] text-[#c7e0cf]">คะแนนตัวอย่าง</p><p className="mt-1 text-2xl font-extrabold tabular-nums">36/40</p></div>
                <div className="rounded-2xl border border-[#e2ebe4] bg-white p-3"><p className="text-[10px] text-[#7a897e]">ถูกต้อง</p><p className="mt-1 text-2xl font-extrabold text-[#286044] tabular-nums">36</p></div>
                <div className="rounded-2xl border border-[#e2ebe4] bg-white p-3"><p className="text-[10px] text-[#7a897e]">รอตรวจ</p><p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">1</p></div>
              </div>
              <div className="rounded-2xl border border-[#e2ebe4] p-3.5">
                <div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold text-[#294734]">ตัวอย่างรายการคำตอบ</span><span className="text-[10px] text-[#8a998d]">ข้อมูลสมมติ</span></div>
                {["ข้อ 01 · A", "ข้อ 02 · C", "ข้อ 03 · B", "ข้อ 04 · รอตรวจ"].map((item, index) => (
                  <div key={item} className="flex items-center justify-between border-t border-[#edf2ee] py-2 text-xs first:border-0">
                    <span className="text-[#53685b]">{item}</span>
                    <span className={"font-semibold " + (index === 3 ? "text-amber-700" : "text-[#286044]")}>{index === 3 ? "ตรวจทาน" : "ตรวจแล้ว"}</span>
                  </div>
                ))}
              </div>
              <p className="text-center text-[10px] text-[#89968c]">ภาพประกอบเพื่อแสดงแนวทางใช้งาน ไม่ใช่ผลคะแนนจริง</p>
            </div>
          )}

          {activeTab === "forms" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#e2ebe4] bg-[#f7faf8] p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f3ea] text-[#286044]"><FileSpreadsheet className="h-5 w-5" /></span>
                  <div><p className="text-sm font-bold text-[#294734]">Google Forms</p><p className="text-xs text-[#7a897e]">ตัวอย่างการจัดการคำตอบแยกตามห้อง</p></div>
                </div>
              </div>
              <div className="space-y-2">
                {[
                  ["ม.4/1 · แบบทดสอบบทที่ 1", "ตรวจคำตอบแล้ว"],
                  ["ม.4/2 · แบบทดสอบบทที่ 1", "รอประมวลผล"],
                  ["ม.4/3 · แบบทดสอบบทที่ 1", "ตรวจคำตอบแล้ว"],
                ].map(([name, status]) => (
                  <div key={name} className="flex items-center justify-between gap-3 rounded-xl border border-[#e5eee6] bg-white px-3.5 py-3">
                    <span className="text-xs font-semibold text-[#405b49]">{name}</span>
                    <span className="shrink-0 rounded-full bg-[#edf6ef] px-2.5 py-1 text-[10px] font-semibold text-[#286044]">{status}</span>
                  </div>
                ))}
              </div>
              <p className="text-center text-[10px] text-[#89968c]">ตัวอย่างหน้าจอ · ไม่ได้เชื่อมต่อบัญชี Google ในตัวอย่างนี้</p>
            </div>
          )}

          {activeTab === "classroom" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-[#e2ebe4] bg-[#f7faf8] p-4">
                <div><p className="text-sm font-bold text-[#294734]">ห้องเรียนตัวอย่าง</p><p className="mt-1 text-xs text-[#7a897e]">รายการจำลองเพื่อแสดงรูปแบบการจัดการ</p></div>
                <Users className="h-7 w-7 text-[#569d82]" />
              </div>
              {[
                ["ม.4/1", "รายชื่อนักเรียน", "38"],
                ["ม.4/2", "รายชื่อนักเรียน", "37"],
                ["ม.4/3", "รายชื่อนักเรียน", "36"],
              ].map(([room, label, count]) => (
                <div key={room} className="flex items-center gap-3 rounded-xl border border-[#e5eee6] bg-white px-3.5 py-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f3ea] text-xs font-extrabold text-[#286044]">{room.slice(-1)}</span>
                  <div className="min-w-0 flex-1"><p className="text-xs font-bold text-[#405b49]">ห้อง {room}</p><p className="text-[10px] text-[#89968c]">{label}</p></div>
                  <span className="font-mono text-sm font-bold text-[#286044]">{count} คน</span>
                </div>
              ))}
            </div>
          )}

          {activeTab === "ai" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#dce9de] bg-gradient-to-br from-[#f1f8f2] to-white p-4">
                <div className="flex items-center gap-2 text-[#286044]"><Sparkles className="h-4 w-4" /><span className="text-xs font-bold">ผู้ช่วย AI สำหรับครู</span></div>
                <p className="mt-3 text-sm font-semibold leading-6 text-[#294734]">“ช่วยร่างข้อสอบเรื่องระบบนิเวศ สำหรับนักเรียนระดับมัธยมศึกษา”</p>
                <div className="mt-3 rounded-xl border border-[#e2ebe4] bg-white p-3 text-xs leading-6 text-[#607466]">ร่างคำถามและตัวเลือกตามหัวข้อที่กำหนด พร้อมให้ครูตรวจสอบ แก้ไข และอนุมัติก่อนนำไปใช้</div>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#e5eee6] bg-white px-3.5 py-3">
                <span className="text-xs font-semibold text-[#405b49]">สถานะเนื้อหา</span>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">รอครูตรวจทาน</span>
              </div>
              <p className="text-center text-[10px] text-[#89968c]">ข้อความตัวอย่าง ไม่ได้ส่งคำขอไปยัง AI จริง</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


function ThemeControl() {
  const [darkMode, setDarkMode] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const longPressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);

  useEffect(() => {
    let savedTheme: string | null = null;
    let savedBrightness = 100;
    try {
      savedTheme = window.localStorage.getItem("ngankhongkhru-theme");
      const rawBrightness = Number(window.localStorage.getItem("ngankhongkhru-brightness"));
      if (Number.isFinite(rawBrightness) && rawBrightness >= 50 && rawBrightness <= 115) {
        savedBrightness = rawBrightness;
      }
    } catch {
      // Storage can be unavailable in private browsing contexts.
    }
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    const initialDark = savedTheme ? savedTheme === "dark" : prefersDark;
    setDarkMode(initialDark);
    setBrightness(savedBrightness);
    document.documentElement.classList.toggle("dark", initialDark);
    document.documentElement.style.setProperty("--homepage-brightness", String(Math.max(1, savedBrightness) / 100));
  }, []);

  const setWebBrightness = (value: number) => {
    const next = Math.min(115, Math.max(50, Math.round(value)));
    setBrightness(next);
    document.documentElement.style.setProperty("--homepage-brightness", String(Math.max(100, next) / 100));
    try {
      window.localStorage.setItem("ngankhongkhru-brightness", String(next));
    } catch {
      // Keep the current session preference when storage is unavailable.
    }
  };

  const toggleTheme = () => {
    const nextDark = !darkMode;
    const apply = () => {
      setDarkMode(nextDark);
      document.documentElement.classList.toggle("dark", nextDark);
      try {
        window.localStorage.setItem("ngankhongkhru-theme", nextDark ? "dark" : "light");
      } catch {
        // Theme still works for the current session.
      }
    };

    const button = document.getElementById("homepage-theme-toggle");
    const rect = button?.getBoundingClientRect();
    if (rect && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const ring = document.createElement("div");
      ring.className = "theme-shockwave-ring";
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      ring.style.width = `${radius * 2}px`;
      ring.style.height = `${radius * 2}px`;
      document.body.appendChild(ring);
      window.setTimeout(() => ring.remove(), 820);
    }

    if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
    setPopoverOpen(false);
  };

  return (
    <>
      <div
        className="relative z-[60] shrink-0"
        onMouseEnter={() => setPopoverOpen(true)}
        onMouseLeave={() => setPopoverOpen(false)}
      >
        <button
          id="homepage-theme-toggle"
          type="button"
          aria-label="สลับโหมดมืด/สว่าง หรือกดค้างเพื่อปรับความสว่าง"
          aria-expanded={popoverOpen}
          title="คลิกเพื่อสลับโหมดมืด/สว่าง · กดค้างเพื่อปรับความสว่าง"
          className="theme-toggle-button inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 font-mono text-[11px] font-semibold tabular-nums transition"
          onPointerDown={() => {
            longPressed.current = false;
            if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
            longPressTimer.current = window.setTimeout(() => {
              longPressed.current = true;
              setPopoverOpen(true);
            }, 260);
          }}
          onPointerUp={() => {
            if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
          }}
          onPointerCancel={() => {
            if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
          }}
          onClick={() => {
            if (longPressed.current) {
              longPressed.current = false;
              return;
            }
            toggleTheme();
          }}
        >
          {darkMode ? <Moon className="h-4 w-4 text-emerald-300" aria-hidden="true" /> : <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />}
          <span>{brightness}%</span>
        </button>

        <div
          id="brightnessPopover"
          role="dialog"
          aria-label="แถบปรับความสว่างหน้าเว็บ"
          className={"theme-brightness-popover absolute right-0 mt-2.5 w-64 rounded-3xl border p-4 shadow-2xl backdrop-blur-2xl " + (popoverOpen ? "is-open" : "")}
          onMouseEnter={() => setPopoverOpen(true)}
          onMouseLeave={() => setPopoverOpen(false)}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-bold">ความสว่างหน้าเว็บ</span>
            <span className="rounded-full px-2 py-0.5 font-mono text-xs font-bold tabular-nums">{brightness}%</span>
          </div>
          <input
            type="range"
            min="50"
            max="115"
            step="1"
            value={brightness}
            aria-label="ระดับความสว่างหน้าเว็บ"
            onChange={(event) => setWebBrightness(Number(event.target.value))}
            className="brightness-range w-full"
            style={{
              background: `linear-gradient(to right, ${darkMode ? "#34D399" : "#064E3B"} 0%, ${darkMode ? "#34D399" : "#064E3B"} ${((brightness - 50) / 65) * 100}%, ${darkMode ? "#05261D" : "#DCECE5"} ${((brightness - 50) / 65) * 100}%, ${darkMode ? "#05261D" : "#DCECE5"} 100%)`,
            }}
          />
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {[60, 80, 100, 115].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setWebBrightness(preset)}
                className={"rounded-full py-1 font-mono text-[10px] transition " + (brightness === preset ? "bg-[#064e3b] font-semibold text-white" : "theme-brightness-preset")}
              >
                {preset}%
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-center text-[10px]">คลิกเพื่อสลับโหมด · กดค้างหรือชี้เมาส์เพื่อปรับแสง</p>
        </div>
      </div>
      {brightness < 100 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[45]"
          style={{ backgroundColor: "#000403", opacity: ((100 - brightness) / 50) * 0.68 }}
        />
      )}
      <style jsx global>{`
        html.dark body { background: #010D0A; color: #E2F5EE; }
        .homepage-root { filter: brightness(var(--homepage-brightness, 1)); transition: filter .24s cubic-bezier(.22,1,.36,1), background-color .24s ease, color .24s ease; }
        html.dark .homepage-root { background: #010D0A !important; color: #E2F5EE !important; }
        html.dark .homepage-root [class~="bg-white"],
        html.dark .homepage-root [class*="bg-[#f"],
        html.dark .homepage-root [class*="bg-[#e"],
        html.dark .homepage-root [class*="bg-[#d"],
        html.dark .homepage-root [class*="bg-[#c"],
        html.dark .homepage-root [class*="bg-slate-50"],
        html.dark .homepage-root [class*="bg-slate-100"] {
          background-color: #041712 !important;
          background-image: none !important;
        }
        html.dark .homepage-root [class*="text-[#"],
        html.dark .homepage-root [class*="text-slate-"],
        html.dark .homepage-root [class*="text-gray-"] { color: #D8EDE4 !important; }
        html.dark .homepage-root [class*="border-[#"],
        html.dark .homepage-root [class*="border-slate-"] { border-color: rgba(14,81,59,.72) !important; }
        html.dark .homepage-root input,
        html.dark .homepage-root select,
        html.dark .homepage-root textarea {
          color: #E2F5EE !important;
          background-color: #020C09 !important;
          border-color: #0E513B !important;
        }
        html.dark .homepage-root footer { background: #010A08 !important; border-color: rgba(6,78,59,.7) !important; }
        html.dark .homepage-root .theme-toggle-button {
          color: #D1FAE5; background: #041C15; border: 1px solid rgba(14,81,59,.8);
        }
        .theme-toggle-button { color: #064E3B; background: #F1F6F3; border: 1px solid #D2E2DA; }
        .theme-brightness-popover {
          z-index: 70; opacity: 0; visibility: hidden; transform: translateY(8px) scale(.96);
          color: #0F172A; background: rgba(255,255,255,.96); border-color: rgba(226,232,240,.95);
          transition: opacity .22s ease, transform .28s cubic-bezier(.34,1.36,.5,1), visibility 0s .22s;
        }
        .theme-brightness-popover.is-open { opacity: 1; visibility: visible; transform: translateY(0) scale(1); transition-delay: 0s; }
        html.dark .theme-brightness-popover { color: #E2F5EE; background: rgba(2,20,15,.97); border-color: rgba(14,81,59,.75); }
        .theme-brightness-popover > div:first-child > span:last-child { background: #F0F7F4; color: #064E3B; }
        html.dark .theme-brightness-popover > div:first-child > span:last-child { background: #02261C; color: #A7F3D0; }
        .theme-brightness-popover p { color: #64748B; }
        html.dark .theme-brightness-popover p { color: rgba(167,243,208,.7); }
        .theme-brightness-preset { color: #475569; background: #F1F6F3; }
        .theme-brightness-preset:hover { background: #DCECE5; }
        html.dark .theme-brightness-preset { color: #A7F3D0; background: #06211A; }
        html.dark .theme-brightness-preset:hover { background: #064E3B; }
        .brightness-range { appearance: none; height: 6px; border-radius: 9999px; outline: none; cursor: pointer; }
        .brightness-range::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; border-radius: 9999px; background: #064E3B; border: 2.5px solid #fff; box-shadow: 0 2px 8px rgba(2,38,28,.35); }
        html.dark .brightness-range::-webkit-slider-thumb { background: #34D399; border-color: #02261C; box-shadow: 0 0 12px rgba(52,211,153,.55); }
        .theme-shockwave-ring {
          position: fixed; pointer-events: none; z-index: 10000; border-radius: 9999px; border: 2.5px solid #34D399;
          box-shadow: 0 0 36px rgba(52,211,153,.65), inset 0 0 24px rgba(52,211,153,.35);
          transform: translate(-50%,-50%) scale(.15); animation: themeShockwave .78s cubic-bezier(.22,1,.36,1) forwards;
        }
        @keyframes themeShockwave { 0% { transform: translate(-50%,-50%) scale(.15); opacity:.9; } 70% { opacity:.45; } 100% { transform: translate(-50%,-50%) scale(1); opacity:0; } }
        ::view-transition-old(root), ::view-transition-new(root) { animation:none; mix-blend-mode:normal; }
        ::view-transition-new(root) { z-index:9999; }
        @media (prefers-reduced-motion: reduce) {
          .homepage-root, .theme-brightness-popover, .theme-shockwave-ring { transition:none !important; animation:none !important; }
        }
      `}</style>
    </>
  );
}

export function HomepageWorkspace({
  signedIn,
  availability,
  signInAction,
  signOutSlot,
  ownerPanel,
}: Props) {
  const [activeTab, setActiveTab] = useState<HeroTab>("qr");
  const [category, setCategory] = useState<"all" | Tool["group"]>("all");
  const [query, setQuery] = useState("");
  const [openTool, setOpenTool] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const filteredTools = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("th-TH");
    return TOOLS.filter((tool) => {
      const matchesCategory = category === "all" || tool.group === category;
      const matchesQuery = !normalized || [tool.title, tool.description, ...tool.details].some((value) => value.toLocaleLowerCase("th-TH").includes(normalized));
      return matchesCategory && matchesQuery;
    });
  }, [category, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("tools")?.scrollIntoView({ behavior: "smooth" });
        window.setTimeout(() => searchRef.current?.focus(), 250);
      }
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setOpenTool(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const categoryCounts = {
    all: TOOLS.length,
    "ห้องเรียนและรายวิชา": TOOLS.filter((tool) => tool.group === "ห้องเรียนและรายวิชา").length,
    "ข้อสอบและ QR": TOOLS.filter((tool) => tool.group === "ข้อสอบและ QR").length,
    "สมุดคะแนนและผู้ช่วย AI": TOOLS.filter((tool) => tool.group === "สมุดคะแนนและผู้ช่วย AI").length,
  };

  return (
    <main id="top" className="homepage-root min-h-screen overflow-x-hidden bg-white text-[#20382a] selection:bg-[#dcece5] selection:text-[#04392b]" style={{ backgroundColor: "#ffffff" }}>
      <header className="sticky top-12 z-40 border-b border-[#e2e8e5]/90 bg-white/90 shadow-[0_8px_28px_-26px_rgba(2,38,28,.4)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-[68px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:min-h-[74px] lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="งานของครู หน้าแรก">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#16654b] via-[#064e3b] to-[#02261c] text-white shadow-md shadow-[#02261c]/20 ring-1 ring-inset ring-white/15 sm:h-11 sm:w-11">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-base font-extrabold leading-tight tracking-tight text-[#20382a] sm:text-lg">งานของครู</span>
              <span className="mt-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#16654b]">ngankhongkhru</span>
            </span>
          </Link>

          <ThemeControl />

          <nav className="hidden items-center gap-1 rounded-full border border-[#d2e2da] bg-[#f1f6f3] p-1.5 lg:flex" aria-label="เมนูหลัก">
            <Link href="#top" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#064e3b] shadow-sm">หน้าแรก</Link>
            <Link href="#workflow" className="rounded-full px-4 py-2 text-sm font-medium text-[#607466] transition hover:bg-white/70 hover:text-[#064e3b]">วิธีใช้งาน</Link>
            <Link href="/student" className="rounded-full px-4 py-2 text-sm font-medium text-[#607466] transition hover:bg-white/70 hover:text-[#064e3b]">พื้นที่นักเรียน</Link>
            <Link href="#privacy" className="rounded-full px-4 py-2 text-sm font-medium text-[#607466] transition hover:bg-white/70 hover:text-[#064e3b]">ความเป็นส่วนตัว</Link>
          </nav>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <button type="button" onClick={() => { document.getElementById("tools")?.scrollIntoView({ behavior: "smooth" }); window.setTimeout(() => searchRef.current?.focus(), 250); }} title="ค้นหาเครื่องมือด่วน (Ctrl+K)" className="inline-flex items-center gap-2 rounded-full border border-[#d2e2da] bg-[#f1f6f3] px-3.5 py-2.5 text-xs font-medium text-[#607466] transition hover:bg-[#dcece5] hover:text-[#064e3b]">
              <Search className="h-3.5 w-3.5 text-[#16654b]" />
              <span className="hidden xl:inline">ค้นหาด่วน</span>
              <kbd className="rounded-full border border-[#e2e8e5] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#718477]">Ctrl K</kbd>
            </button>
            {signedIn ? (
              <>{signOutSlot}</>
            ) : (
              <SignInCta action={signInAction} label="เข้าสู่ระบบ" className="inline-flex items-center gap-2 rounded-full border border-[#d2e2da] bg-white px-5 py-2.5 text-sm font-semibold text-[#064e3b] transition hover:border-[#8ab99a] hover:bg-[#f0f7f4]" />
            )}
            {!signedIn && (
              <SignInCta action={signInAction} label="เริ่มใช้งาน" className="inline-flex items-center gap-2 rounded-full bg-[#064e3b] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#02261c]/20 transition hover:bg-[#04392b]" />
            )}
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            {!signedIn && (
              <SignInCta action={signInAction} label="เข้าสู่ระบบ" className="inline-flex items-center gap-2 rounded-full bg-[#064e3b] px-3.5 py-2 text-xs font-semibold text-white" />
            )}
            <button type="button" onClick={() => setMobileMenuOpen((value) => !value)} aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? "ปิดเมนูนำทาง" : "เปิดเมนูนำทาง"} className="rounded-full border border-[#d2e2da] p-2.5 text-[#405b49] hover:bg-[#f1f6f3]">
              {mobileMenuOpen ? <span className="block text-lg leading-none">×</span> : <span className="block text-lg leading-none">☰</span>}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="border-t border-[#e2e8e5] bg-white px-4 py-3 shadow-xl lg:hidden" aria-label="เมนูมือถือ">
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {[
                ["หน้าแรก", "#top"],
                ["วิธีใช้งาน", "#workflow"],
                ["เครื่องมือในระบบ", "#tools"],
                ["พื้นที่นักเรียน", "/student"],
                ["ความเป็นส่วนตัว", "#privacy"],
              ].map(([label, href]) => (
                <Link key={href} href={href} onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-4 py-3 text-sm font-medium text-[#405b49] hover:bg-[#f1f6f3]">{label}</Link>
              ))}
              {signedIn && <div className="px-3 py-2">{signOutSlot}</div>}
            </div>
          </nav>
        )}
      </header>

      <section className="relative isolate overflow-hidden border-b border-[#e2e8e5] bg-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f0f7f4]/70 via-white/40 to-white" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-36 h-[560px] w-[560px] rounded-full bg-[#dcece5]/70 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-44 -left-28 h-[420px] w-[420px] rounded-full bg-[#f0f7f4] blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[#b9d9cc] bg-white px-4 py-1.5 text-xs font-semibold text-[#064e3b] shadow-sm">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#064e3b] text-white"><GraduationCap className="h-3 w-3" /></span>
                <span>พื้นที่ทำงานสำหรับคุณครู</span>
                <span className="text-[#cbd5e1]">|</span>
                <span className="font-mono text-[10px] tracking-wide">WORKSPACE</span>
              </div>
              <div>
                <h1 className="text-3xl font-extrabold leading-[1.25] tracking-tight text-[#0f172a] sm:text-4xl lg:text-[46px]">
                  จัดการงานของครู
                  <span className="relative mt-1 block text-[#064e3b]">ให้ง่าย รวดเร็ว และเป็นระบบ</span>
                </h1>
              </div>
              <p className="max-w-xl text-base leading-8 text-[#607466] sm:text-lg">
                จัดการห้องเรียนและข้อสอบ สร้างกระดาษคำตอบพร้อม QR ตรวจคะแนน และดูรายงานในหน้าจัดการข้อสอบ พร้อมผู้ช่วย AI สำหรับงานสอน
              </p>
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                <WorkspaceAction signedIn={signedIn} href="#tools" action={signInAction} label={signedIn ? "เริ่มใช้งาน" : "เริ่มใช้งาน"} className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-[#064e3b] px-7 py-3.5 text-base font-semibold text-white shadow-md shadow-[#02261c]/20 transition hover:-translate-y-0.5 hover:bg-[#04392b]" />
                <Link href="#tools" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#cbd5e1] bg-white px-7 py-3.5 text-base font-semibold text-[#064e3b] transition hover:border-[#8ab99a] hover:bg-[#f0f7f4]">
                  <FolderOpen className="h-4 w-4" />ดูเครื่องมือทั้งหมด
                </Link>
              </div>
              <div className="grid gap-3 border-t border-[#e2e8e5] pt-5 text-sm text-[#526b58] sm:grid-cols-2">
                <div className="flex items-center gap-2.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#064e3b] text-white"><CheckCircle2 className="h-3.5 w-3.5" /></span><span className="font-medium text-[#294734]">ครูตรวจทานผลได้ก่อนยืนยัน</span></div>
                <div className="flex items-center gap-2.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#064e3b] text-white"><ShieldCheck className="h-3.5 w-3.5" /></span><span className="font-medium text-[#294734]">ออกแบบโดยคำนึงถึงความเป็นส่วนตัว</span></div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroPreview activeTab={activeTab} onTabChange={setActiveTab} />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        {ownerPanel}

        <section id="workflow" aria-labelledby="workflow-title" className="scroll-mt-28 space-y-8">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#16654b]">HOW IT WORKS</p>
            <h2 id="workflow-title" className="text-2xl font-extrabold tracking-tight text-[#183d2b] sm:text-3xl">จากกระดาษคำตอบ สู่ผลคะแนนที่พร้อมใช้งาน</h2>
            <p className="text-sm leading-7 text-[#66796b]">เครื่องมือที่ช่วยลดขั้นตอนงานตรวจข้อสอบและจัดการข้อมูลห้องเรียน เชื่อมต่อทุกขั้นตอนตั้งแต่สร้างใบคำตอบจนถึงสรุปลงสมุดคะแนน</p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              { title: "สร้างกระดาษคำตอบ", description: "เลือกห้องเรียนและข้อสอบ แล้วสร้างใบคำตอบพร้อม QR สำหรับนักเรียน ระบบช่วยจัดเตรียมเอกสารสำหรับพิมพ์", icon: FileCheck2, number: "01" },
              { title: "สแกนและตรวจทาน", description: "ตรวจคำตอบและคะแนน พร้อมแสดงรายการที่ควรตรวจสอบ เพื่อให้ครูทบทวนก่อนยืนยันผล", icon: ScanLine, number: "02" },
              { title: "ดูผลและจัดการคะแนน", description: "ติดตามผลสอบและจัดการคะแนนต่อในสมุดคะแนนออนไลน์ โดยไม่ต้องกรอกข้อมูลซ้ำซ้อน", icon: BarChart3, number: "03" },
            ].map(({ title, description, icon: Icon, number }) => (
              <article key={number} className="rounded-3xl border border-[#dfeae1] bg-white p-6 shadow-[0_12px_40px_-32px_rgba(23,75,52,.5)] transition hover:-translate-y-1 hover:border-[#b8d5be] hover:shadow-[0_18px_45px_-30px_rgba(23,75,52,.45)] sm:p-7">
                <div className="mb-5 flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf3ec] text-[#286044]"><Icon className="h-6 w-6" /></span>
                  <span className="font-mono text-xs font-bold tracking-widest text-[#84a58b]">{number}</span>
                </div>
                <h3 className="text-base font-bold text-[#244532]">{title}</h3>
                <p className="mt-2 text-sm leading-7 text-[#6b7c70]">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="tools" aria-labelledby="tools-title" className="scroll-mt-28 space-y-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#16654b]">TEACHER WORKSPACE</p>
              <h2 id="tools-title" className="text-2xl font-extrabold tracking-tight text-[#183d2b] sm:text-3xl">เครื่องมือในระบบ</h2>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-[#66796b]">เลือกเครื่องมือให้ตรงกับงาน แล้วเปิดใช้งานในพื้นที่ทำงานของคุณครู</p>
            </div>
            <span className="w-fit rounded-full border border-[#d6e8dc] bg-[#f0f7f4] px-3.5 py-1.5 text-xs font-bold text-[#286044]">{TOOLS.length} เครื่องมือ</span>
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {([
                ["all", "ทั้งหมด", categoryCounts.all],
                ["ห้องเรียนและรายวิชา", "ห้องเรียนและรายวิชา", categoryCounts["ห้องเรียนและรายวิชา"]],
                ["ข้อสอบและ QR", "ข้อสอบและ QR", categoryCounts["ข้อสอบและ QR"]],
                ["สมุดคะแนนและผู้ช่วย AI", "สมุดคะแนนและผู้ช่วย AI", categoryCounts["สมุดคะแนนและผู้ช่วย AI"]],
              ] as const).map(([id, label, count]) => (
                <button key={id} type="button" onClick={() => setCategory(id)} aria-pressed={category === id} className={"shrink-0 rounded-full px-4 py-2.5 text-xs font-semibold transition " + (category === id ? "bg-[#064e3b] text-white shadow-sm" : "border border-[#d2e2da] bg-[#f1f6f3] text-[#53685b] hover:bg-[#dcece5]")}>
                  {label} ({count})
                </button>
              ))}
            </div>
            <label className="relative block w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#89968c]" />
              <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="ค้นหาเครื่องมือ เช่น QR, สมุดคะแนน, AI..." aria-label="ค้นหาเครื่องมือในระบบ" className="min-h-11 w-full rounded-full border border-[#d2e2da] bg-[#f7faf8] py-2.5 pl-11 pr-4 text-sm text-[#294734] outline-none transition placeholder:text-[#9aa79d] focus:border-[#569d82] focus:bg-white focus:ring-2 focus:ring-[#b9d9cc]/60" />
            </label>
          </div>

          {filteredTools.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#cbdccf] bg-[#f7faf8] px-6 py-12 text-center">
              <Search className="mx-auto h-8 w-8 text-[#8ab99a]" />
              <p className="mt-3 text-sm font-bold text-[#294734]">ไม่พบเครื่องมือที่ตรงกับคำค้นหา</p>
              <p className="mt-1 text-xs text-[#7a897e]">ลองค้นหาด้วยคำอื่น หรือแสดงเครื่องมือทั้งหมด</p>
              <button type="button" onClick={() => { setQuery(""); setCategory("all"); }} className="mt-4 rounded-full bg-[#064e3b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#04392b]">แสดงเครื่องมือทั้งหมด</button>
            </div>
          ) : (
            <div className="space-y-9">
              {GROUPS.filter((group) => filteredTools.some((tool) => tool.group === group)).map((group) => (
                <section key={group} aria-label={group} className="space-y-4">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#526b58]"><span className="h-1.5 w-1.5 rounded-full bg-[#55a36d]" />{group}</h3>
                  <div className="grid auto-rows-fr gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredTools.filter((tool) => tool.group === group).map((tool) => {
                      const Icon = tool.icon;
                      const isOpen = openTool === tool.id;
                      const featureState = tool.feature ? availability[tool.feature] : null;
                      return (
                        <article key={tool.id} className={"group relative flex h-full flex-col overflow-hidden rounded-[1.7rem] border bg-gradient-to-b from-white to-[#f9fcfa] p-5 shadow-[0_12px_32px_-25px_rgba(2,38,28,.45)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-24px_rgba(6,78,59,.28)] sm:p-6 " + (isOpen ? "border-[#8ab99a] ring-1 ring-[#dcece5]" : "border-[#dfeae1] hover:border-[#b9d9cc]")}>
                          <div aria-hidden="true" className="pointer-events-none absolute -right-7 -top-8 h-28 w-28 rounded-full bg-[#e7f2e9] blur-2xl transition group-hover:bg-[#dcece5]" />
                          <div className="relative flex items-start justify-between gap-3">
                            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf3ec] text-[#286044] transition group-hover:bg-[#dcece5]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                            <StatusLabel feature={tool.feature} availability={availability} signedIn={signedIn} />
                          </div>
                          <h4 className="relative mt-5 text-base font-bold text-[#244532]">{tool.title}</h4>
                          <p className="relative mt-2 min-h-[3.5rem] text-sm leading-6 text-[#6b7c70]">{tool.description}</p>
                          {featureState && featureState.status !== "AVAILABLE" && (
                            <p className="relative mt-2 text-xs leading-5 text-amber-800">
                              {featureState.reason || (featureState.status === "MAINTENANCE" ? "ระบบกำลังปิดปรับปรุง" : "ฟีเจอร์นี้ยังไม่พร้อมใช้งาน")}
                              {featureState.untilAt ? " · กำหนดเปิด " + new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }).format(new Date(featureState.untilAt)) : ""}
                            </p>
                          )}
                          <div className="relative mt-5 flex items-center justify-between border-t border-[#edf3ee] pt-4">
                            <button type="button" onClick={() => setOpenTool(isOpen ? null : tool.id)} aria-expanded={isOpen} className="inline-flex items-center gap-2 text-sm font-bold text-[#286044] hover:text-[#04392b]">
                              {isOpen ? "ย่อรายละเอียด" : "ดูรายละเอียด"}
                              <ChevronDown className={"h-4 w-4 transition-transform " + (isOpen ? "rotate-180" : "")} />
                            </button>
                            <WorkspaceAction signedIn={signedIn} href={tool.href} action={signInAction} label={signedIn ? "เปิดเครื่องมือ" : "เข้าสู่ระบบ"} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#286044] transition hover:text-[#04392b]" />
                          </div>
                          {isOpen && (
                            <div className="relative mt-4 space-y-3 border-t border-[#edf3ee] pt-4">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#829286]">สิ่งที่จัดการได้</p>
                              <ul className="space-y-2">
                                {tool.details.map((detail) => <li key={detail} className="flex gap-2 text-xs leading-5 text-[#53685b]"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#569d82]" />{detail}</li>)}
                              </ul>
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {tool.samples.map((sample) => <span key={sample} className="rounded-full border border-[#dce9de] bg-white px-2.5 py-1 text-[10px] font-medium text-[#607466]">{sample}</span>)}
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </section>

        <section id="privacy" aria-labelledby="privacy-title" className="relative scroll-mt-28 overflow-hidden rounded-[2rem] border border-[#d3e5d6] bg-[#eaf4ec] p-7 sm:rounded-[2.5rem] sm:p-10 lg:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#bfe2c7]/70 blur-3xl" />
          <div className="relative grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#c6dfcb] bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-[#286044]"><LockKeyhole className="h-3.5 w-3.5" />ความเป็นส่วนตัวและความปลอดภัย</div>
              <h2 id="privacy-title" className="text-2xl font-extrabold leading-tight text-[#183d2b] sm:text-3xl">ข้อมูลของแต่ละบัญชีแยกจากกัน</h2>
              <p className="max-w-2xl text-sm leading-7 text-[#5c7162]">ระบบตรวจสอบสิทธิ์ที่ฝั่งเซิร์ฟเวอร์ และออกแบบให้ครูตรวจทานผลก่อนยืนยันการบันทึก</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#526b58]">
                <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#328454]" />แยกข้อมูลตามบัญชีผู้ใช้</span>
                <span className="inline-flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-[#328454]" />คำนึงถึงความเป็นส่วนตัว</span>
              </div>
            </div>
            <div className="lg:col-span-4 lg:flex lg:justify-end">
              <WorkspaceAction signedIn={signedIn} href="#tools" action={signInAction} label={signedIn ? "ไปยังเครื่องมือ" : "เข้าสู่ระบบเพื่อเริ่ม"} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#064e3b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#04392b]" />
            </div>
          </div>
        </section>
      </div>

      <footer className="border-t border-[#deeadf] bg-white px-4 py-8 text-center text-xs text-[#6b7c70]">
        <p className="font-extrabold text-[#244532]">งานของครู · ngankhongkhru</p>
        <p className="mt-1">เครื่องมือช่วยจัดการงานสอน ห้องเรียน และข้อสอบ</p>
        <Link href="/student" className="mt-3 inline-block font-semibold text-[#286044] hover:underline">พื้นที่นักเรียน</Link>
      </footer>
    </main>
  );
}
