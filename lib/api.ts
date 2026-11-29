import { AppSettings } from "./types";

/**
 * Semua request chat lewat proxy server kita (/api/chat).
 * API Key asli hanya ada di Environment Variables Vercel (server-side).
 * Frontend tidak pernah memegang key → tidak bisa dicuri.
 */

export async function* streamChat(
  settings: AppSettings,
  messages: { role: string; content: string }[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  const body = {
    model: settings.model,
    messages: [
      { role: "system", content: settings.systemPrompt },
      ...messages,
    ],
    stream: true,
    temperature: settings.temperature,
    max_tokens: settings.maxTokens,
  };

  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const err = await res.json();
      msg = err.error || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") return;

      try {
        const json = JSON.parse(data);
        const delta = json.choices?.[0]?.delta?.content;
        if (typeof delta === "string") {
          yield delta;
        }
      } catch {
        // ignore malformed chunk
      }
    }
  }
}

export async function nonStreamChat(
  settings: AppSettings,
  messages: { role: string; content: string }[]
): Promise<string> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: settings.model,
      messages: [
        { role: "system", content: settings.systemPrompt },
        ...messages,
      ],
      stream: false,
      temperature: settings.temperature,
      max_tokens: settings.maxTokens,
    }),
  });

  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const err = await res.json();
      msg = err.error || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const json = await res.json();
  return json.choices?.[0]?.message?.content || "";
}

export async function testConnection(_settings: AppSettings): Promise<boolean> {
  try {
    await nonStreamChat(_settings, [
      { role: "user", content: 'Balas hanya dengan kata "OK"' },
    ]);
    return true;
  } catch {
    return false;
  }
}
