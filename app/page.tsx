import { auth, signIn } from "@/lib/auth";
import { SignOutButton } from "@/components/auth-buttons";
import { HomepageWorkspace, type HomepageAvailability } from "@/components/homepage-workspace";
import { SystemGuardianPanel } from "@/components/system-guardian-panel";
import { isSystemOwner } from "@/lib/system-guardian";
import { getFeatureAvailabilitySnapshot } from "@/lib/feature-availability";

async function startGoogleSignIn(formData: FormData) {
  "use server";
  const requested = formData.get("redirectTo");
  const allowedRedirects = new Set([
    "/",
    "/student",
    "/dashboard/classes",
    "/dashboard/attendance",
    "/dashboard/assignments",
    "/dashboard/subjects",
    "/dashboard/exams",
    "/dashboard/scan",
    "/dashboard/answer-sheet",
    "/dashboard/google-forms",
    "/dashboard/gradebook",
    "/dashboard/ai",
    "/dashboard/documents",
    "/?section=tools",
  ]);
  const allowedDynamicRedirects = [
    /^\/dashboard\/assignments\/[\w-]+$/,
    /^\/dashboard\/ai\/materials\/[\w-]+$/,
    /^\/dashboard\/gradebook\/review\/[\w-]+$/,
  ];
  const redirectTo = typeof requested === "string" && requested.length <= 500 &&
    (allowedRedirects.has(requested) || allowedDynamicRedirects.some((pattern) => pattern.test(requested)))
    ? requested
    : "/";
  await signIn("google", { redirectTo });
}

export default async function HomePage() {
  const session = await auth();
  const signedIn = Boolean(session?.user?.id);
  const [systemOwner, availability] = await Promise.all([
    signedIn ? isSystemOwner() : Promise.resolve(false),
    getFeatureAvailabilitySnapshot(),
  ]);

  const clientAvailability = Object.fromEntries(
    Object.entries(availability).map(([key, state]) => [
      key,
      {
        status: state.status,
        reason: state.reason,
        untilAt: state.untilAt?.toISOString() ?? null,
      },
    ]),
  );

  return (
    <>
      <HomepageWorkspace
        signedIn={signedIn}
        availability={clientAvailability as HomepageAvailability}
        signInAction={startGoogleSignIn}
        signOutSlot={signedIn ? <SignOutButton className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#d2e2da] bg-white px-4 py-2 text-xs font-semibold text-[#526b58] shadow-sm transition hover:border-[#8ab99a] hover:bg-[#f0f7f4] dark:border-[#0e513b] dark:bg-[#041712] dark:text-emerald-100 dark:hover:bg-[#06281f]" /> : undefined}
        ownerPanel={systemOwner ? <SystemGuardianPanel /> : undefined}
      />
    </>
  );
}
