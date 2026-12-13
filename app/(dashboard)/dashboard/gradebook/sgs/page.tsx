import { FeatureAvailabilityGate } from "@/components/feature-availability-gate";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SgsScorePrep } from "@/components/sgs-score-prep";

export default async function SgsScorePrepPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const canAccessTestLab = session.user.email?.trim().toLowerCase() === "dkso19733@gmail.com";
  return <FeatureAvailabilityGate feature="gradebook"><SgsScorePrep canAccessTestLab={canAccessTestLab} /></FeatureAvailabilityGate>;
}