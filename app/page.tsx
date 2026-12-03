import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { SignInButton, SignOutButton } from "@/components/auth-buttons";
import { SystemGuardianPanel } from "@/components/system-guardian-panel";
import { SiteAnnouncementBanner } from "@/components/site-announcement-banner";
import { isSystemOwner } from "@/lib/system-guardian";
import { getFeatureAvailabilitySnapshot, type FeatureKey } from "@/lib/feature-availability";

type ToolCard = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  feature?: FeatureKey;
  group: "ห้องเรียน" | "ข้อสอบและคะแนน" | "เครื่องมือช่วยสอน";
  highlight?: boolean;
};

const tools: ToolCard[] = [
  { title: "ห้องเรียนและนักเรียน", description: "สร้างห้อง นำเข้ารายชื่อ และค้นหาข้อมูลนักเรียน", href: "/dashboard/classes", icon: Users, group: "ห้องเรียน" },
  { title: "เช็กชื่อเข้าเรียน", description: "บันทึกการมาเรียนย้อนหลังและดูสถานะรายห้อง", href: "/dashboard/attendance", feature: "attendance", icon: CheckCircle2, group: "ห้องเรียน" },
  { title: "มอบหมายและติดตามงาน", description: "สร้างใบงาน มอบหมาย และติดตามการส่งงานของนักเรียน", href: "/dashboard/assignments", feature: "assignments", icon: ClipboardList, group: "เครื่องมือช่วยสอน" },
  { title: "รายวิชาที่สอน", description: "แยกรายวิชาและห้องเรียนที่รับผิดชอบ", href: "/dashboard/subjects", icon: BookOpen, group: "ห้องเรียน" },
  { title: "จัดการข้อสอบ", description: "สร้างข้อสอบ กำหนดเฉลย และติดตามผลตรวจ", href: "/dashboard/exams", feature: "exams", icon: FileCheck2, group: "ข้อสอบและคะแนน" },
  { title: "ตรวจข้อสอบด้วย QR", description: "สแกนคำตอบ คำนวณคะแนน และตรวจทานก่อนยืนยัน", href: "/dashboard/scan", feature: "answer_sheet", icon: ScanLine, group: "ข้อสอบและคะแนน" },
  { title: "กระดาษคำตอบ", description: "สร้าง QR และพิมพ์กระดาษคำตอบสำหรับห้องเรียน", href: "/dashboard/answer-sheet", feature: "answer_sheet", icon: FileCheck2, group: "ข้อสอบและคะแนน" },
  { title: "สมุดคะแนนออนไลน์", description: "รวมคะแนนงานและข้อสอบ แยกตามห้องและรายวิชา", href: "/dashboard/gradebook", feature: "gradebook", icon: BarChart3, group: "ข้อสอบและคะแนน" },
  { title: "Google Forms", description: "จัดการแบบทดสอบออนไลน์และนำคะแนนเข้าเกรดบุ๊ก", href: "/dashboard/google-forms", feature: "ai", icon: FileSpreadsheet, group: "ข้อสอบและคะแนน" },
  { title: "ผู้ช่วย AI สำหรับครู", description: "ถามตอบ วางแผนการสอน และช่วยร่างใบงาน", href: "/dashboard/ai", feature: "ai", icon: Sparkles, group: "เครื่องมือช่วยสอน", highlight: true },
  { title: "เอกสารและใบงาน", description: "สร้าง แก้ไข และดาวน์โหลดเอกสารประกอบการสอน", href: "/dashboard/documents", feature: "ai", icon: ClipboardList, group: "เครื่องมือช่วยสอน" },
];

const workflow = [
  { title: "จัดข้อมูลห้องเรียน", description: "เพิ่มห้องและรายชื่อนักเรียน เพื่อใช้กับเครื่องมืออื่นต่อได้", icon: Users },
  { title: "ทำงานสอนและข้อสอบ", description: "เลือกเครื่องมือที่ต้องการ แล้วทำงานต่อในหน้าระบบของแต่ละส่วน", icon: BookOpen },
  { title: "ติดตามผลและคะแนน", description: "ตรวจทานผลคะแนนและดูข้อมูลรวมในสมุดคะแนนออนไลน์", icon: BarChart3 },
] as const;

