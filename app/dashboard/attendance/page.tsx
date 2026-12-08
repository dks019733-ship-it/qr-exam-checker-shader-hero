import { FeatureAvailabilityGate } from "@/components/feature-availability-gate";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AttendanceManager } from "@/components/attendance-manager";

export const metadata = { title: "เช็กชื่อเข้าเรียน | งานของครู" };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const { classId } = await searchParams;
  return <FeatureAvailabilityGate feature="attendance"><AttendanceManager initialClassId={typeof classId === "string" ? classId : ""} /></FeatureAvailabilityGate>;
}
