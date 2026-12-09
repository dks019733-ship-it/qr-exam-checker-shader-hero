export type ThemePreference = "light" | "dark";

const THEME_EVENT = "teacher-theme-change";
const THEME_CHANNEL = "teacher-theme-preference";

function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark";
}

/** Notify the current tab and other same-origin tabs after the account setting is saved. */
export function notifyThemePreference(theme: ThemePreference) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { theme } }));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(THEME_CHANNEL);
    channel.postMessage({ theme });
    channel.close();
  }
}

/** Subscribe to theme changes from another workspace surface or browser tab. */
export function subscribeThemePreference(onChange: (theme: ThemePreference) => void) {
  if (typeof window === "undefined") return () => undefined;
  const apply = (value: unknown) => {
    const theme = value && typeof value === "object" && "theme" in value
      ? (value as { theme?: unknown }).theme
      : undefined;
    if (isThemePreference(theme)) onChange(theme);
  };
  const onCustomEvent = (event: Event) => apply((event as CustomEvent<{ theme?: unknown }>).detail);
  window.addEventListener(THEME_EVENT, onCustomEvent);
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(THEME_CHANNEL) : null;
  const onBroadcast = (event: MessageEvent) => apply(event.data);
  channel?.addEventListener("message", onBroadcast);
  return () => {
    window.removeEventListener(THEME_EVENT, onCustomEvent);
    channel?.removeEventListener("message", onBroadcast);
    channel?.close();
  };
}
