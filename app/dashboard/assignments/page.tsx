import { FeatureAvailabilityGate } from "@/components/feature-availability-gate";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AssignmentManager } from "@/components/assignment-manager";

export const metadata = { title: "มอบหมายงาน | งานของครู" };

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const { classId } = await searchParams;
  return <FeatureAvailabilityGate feature="assignments"><AssignmentManager initialClassId={typeof classId === "string" ? classId : ""} /></FeatureAvailabilityGate>;
}
