import { FeatureAvailabilityGate } from "@/components/feature-availability-gate";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Gradebook } from "@/components/gradebook";

export default async function GradebookPage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const { classId } = await searchParams;
  return <FeatureAvailabilityGate feature="gradebook"><Gradebook initialClassId={typeof classId === "string" ? classId : ""} /></FeatureAvailabilityGate>;
}
