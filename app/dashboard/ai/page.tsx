import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export default async function AIDashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  redirect("/dashboard/ai/chat");
}
