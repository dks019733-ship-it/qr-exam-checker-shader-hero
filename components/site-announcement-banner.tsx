"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

const DEFAULT_MESSAGE = "งานของครู · ระบบพร้อมใช้งาน";

type Announcement = { active: boolean; message: string };

export function SiteAnnouncementBanner() {
  const [announcement, setAnnouncement] = useState<Announcement>({
    active: true,
    message: DEFAULT_MESSAGE,
  });

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/site-announcement", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json() as Announcement;
      if (typeof data.active === "boolean" && typeof data.message === "string") {
        setAnnouncement((current) =>
          current.active === data.active && current.message === data.message
            ? current
            : { active: data.active, message: data.message },
        );
      }
    } catch {
      // Keep the last known message visible when the network is temporarily unavailable.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  if (!announcement.active) return null;

  return (
    <div
      aria-live="polite"
      className="sticky top-2 z-50 mx-auto mt-2 w-fit max-w-[calc(100%-1rem)] rounded-2xl border border-white/25 bg-[#244b38]/90 px-4 py-2.5 text-center text-xs font-medium leading-relaxed tracking-wide text-white shadow-lg shadow-[#244b38]/15 backdrop-blur-xl sm:top-3 sm:px-5"
    >
      <span className="inline-flex items-start justify-center gap-2">
        <span className="relative mt-1 flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c9e3c5] opacity-70" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#c9e3c5]" />
        </span>
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c9e3c5]" aria-hidden="true" />
        <span className="min-w-0 whitespace-normal break-words text-left">{announcement.message}</span>
      </span>
    </div>
  );
}