function WorkspaceLink({
  signedIn,
  href,
  className,
  children,
}: {
  signedIn: boolean;
  href: string;
  className: string;
  children: ReactNode;
}) {
  if (!signedIn) {
    return (
      <SignInButton
        className={className}
        label={typeof children === "string" ? children : undefined}
        {...(typeof children === "string" ? {} : { children })}
      />
    );
  }

  return <Link href={href} className={className}>{children}</Link>;
}

function FeatureStatus({ feature, signedIn, availability }: {
  feature?: FeatureKey;
  signedIn: boolean;
  availability: Awaited<ReturnType<typeof getFeatureAvailabilitySnapshot>>;
}) {
  if (!feature) {
    return <span className="rounded-full border border-[#d6e8dc] bg-[#edf6ef] px-2.5 py-1 text-[10px] font-semibold text-[#286044]">{signedIn ? "พร้อมใช้งาน" : "เข้าสู่ระบบเพื่อเริ่ม"}</span>;
  }
  const status = availability[feature].status;
  const unavailable = status === "UNAVAILABLE";
  const maintenance = status === "MAINTENANCE";
  return (
    <span className={"rounded-full border px-2.5 py-1 text-[10px] font-semibold " + (maintenance ? "border-amber-200 bg-amber-50 text-amber-800" : unavailable ? "border-slate-200 bg-slate-100 text-slate-700" : "border-[#d6e8dc] bg-[#edf6ef] text-[#286044]")}>
      {maintenance ? "ปิดปรับปรุง" : unavailable ? "ยังไม่พร้อมใช้งาน" : "พร้อมใช้งาน"}
    </span>
  );
}

