import "server-only";

import { verifyLineSignature } from "./line-signature.mjs";

export { verifyLineSignature };

const LINE_API = "https://api.line.me/v2/bot";
const LINE_REQUEST_TIMEOUT_MS = 5_000;

async function lineRequest(path: string, body: unknown): Promise<boolean> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return false;

  try {
    const response = await fetch(`${LINE_API}/${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(LINE_REQUEST_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    // Do not expose LINE credentials or upstream response details to callers/logs.
    return false;
  }
}

export function replyLineMessage(replyToken: string, text: string): Promise<boolean> {
  return lineRequest("message/reply", {
    replyToken,
    messages: [{ type: "text", text: text.slice(0, 4500) }],
  });
}

export function pushLineMessage(userId: string, text: string): Promise<boolean> {
  return lineRequest("message/push", {
    to: userId,
    messages: [{ type: "text", text: text.slice(0, 4500) }],
  });
}

/** Send one assignment notice to a bounded set of LINE users. */
export async function pushLineMessages(userIds: string[], text: string): Promise<{ sent: number; failed: number }> {
  const uniqueIds = [...new Set(userIds.filter((id) => /^U[0-9a-f]{32}$/i.test(id)))];
  let sent = 0;
  let failed = 0;
  for (let index = 0; index < uniqueIds.length; index += 500) {
    const recipients = uniqueIds.slice(index, index + 500);
    const ok = await lineRequest("message/multicast", {
      to: recipients,
      messages: [{ type: "text", text: text.slice(0, 4500) }],
    });
    if (ok) sent += recipients.length;
    else failed += recipients.length;
  }
  return { sent, failed };
}
