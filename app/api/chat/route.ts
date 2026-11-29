import { NextRequest } from "next/server";

export const runtime = "edge"; // cepat di Vercel

const DEFAULT_BASE = "https://dkey.my.id/v1";
const DEFAULT_MODEL = "dkey/gpt-6-luna";

export async function POST(req: NextRequest) {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "API_KEY belum di-set di Environment Variables Vercel." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Body tidak valid" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const baseUrl = (process.env.BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
  // Provider butuh prefix "dkey/" — auto-fix kalau user/localStorage masih pakai nama lama
  let model = body.model || process.env.MODEL || DEFAULT_MODEL;
  if (typeof model === "string" && model && !model.includes("/")) {
    model = `dkey/${model}`;
  }
  const stream = body.stream !== false;

  const upstreamBody = {
    model,
    messages: body.messages || [],
    stream,
    temperature: body.temperature ?? 0.7,
    max_tokens: body.max_tokens ?? 2048,
  };

  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(stream ? { Accept: "text/event-stream" } : {}),
    },
    body: JSON.stringify(upstreamBody),
  });

  if (!upstream.ok) {
    const text = await upstream.text();
    let message = text;
    if (upstream.status === 401) message = "API Key server tidak valid / kadaluarsa. Admin perlu update di Vercel.";
    else if (upstream.status === 429) message = "Rate limit. Coba lagi nanti.";
    else if (upstream.status === 500) message = "Server AI error.";
    return new Response(JSON.stringify({ error: message, status: upstream.status }), {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Streaming: teruskan SSE apa adanya
  if (stream && upstream.body) {
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // Non-stream
  const json = await upstream.json();
  return new Response(JSON.stringify(json), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
