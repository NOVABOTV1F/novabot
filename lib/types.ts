export type Role = "user" | "assistant" | "system";

export interface Message {
  id: string;
  role: Role;
  content: string;
  timestamp: number;
  isStreaming?: boolean;
  isError?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
}

export interface AppSettings {
  apiKey: string;
  baseUrl: string;
  model: string;
  aiName: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  streamEnabled: boolean;
  fontSize: number;
}

export interface MusicSlot {
  index: number;
  title: string;
  url: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  // Prioritas: env Vercel (NEXT_PUBLIC_API_KEY) → kosong (user isi di Settings)
  apiKey:
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_KEY) || "",
  baseUrl:
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BASE_URL) ||
    "https://dkey.my.id/v1",
  model:
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_MODEL) ||
    "gpt-6-luna",
  aiName: "sad_ai",
  systemPrompt:
    "You are sad_ai, a helpful, intelligent, friendly, and professional AI assistant. Respond naturally, accurately, and clearly. Support Indonesian and English. Explain complex topics in understandable language. Never fabricate tool results or claim a feature worked when it did not.",
  temperature: 0.7,
  maxTokens: 2048,
  streamEnabled: true,
  fontSize: 15,
};
