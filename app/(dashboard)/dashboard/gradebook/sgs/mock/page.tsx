import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { FeatureAvailabilityGate } from "@/components/feature-availability-gate";
import { SgsMockLab } from "@/components/sgs-mock-lab";

export default async function SgsMockLabPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  return <FeatureAvailabilityGate feature="gradebook"><SgsMockLab /></FeatureAvailabilityGate>;
}
