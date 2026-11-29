import { AppSettings } from "./types";

export async function* streamChat(
  settings: AppSettings,
  messages: { role: string; content: string }[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  const url = `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`;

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

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const text = await res.text();
    let msg = `Error ${res.status}`;
    if (res.status === 401) msg = "API Key tidak valid atau kadaluarsa.";
    else if (res.status === 403) msg = "Akses ditolak.";
    else if (res.status === 429) msg = "Terlalu banyak request. Coba lagi nanti.";
    else if (res.status === 500) msg = "Server AI error.";
    else msg = text || msg;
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
        // ignore
      }
    }
  }
}

export async function nonStreamChat(
  settings: AppSettings,
  messages: { role: string; content: string }[]
): Promise<string> {
  const url = `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
    },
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
    const text = await res.text();
    throw new Error(text || `Error ${res.status}`);
  }

  const json = await res.json();
  return json.choices?.[0]?.message?.content || "";
}

export async function testConnection(settings: AppSettings): Promise<boolean> {
  try {
    await nonStreamChat(settings, [
      { role: "user", content: 'Balas hanya dengan kata "OK"' },
    ]);
    return true;
  } catch {
    return false;
  }
}
