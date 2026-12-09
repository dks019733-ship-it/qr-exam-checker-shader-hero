"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { notifyThemePreference, readCachedThemePreference, subscribeThemePreference } from "@/lib/theme-preference";

type HomepageAnnouncement = { active: boolean; message: string };
type WorkspaceFolderItem = { name: string; meta?: string; href?: string };
type WorkspaceFolderData = Record<string, WorkspaceFolderItem[]>;
type ThemePreference = "light" | "dark";

function normalizeFolderData(value: unknown): WorkspaceFolderData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, items]) => [
      key,
      Array.isArray(items)
        ? items.flatMap((item) => {
            if (!item || typeof item !== "object") return [];
            const record = item as Record<string, unknown>;
            if (typeof record.name !== "string") return [];
            return [{
              name: record.name.slice(0, 180),
              meta: typeof record.meta === "string" ? record.meta.slice(0, 180) : undefined,
              href: typeof record.href === "string" && record.href.startsWith("/") && !record.href.startsWith("//") && !record.href.includes("\\\\")
                ? record.href.slice(0, 500)
                : undefined,
            }];
          }).slice(0, 4)
        : [],
    ]),
  );
}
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

const ALLOWED_APP_ROUTES = new Set([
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
]);

const ALLOWED_DYNAMIC_ROUTES = [
  /^\/dashboard\/assignments\/[\w-]+$/,
  /^\/dashboard\/ai\/materials\/[\w-]+$/,
  /^\/dashboard\/gradebook\/review\/[\w-]+$/,
];

