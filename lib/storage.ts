import { AppSettings, ChatSession, DEFAULT_SETTINGS, MusicSlot } from "./types";

const SETTINGS_KEY = "sadai_settings";
const SESSIONS_KEY = "sadai_sessions";
const SLOTS_KEY = "sadai_prompt_slots";
const MUSIC_KEY = "sadai_music_slots";

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };

    const saved = JSON.parse(raw) as Partial<AppSettings>;
    // Kalau user belum pernah isi API Key, pakai default dari env Vercel
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...saved };
    if (!merged.apiKey && DEFAULT_SETTINGS.apiKey) {
      merged.apiKey = DEFAULT_SETTINGS.apiKey;
    }
    if (!merged.baseUrl) merged.baseUrl = DEFAULT_SETTINGS.baseUrl;
    if (!merged.model) merged.model = DEFAULT_SETTINGS.model;
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadSessions(): ChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveSessions(sessions: ChatSession[]) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

export function loadPromptSlots(): string[] {
  if (typeof window === "undefined") return Array(30).fill("");
  try {
    const raw = localStorage.getItem(SLOTS_KEY);
    if (!raw) return Array(30).fill("");
    const arr = JSON.parse(raw);
    while (arr.length < 30) arr.push("");
    return arr.slice(0, 30);
  } catch {
    return Array(30).fill("");
  }
}

export function savePromptSlots(slots: string[]) {
  localStorage.setItem(SLOTS_KEY, JSON.stringify(slots.slice(0, 30)));
}

export function loadMusicSlots(): MusicSlot[] {
  if (typeof window === "undefined") {
    return Array.from({ length: 30 }, (_, i) => ({ index: i, title: "", url: "" }));
  }
  try {
    const raw = localStorage.getItem(MUSIC_KEY);
    if (!raw) {
      return Array.from({ length: 30 }, (_, i) => ({ index: i, title: "", url: "" }));
    }
    return JSON.parse(raw);
  } catch {
    return Array.from({ length: 30 }, (_, i) => ({ index: i, title: "", url: "" }));
  }
}

export function saveMusicSlots(slots: MusicSlot[]) {
  localStorage.setItem(MUSIC_KEY, JSON.stringify(slots));
}
