import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ClassroomManager } from "@/components/classroom-manager";

export default async function ClassesPage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const { classId } = await searchParams;
  return <ClassroomManager initialClassId={typeof classId === "string" ? classId : ""} />;
}