function safeLocalRoute(value: unknown): string {
  if (typeof value !== "string" || value.length > 500 || !value.startsWith("/") || value.startsWith("//")) return "/";
  if (value === "/?section=tools") return value;
  if (ALLOWED_APP_ROUTES.has(value) || ALLOWED_DYNAMIC_ROUTES.some((pattern) => pattern.test(value))) return value;
  const queryRoute = value.match(/^(\/dashboard\/(?:classes|attendance|assignments|gradebook))\?classId=([A-Za-z0-9_-]{1,128})$/);
  if (queryRoute) return `${queryRoute[1]}?classId=${encodeURIComponent(queryRoute[2])}`;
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
  const initializedRef = useRef(false);
  const toolsLandingSentRef = useRef(false);
  const frameReadyRef = useRef(false);
  const [announcement, setAnnouncement] = useState<HomepageAnnouncement>({
    active: true,
    message: "งานของครู · ระบบพร้อมใช้งาน",
  });
  const [accountTheme, setAccountTheme] = useState<ThemePreference>(() => readCachedThemePreference() ?? "light");
  const [workspaceFolders, setWorkspaceFolders] = useState<WorkspaceFolderData>({});
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!signedIn) {
      setAccountTheme("light");
      document.documentElement.classList.remove("dark");
      setWorkspaceFolders({});
      setWorkspaceLoaded(false);
      return;
    }

    const cachedTheme = readCachedThemePreference();
    if (cachedTheme) {
      setAccountTheme(cachedTheme);
      document.documentElement.classList.toggle("dark", cachedTheme === "dark");
    }

    const loadWorkspace = async () => {
      try {
        const response = await fetch("/api/homepage/workspace", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("Unable to load teacher workspace");
        const data = await response.json() as {
          themePreference?: unknown;
          folders?: unknown;
        };
        if (cancelled) return;
        const nextTheme: ThemePreference = data.themePreference === "dark" ? "dark" : "light";
        setAccountTheme(nextTheme);
        document.documentElement.classList.toggle("dark", nextTheme === "dark");
        setWorkspaceFolders(normalizeFolderData(data.folders));
        setWorkspaceLoaded(true);
      } catch {
        if (cancelled) return;
        // Fail closed: do not show demo records in an authenticated account.
        const cachedTheme = readCachedThemePreference() ?? "light";
        setAccountTheme(cachedTheme);
        document.documentElement.classList.toggle("dark", cachedTheme === "dark");
        setWorkspaceFolders({});
        setWorkspaceLoaded(true);
      }
    };

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  useEffect(() => subscribeThemePreference((nextTheme) => {
    setAccountTheme(nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
  }), []);

  useEffect(() => {
    let cancelled = false;
    const refreshAnnouncement = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const response = await fetch("/api/site-announcement", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as Partial<HomepageAnnouncement>;
        if (!cancelled && typeof data.active === "boolean" && typeof data.message === "string") {
          const nextAnnouncement: HomepageAnnouncement = {
            active: data.active,
            message: data.message,
          };
          setAnnouncement((current) =>
            current.active === nextAnnouncement.active && current.message === nextAnnouncement.message
              ? current
              : nextAnnouncement,
          );
        }
      } catch {
        // Keep the last announcement while the network is unavailable.
      }
    };

    void refreshAnnouncement();
    const interval = window.setInterval(() => void refreshAnnouncement(), 15_000);
    window.addEventListener("focus", refreshAnnouncement);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshAnnouncement);
    };
  }, []);

  const sendFrameState = useCallback(() => {
    const dark = accountTheme === "dark";
    let brightness = 100;
    try {
      const savedBrightness = Number(window.localStorage.getItem("ngankhongkhru-brightness"));
      if (Number.isFinite(savedBrightness) && savedBrightness >= 50 && savedBrightness <= 115) brightness = savedBrightness;
    } catch {
      // Use default brightness when storage is unavailable.
    }
    document.documentElement.classList.toggle("dark", dark);
    const shouldScrollToTools = frameReadyRef.current && !toolsLandingSentRef.current && new URLSearchParams(window.location.search).get("section") === "tools";
    if (shouldScrollToTools) toolsLandingSentRef.current = true;
    initializedRef.current = true;
    frameRef.current?.contentWindow?.postMessage({
      type: "ngankhongkhru-init",
      signedIn,
      availability,
      announcement,
      dark,
      brightness,
      workspaceLoaded: signedIn && workspaceLoaded,
      folders: workspaceFolders,
      scrollToTools: shouldScrollToTools,
    }, "*");
  }, [signedIn, availability, announcement, accountTheme, workspaceFolders, workspaceLoaded]);

  useEffect(() => {
    if (frameRef.current?.contentWindow) sendFrameState();
  }, [sendFrameState]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      // The iframe has an opaque sandbox origin. Its WindowProxy is the trust boundary.
      if (event.origin !== "null" || event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as {
        type?: string;
        href?: string;
        redirectTo?: string;
        dark?: boolean;
        brightness?: number;
      } | null;
      if (!data) return;

      if (data.type === "ngankhongkhru-theme" && typeof data.dark === "boolean") {
        if (!initializedRef.current) return;
        const nextTheme: ThemePreference = data.dark ? "dark" : "light";
        setAccountTheme(nextTheme);
        document.documentElement.classList.toggle("dark", data.dark);
        if (!signedIn) return;

        void fetch("/api/homepage/workspace", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ themePreference: nextTheme }),
        }).then(async (response) => {
          if (response.ok) {
            notifyThemePreference(nextTheme);
          } else {
            const latestResponse = await fetch("/api/homepage/workspace?themeOnly=1", { cache: "no-store", credentials: "same-origin" }).catch(() => null);
            const latest = latestResponse?.ok ? await latestResponse.json().catch(() => null) : null;
            const restored: ThemePreference = latest?.themePreference === "dark" ? "dark" : "light";
            setAccountTheme(restored);
            document.documentElement.classList.toggle("dark", restored === "dark");
          }
          frameRef.current?.contentWindow?.postMessage({
            type: "ngankhongkhru-theme-save-result",
            saved: response.ok,
          }, "*");
        }).catch(() => {
          void fetch("/api/homepage/workspace?themeOnly=1", { cache: "no-store", credentials: "same-origin" })
            .then((response) => response.ok ? response.json() : null)
            .then((latest) => {
              const restored: ThemePreference = latest?.themePreference === "dark" ? "dark" : "light";
              setAccountTheme(restored);
              document.documentElement.classList.toggle("dark", restored === "dark");
            }).catch(() => undefined);
          frameRef.current?.contentWindow?.postMessage({
            type: "ngankhongkhru-theme-save-result",
            saved: false,
          }, "*");
        });
        return;
      }

      if (data.type === "ngankhongkhru-brightness" && typeof data.brightness === "number") {
        if (!initializedRef.current) return;
        const brightness = Math.min(115, Math.max(50, Math.round(data.brightness)));
        try {
          window.localStorage.setItem("ngankhongkhru-brightness", String(brightness));
        } catch {
          // Keep the brightness for the current page session.
        }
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
          sandbox="allow-scripts allow-forms"
          onLoad={() => {
            frameReadyRef.current = true;
            sendFrameState();
          }}
          className="block w-full border-0"
          style={{ height: "100dvh", minHeight: "100vh" }}
        />
        {signedIn && signOutSlot ? (
          <div className="signout-float absolute right-4 top-[64px] z-[80] sm:right-6 sm:top-[58px]">
            {signOutSlot}
          </div>
        ) : null}
      </div>
    </>
  );
}
