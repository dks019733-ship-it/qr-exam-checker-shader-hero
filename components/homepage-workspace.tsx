"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

type FeatureKey = "answer_sheet" | "attendance" | "assignments" | "exams" | "gradebook" | "ai";
type FeatureState = "AVAILABLE" | "UNAVAILABLE" | "MAINTENANCE";

export type HomepageAvailability = Record<FeatureKey, {
  status: FeatureState;
  reason: string;
  untilAt: string | null;
}>;

type Props = {
  signedIn: boolean;
  availability: HomepageAvailability;
  signInAction: (formData: FormData) => void | Promise<void>;
  signOutSlot?: ReactNode;
  ownerPanel?: ReactNode;
};

function safeLocalRoute(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  if (value === "/" || value === "/student") return value;
  if (value.startsWith("/dashboard/")) return value;
  return "/";
}

export function HomepageWorkspace({
  signedIn,
  availability,
  signInAction,
  signOutSlot,
  ownerPanel,
}: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const redirectRef = useRef<HTMLInputElement>(null);
  const [frameHeight, setFrameHeight] = useState(900);

  const sendFrameState = useCallback(() => {
    frameRef.current?.contentWindow?.postMessage({
      type: "ngankhongkhru-init",
      signedIn,
      availability,
    }, window.location.origin);
  }, [signedIn, availability]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string; height?: number; href?: string; redirectTo?: string; dark?: boolean } | null;
      if (!data) return;

      if (data.type === "ngankhongkhru-height" && typeof data.height === "number") {
        setFrameHeight(Math.min(14000, Math.max(900, Math.ceil(data.height))));
        return;
      }

      if (data.type === "ngankhongkhru-theme" && typeof data.dark === "boolean") {
        document.documentElement.classList.toggle("dark", data.dark);
        return;
      }

      if (data.type === "ngankhongkhru-signin") {
        if (signedIn) {
          window.location.assign(safeLocalRoute(data.redirectTo));
          return;
        }
        if (redirectRef.current) redirectRef.current.value = safeLocalRoute(data.redirectTo);
        formRef.current?.requestSubmit();
        return;
      }

      if (data.type === "ngankhongkhru-navigate") {
        const route = safeLocalRoute(data.href);
        if (route !== "/") window.location.assign(route);
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [signedIn]);

  return (
    <>
      {ownerPanel ? (
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">{ownerPanel}</div>
      ) : null}

      <form ref={formRef} action={signInAction} className="hidden" aria-hidden="true">
        <input ref={redirectRef} type="hidden" name="redirectTo" value="/" />
      </form>

      <div className="relative w-full overflow-hidden bg-white dark:bg-[#010D0A]">
        <iframe
          ref={frameRef}
          src="/homepage-reference.html"
          title="งานของครู · พื้นที่ทำงานและระบบจัดการงานสอน"
          sandbox="allow-scripts allow-same-origin allow-forms"
          onLoad={sendFrameState}
          className="block w-full border-0"
          style={{ height: frameHeight, minHeight: "100vh" }}
        />
        {signedIn && signOutSlot ? (
          <div className="absolute right-4 top-[64px] z-[80] sm:right-6 sm:top-[58px]">
            {signOutSlot}
          </div>
        ) : null}
      </div>
    </>
  );
}