export default async function HomePage() {
  const session = await auth();
  const signedIn = Boolean(session?.user?.id);
  const systemOwner = signedIn ? await isSystemOwner() : false;
  const availability = await getFeatureAvailabilitySnapshot();
  const groups: ToolCard["group"][] = ["ห้องเรียน", "ข้อสอบและคะแนน", "เครื่องมือช่วยสอน"];

  return (
    <main className="min-h-screen bg-[#f5f8f5] text-[#20382a]">
      <SiteAnnouncementBanner />
      <div className="sticky top-12 z-40 px-3 pt-3 sm:px-6">
        <header className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 rounded-2xl border border-[#e0eae1] bg-white/95 px-4 shadow-[0_8px_30px_-20px_rgba(24,55,35,0.35)] backdrop-blur-xl sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="งานของครู หน้าแรก">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#174b34] text-white shadow-[0_8px_22px_-10px_rgba(23,75,52,0.75)]">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-extrabold tracking-tight text-[#20382a]">งานของครู</span>
              <span className="hidden text-[10px] font-medium tracking-wide text-[#718477] sm:block">NGANKHONGKHRU</span>
            </span>
          </Link>
          <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 lg:flex">
            <Link href="#tools" className="rounded-xl px-3 py-2 text-xs font-semibold text-[#526b58] transition hover:bg-[#f0f6f1] hover:text-[#174b34]">เครื่องมือ</Link>
            <Link href="#workflow" className="rounded-xl px-3 py-2 text-xs font-semibold text-[#526b58] transition hover:bg-[#f0f6f1] hover:text-[#174b34]">วิธีใช้งาน</Link>
            <Link href="/student" className="rounded-xl px-3 py-2 text-xs font-semibold text-[#526b58] transition hover:bg-[#f0f6f1] hover:text-[#174b34]">พื้นที่นักเรียน</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <WorkspaceLink signedIn={signedIn} href="#tools" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#174b34] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#103b28] sm:px-5">
              {signedIn ? "เข้าใช้งาน" : "เข้าสู่ระบบ"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </WorkspaceLink>
            {signedIn && <SignOutButton />}
          </div>
        </header>
      </div>

      <div className="mx-auto max-w-7xl space-y-20 px-4 pb-14 pt-7 sm:px-6 sm:pt-10 lg:px-8">
        {systemOwner && <SystemGuardianPanel />}
        <section id="overview" aria-labelledby="hero-title" className="relative isolate scroll-mt-28 overflow-hidden rounded-[2rem] border border-[#dbe9dd] bg-white shadow-[0_24px_80px_-48px_rgba(25,65,40,0.4)] sm:rounded-[2.5rem]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" style={{ backgroundImage: "radial-gradient(circle at 80% 10%, rgba(191, 226, 199, .55), transparent 34%), radial-gradient(circle at 10% 100%, rgba(224, 241, 227, .72), transparent 38%), linear-gradient(135deg, #ffffff 0%, #fbfefb 55%, #f1f8f2 100%)" }} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-[0.13]" style={{ backgroundImage: "linear-gradient(rgba(40,96,68,.18) 1px, transparent 1px), linear-gradient(90deg, rgba(40,96,68,.18) 1px, transparent 1px)", backgroundSize: "38px 38px", maskImage: "linear-gradient(to bottom right, black, transparent 65%)" }} />
          <div className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-12 lg:gap-12 lg:p-14">
            <div className="space-y-7 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#cfe3d3] bg-white/80 px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-[#286044] shadow-sm">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#61a879] opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#328454]" /></span>
                พื้นที่ทำงานดิจิทัลสำหรับคุณครู
              </div>
              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-[#6b9876]">TEACHER WORKSPACE</p>
                <h1 id="hero-title" className="max-w-3xl text-4xl font-extrabold leading-[1.12] tracking-tight text-[#183d2b] sm:text-5xl lg:text-6xl">
                  งานสอนเป็นระบบ
                  <span className="mt-2 block bg-gradient-to-r from-[#174b34] via-[#2d8050] to-[#7eb58a] bg-clip-text text-transparent">เริ่มได้ในหน้าเดียว</span>
                </h1>
              </div>
              <p className="max-w-xl text-sm leading-7 text-[#5c7162] sm:text-base">
                จัดการห้องเรียน เช็กชื่อ สร้างข้อสอบ ตรวจคำตอบ และดูคะแนนได้ในพื้นที่เดียว พร้อมผู้ช่วย AI สำหรับงานสอน
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <WorkspaceLink signedIn={signedIn} href="#tools" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#174b34] px-6 py-3 text-sm font-bold text-white shadow-[0_12px_30px_-15px_rgba(23,75,52,0.75)] transition hover:-translate-y-0.5 hover:bg-[#103b28]">
                  {signedIn ? "ไปยังเครื่องมือ" : "เริ่มใช้งาน"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </WorkspaceLink>
                <Link href="#tools" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#cfe0d3] bg-white/80 px-6 py-3 text-sm font-semibold text-[#345443] transition hover:border-[#91b99a] hover:bg-[#f1f8f2]">
                  สำรวจเครื่องมือ
                </Link>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#607466]">
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-[#328454]" aria-hidden="true" />ครูตรวจทานผลก่อนบันทึก</span>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-[#328454]" aria-hidden="true" />ข้อมูลแยกตามบัญชีผู้ใช้</span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative rounded-[1.75rem] border border-[#d5e7d9] bg-white/90 p-4 shadow-[0_24px_70px_-35px_rgba(27,76,47,0.42)] backdrop-blur-xl sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#e5eee6] pb-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8f3ea] text-[#286044]"><GraduationCap className="h-6 w-6" aria-hidden="true" /></span>
                    <div><p className="text-sm font-bold text-[#244532]">พื้นที่ทำงานของครู</p><p className="text-xs text-[#76877b]">จัดการงานได้เป็นหมวดหมู่</p></div>
                  </div>
                  <span className="rounded-full border border-[#d6e8dc] bg-[#f1f8f2] px-2.5 py-1 text-[10px] font-bold text-[#286044]">ตัวอย่าง</span>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 rounded-2xl border border-[#e4eee5] bg-[#fbfdfb] p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf3ec] text-[#286044]"><Users className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-bold text-[#294734]">ห้องเรียนและนักเรียน</p><p className="text-xs text-[#7a897e]">รายชื่อ ห้องเรียน และการเช็กชื่อ</p></div>
                    <ArrowRight className="h-4 w-4 text-[#7ea68a]" />
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-[#e4eee5] bg-[#fbfdfb] p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf3ec] text-[#286044]"><ScanLine className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-bold text-[#294734]">ข้อสอบและคะแนน</p><p className="text-xs text-[#7a897e]">สร้าง ตรวจ และสรุปคะแนน</p></div>
                    <ArrowRight className="h-4 w-4 text-[#7ea68a]" />
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-[#e4eee5] bg-[#fbfdfb] p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf3ec] text-[#286044]"><Sparkles className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-bold text-[#294734]">ผู้ช่วย AI</p><p className="text-xs text-[#7a897e]">เลือกแชทหรือสร้างงานก่อน</p></div>
                    <ArrowRight className="h-4 w-4 text-[#7ea68a]" />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#174b34] p-3.5 text-white">
                    <p className="text-[10px] font-semibold text-[#b9d9c1]">เครื่องมือสำหรับงานสอน</p>
                    <p className="mt-1 text-2xl font-extrabold">{tools.length}</p>
                    <p className="text-[10px] text-[#d6ead9]">เลือกตามงานที่ต้องการ</p>
                  </div>
                  <div className="rounded-2xl border border-[#dce9de] bg-[#f4f9f5] p-3.5">
                    <p className="text-[10px] font-semibold text-[#718477]">พื้นที่ของครู</p>
                    <p className="mt-1 text-sm font-extrabold text-[#286044]">เป็นสัดส่วน</p>
                    <p className="text-[10px] text-[#718477]">เข้าถึงตามสิทธิ์บัญชี</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="workflow" aria-labelledby="workflow-title" className="scroll-mt-28 space-y-7">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6b9876]">A SIMPLE WORKFLOW</p>
            <h2 id="workflow-title" className="text-2xl font-extrabold tracking-tight text-[#183d2b] sm:text-3xl">เริ่มง่าย ทำงานต่อได้ทันที</h2>
            <p className="text-sm leading-6 text-[#66796b]">เลือกงานที่ต้องการ แล้วทำต่อในเครื่องมือที่ออกแบบมาสำหรับส่วนนั้น</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {workflow.map(({ title, description, icon: Icon }, index) => (
              <article key={title} className="rounded-3xl border border-[#dfeae1] bg-white p-6 shadow-[0_12px_40px_-32px_rgba(23,75,52,0.5)] transition hover:-translate-y-0.5 hover:border-[#b8d5be] hover:shadow-[0_18px_45px_-30px_rgba(23,75,52,0.45)] sm:p-7">
                <div className="mb-5 flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf3ec] text-[#286044]"><Icon className="h-6 w-6" aria-hidden="true" /></span>
                  <span className="text-xs font-bold tracking-widest text-[#84a58b]">0{index + 1}</span>
                </div>
                <h3 className="text-base font-bold text-[#244532]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#6b7c70]">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="tools" aria-labelledby="tools-title" className="scroll-mt-28 space-y-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#6b9876]">TEACHER TOOLS</p>
              <h2 id="tools-title" className="text-2xl font-extrabold tracking-tight text-[#183d2b] sm:text-3xl">เลือกเครื่องมือที่ต้องการ</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66796b]">รวมงานห้องเรียน ข้อสอบ คะแนน และผู้ช่วย AI ไว้ให้ค้นหาได้ง่าย</p>
            </div>
            <span className="w-fit rounded-full border border-[#d6e8dc] bg-white px-3.5 py-1.5 text-xs font-bold text-[#286044]">{tools.length} เครื่องมือ</span>
          </div>

          <div className="space-y-9">
            {groups.map((group) => (
              <section key={group} aria-label={group} className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#526b58]"><span className="h-1.5 w-1.5 rounded-full bg-[#55a36d]" />{group}</h3>
                <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {tools.filter((tool) => tool.group === group).map(({ title, description, href, icon: Icon, feature, highlight }) => (
                    <WorkspaceLink
                      key={title}
                      signedIn={signedIn}
                      href={href}
                      className={"group flex h-full min-h-52 flex-col rounded-3xl border bg-white p-5 shadow-[0_10px_35px_-28px_rgba(23,75,52,0.5)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_-30px_rgba(23,75,52,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#328454] focus-visible:ring-offset-2 sm:p-6 " + (highlight ? "border-[#b7d9c1] ring-1 ring-[#e2f0e5]" : "border-[#e1ebe2] hover:border-[#bad8c0]")}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#edf5ef] text-[#286044] transition group-hover:bg-[#dff0e3]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                        <FeatureStatus feature={feature} signedIn={signedIn} availability={availability} />
                      </div>
                      <h4 className="mt-5 text-base font-bold text-[#244532]">{title}</h4>
                      <p className="mt-2 flex-1 text-sm leading-6 text-[#6b7c70]">{description}</p>
                      {feature && availability[feature].reason && availability[feature].status !== "AVAILABLE" && (
                        <p className="mt-2 text-xs text-amber-800">{availability[feature].reason}{availability[feature].untilAt ? " · เปิดอีกครั้ง " + new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }).format(availability[feature].untilAt) : ""}</p>
                      )}
                      <span className="mt-5 inline-flex items-center gap-2 border-t border-[#edf3ee] pt-4 text-sm font-bold text-[#286044]">
                        {signedIn ? "เปิดเครื่องมือ" : "เข้าสู่ระบบ"}
                        <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden="true" />
                      </span>
                    </WorkspaceLink>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>

        <section id="privacy" aria-labelledby="privacy-title" className="relative scroll-mt-28 overflow-hidden rounded-[2rem] border border-[#d3e5d6] bg-[#eaf4ec] p-7 sm:rounded-[2.5rem] sm:p-10 lg:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#bfe2c7]/70 blur-3xl" />
          <div className="relative grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#c6dfcb] bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-[#286044]"><LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />ความเป็นส่วนตัวและความปลอดภัย</div>
              <h2 id="privacy-title" className="text-2xl font-extrabold leading-tight text-[#183d2b] sm:text-3xl">ข้อมูลของแต่ละบัญชีแยกจากกัน</h2>
              <p className="max-w-2xl text-sm leading-7 text-[#5c7162]">ระบบตรวจสิทธิ์ที่ฝั่งเซิร์ฟเวอร์ และเปิดให้ครูตรวจทานผลก่อนบันทึกคะแนน</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#526b58]">
                <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#328454]" aria-hidden="true" />แยกข้อมูลตามบัญชีผู้ใช้</span>
                <span className="inline-flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-[#328454]" aria-hidden="true" />คำนึงถึงความเป็นส่วนตัว</span>
              </div>
            </div>
            <div className="lg:col-span-4 lg:flex lg:justify-end">
              <WorkspaceLink signedIn={signedIn} href="#tools" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#174b34] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#103b28]">
                {signedIn ? "ไปยังเครื่องมือ" : "เข้าสู่ระบบเพื่อเริ่ม"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </WorkspaceLink>
            </div>
          </div>
        </section>
      </div>

      <footer className="border-t border-[#deeadf] bg-white px-4 py-8 text-center text-xs text-[#6b7c70]">
        <p className="font-extrabold text-[#244532]">งานของครู · ngankhongkhru</p>
        <p className="mt-1">เครื่องมือช่วยจัดการงานสอน ห้องเรียน และข้อสอบ</p>
      </footer>
    </main>
  );
}
