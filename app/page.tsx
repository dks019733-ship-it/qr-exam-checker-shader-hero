import { auth, signIn } from "@/lib/auth";
import { SignOutButton } from "@/components/auth-buttons";
import { HomepageWorkspace, type HomepageAvailability } from "@/components/homepage-workspace";
import { SystemGuardianPanel } from "@/components/system-guardian-panel";
import { SiteAnnouncementBanner } from "@/components/site-announcement-banner";
import { isSystemOwner } from "@/lib/system-guardian";
import { getFeatureAvailabilitySnapshot } from "@/lib/feature-availability";

async function startGoogleSignIn(formData: FormData) {
  "use server";
  void formData;
  await signIn("google", { redirectTo: "/" });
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
      <SiteAnnouncementBanner />
      <HomepageWorkspace
        signedIn={signedIn}
        availability={clientAvailability as HomepageAvailability}
        signInAction={startGoogleSignIn}
        signOutSlot={signedIn ? <SignOutButton className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#d2e2da] bg-white px-4 py-2 text-xs font-semibold text-[#526b58] transition hover:border-[#8ab99a] hover:bg-[#f0f7f4]" /> : undefined}
        ownerPanel={systemOwner ? <SystemGuardianPanel /> : undefined}
      />
    </>
  );
}
