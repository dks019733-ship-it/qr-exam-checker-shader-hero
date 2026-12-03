import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { SgsMockLab } from "@/components/sgs-mock-lab";

const ALLOWED_EMAIL = "dkso19733@gmail.com";

export const dynamic = "force-dynamic";

export default async function SgsMockLabPage() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();

  if (!email || email !== ALLOWED_EMAIL) {
    notFound();
  }

  return <SgsMockLab />;
}
