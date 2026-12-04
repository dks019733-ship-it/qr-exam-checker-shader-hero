import { signOut } from "@/lib/auth";
import { LogOut } from "lucide-react";

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <button
        type="submit"
        className={
          className ??
          "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#dfe5da] bg-white px-3.5 py-2 text-xs font-semibold text-[#4d5f4a] transition hover:border-[#a3bfa0] hover:bg-[#f0f3eb] sm:px-4"
        }
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        ออกจากระบบ
      </button>
    </form>
  );
}
