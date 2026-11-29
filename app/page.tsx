"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Menu,
  Plus,
  Settings,
  Music,
  Grid3X3,
  Send,
  Square,
  Copy,
  RefreshCw,
  X,
  Play,
  Pause,
  Volume2,
} from "lucide-react";
import {
  AppSettings,
  ChatSession,
  Message,
  MusicSlot,
  DEFAULT_SETTINGS,
} from "@/lib/types";
import {
  loadSettings,
  saveSettings,
  loadSessions,
  saveSessions,
  loadPromptSlots,
  savePromptSlots,
  loadMusicSlots,
  saveMusicSlots,
} from "@/lib/storage";
import { streamChat, nonStreamChat, testConnection } from "@/lib/api";

export default function HomePage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState<"chat" | "settings" | "music" | "slots">("chat");
  const [promptSlots, setPromptSlots] = useState<string[]>(Array(30).fill(""));
  const [musicSlots, setMusicSlots] = useState<MusicSlot[]>([]);
  const [currentMusic, setCurrentMusic] = useState<{ title: string; index?: number } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const s = loadSettings();
    setSettings(s);
    const sess = loadSessions();
    setSessions(sess);
    if (sess.length > 0) {
      setCurrentId(sess[0].id);
    } else {
      const newSess: ChatSession = {
        id: uuidv4(),
        title: "Chat Baru",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      setSessions([newSess]);
      setCurrentId(newSess.id);
      saveSessions([newSess]);
    }
    setPromptSlots(loadPromptSlots());
    setMusicSlots(loadMusicSlots());
  }, []);

  const currentSession = sessions.find((s) => s.id === currentId) || null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentSession?.messages]);

  const updateSessions = useCallback((updater: (prev: ChatSession[]) => ChatSession[]) => {
    setSessions((prev) => {
      const next = updater(prev);
      saveSessions(next);
      return next;
    });
  }, []);

  const newChat = () => {
    const newSess: ChatSession = {
      id: uuidv4(),
      title: "Chat Baru",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    updateSessions((prev) => [newSess, ...prev]);
    setCurrentId(newSess.id);
    setSidebarOpen(false);
    setView("chat");
  };

  const selectSession = (id: string) => {
    setCurrentId(id);
    setSidebarOpen(false);
    setView("chat");
  };

  const deleteSession = (id: string) => {
    updateSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const newSess: ChatSession = {
          id: uuidv4(),
          title: "Chat Baru",
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
        };
        setCurrentId(newSess.id);
        return [newSess];
      }
      if (currentId === id) setCurrentId(next[0].id);
      return next;
    });
  };

  const sendMessage = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isGenerating || !currentSession) return;
    if (!settings.apiKey) {
      setError("API Key belum diisi. Buka Settings dulu.");
      setView("settings");
      return;
    }

    setError(null);
    setInput("");
    setIsGenerating(true);

    const userMsg: Message = {
      id: uuidv4(),
      role: "user",
      content,
      timestamp: Date.now(),
    };

    const aiMsgId = uuidv4();
    const aiMsg: Message = {
      id: aiMsgId,
      role: "assistant",
      content: "",
      timestamp: Date.now(),
      isStreaming: true,
    };

    updateSessions((prev) =>
      prev.map((s) => {
        if (s.id !== currentId) return s;
        const msgs = [...s.messages, userMsg, aiMsg];
        const title =
          s.messages.filter((m) => m.role === "user").length === 0
            ? content.slice(0, 40) + (content.length > 40 ? "..." : "")
            : s.title;
        return { ...s, messages: msgs, title, updatedAt: Date.now() };
      })
    );

    const history = [...currentSession.messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (settings.streamEnabled) {
        let full = "";
        for await (const chunk of streamChat(settings, history, controller.signal)) {
          full += chunk;
          updateSessions((prev) =>
            prev.map((s) => {
              if (s.id !== currentId) return s;
              return {
                ...s,
                messages: s.messages.map((m) =>
                  m.id === aiMsgId ? { ...m, content: full, isStreaming: true } : m
                ),
              };
            })
          );
        }
        updateSessions((prev) =>
          prev.map((s) => {
            if (s.id !== currentId) return s;
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === aiMsgId ? { ...m, content: full, isStreaming: false } : m
              ),
              updatedAt: Date.now(),
            };
          })
        );
      } else {
        const reply = await nonStreamChat(settings, history);
        updateSessions((prev) =>
          prev.map((s) => {
            if (s.id !== currentId) return s;
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === aiMsgId ? { ...m, content: reply, isStreaming: false } : m
              ),
              updatedAt: Date.now(),
            };
          })
        );
      }
    } catch (e: any) {
      if (e.name === "AbortError") {
        updateSessions((prev) =>
          prev.map((s) => {
            if (s.id !== currentId) return s;
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === aiMsgId ? { ...m, isStreaming: false } : m
              ),
            };
          })
        );
      } else {
        const errMsg = e.message || "Terjadi kesalahan";
        setError(errMsg);
        updateSessions((prev) =>
          prev.map((s) => {
            if (s.id !== currentId) return s;
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === aiMsgId
                  ? { ...m, content: `⚠️ ${errMsg}`, isStreaming: false, isError: true }
                  : m
              ),
            };
          })
        );
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
  };

  const regenerate = () => {
    if (!currentSession || currentSession.messages.length < 2) return;
    const lastUser = [...currentSession.messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;

    updateSessions((prev) =>
      prev.map((s) => {
        if (s.id !== currentId) return s;
        const msgs = [...s.messages];
        if (msgs[msgs.length - 1]?.role === "assistant") msgs.pop();
        return { ...s, messages: msgs };
      })
    );
    setTimeout(() => sendMessage(lastUser.content), 100);
  };

  const playMusic = (slot: MusicSlot) => {
    if (!slot.url) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(slot.url);
    audioRef.current = audio;
    audio.play().catch(() => setError("Gagal memutar musik. Cek URL."));
    setCurrentMusic({ title: slot.title || `Slot ${slot.index + 1}`, index: slot.index });
    setIsPlaying(true);
    audio.onended = () => setIsPlaying(false);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const stopMusic = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    setCurrentMusic(null);
    setIsPlaying(false);
  };

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      saveSettings(next);
      return next;
    });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-surface border-r border-white/5 transform transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } md:relative md:translate-x-0`}
      >
        <div className="flex flex-col h-full">
          <div className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
              <span className="text-lg">🤖</span>
            </div>
            <div>
              <div className="font-semibold">{settings.aiName}</div>
              <div className="text-xs text-gray-400">by Sudio_sad</div>
            </div>
            <button className="ml-auto md:hidden" onClick={() => setSidebarOpen(false)}>
              <X size={20} />
            </button>
          </div>

          <button
            onClick={newChat}
            className="mx-3 mb-2 flex items-center gap-2 px-3 py-2.5 rounded-xl bg-primary/20 text-primary hover:bg-primary/30 transition"
          >
            <Plus size={18} /> Chat Baru
          </button>

          <button
            onClick={() => { setView("music"); setSidebarOpen(false); }}
            className="mx-3 mb-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-300 hover:bg-white/5"
          >
            <Music size={16} className="text-accent" /> Musik & Ambient
          </button>
          <button
            onClick={() => { setView("slots"); setSidebarOpen(false); }}
            className="mx-3 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-300 hover:bg-white/5"
          >
            <Grid3X3 size={16} className="text-primary" /> 30 Slot Cepat
          </button>

          <div className="px-4 py-2 text-xs text-gray-500 uppercase tracking-wider">Riwayat</div>
          <div className="flex-1 overflow-y-auto px-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm mb-0.5 ${
                  s.id === currentId ? "bg-primary/15 text-primary" : "hover:bg-white/5 text-gray-300"
                }`}
                onClick={() => selectSession(s.id)}
              >
                <span className="flex-1 truncate">{s.title}</span>
                <button
                  className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSession(s.id);
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>

          <button
            onClick={() => { setView("settings"); setSidebarOpen(false); }}
            className="m-3 flex items-center gap-2 px-3 py-2.5 rounded-xl border border-white/10 hover:bg-white/5"
          >
            <Settings size={18} /> Pengaturan
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-30 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-white/5 flex items-center px-4 gap-3 shrink-0">
          <button className="md:hidden" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </button>
          <div className="flex-1 min-w-0">
            <div className="font-medium truncate">{settings.aiName}</div>
            {currentSession && (
              <div className="text-xs text-gray-400 truncate">{currentSession.title}</div>
            )}
          </div>
          {currentMusic && (
            <button
              onClick={() => setView("music")}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/10 text-accent text-sm"
            >
              <Volume2 size={14} />
              <span className="max-w-[100px] truncate">{currentMusic.title}</span>
            </button>
          )}
          <button onClick={() => setView("settings")} className="p-2 hover:bg-white/5 rounded-lg">
            <Settings size={20} />
          </button>
        </header>

        {currentMusic && (
          <div className="bg-surface border-b border-white/5 px-4 py-2 flex items-center gap-3">
            <button onClick={togglePlay} className="text-primary">
              {isPlaying ? <Pause size={24} /> : <Play size={24} />}
            </button>
            <div className="flex-1 min-w-0">
              <div className="text-sm truncate">{currentMusic.title}</div>
              <div className="text-xs text-gray-400">{isPlaying ? "Sedang diputar" : "Dijeda"}</div>
            </div>
            <button onClick={stopMusic} className="p-1 hover:bg-white/10 rounded">
              <X size={16} />
            </button>
          </div>
        )}

        {view === "chat" && (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!currentSession?.messages.length && (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-80">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center text-3xl mb-4">
                    🤖
                  </div>
                  <h2 className="text-xl font-semibold mb-2">Halo, aku {settings.aiName}</h2>
                  <p className="text-gray-400 max-w-sm">
                    Ada yang bisa aku bantu hari ini?<br />Boleh tanya apa saja 💬
                  </p>
                </div>
              )}

              {currentSession?.messages.map((msg, idx) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center shrink-0 mt-1">
                      🤖
                    </div>
                  )}
                  <div className={`max-w-[85%] md:max-w-[70%] ${msg.role === "user" ? "order-1" : ""}`}>
                    <div
                      className={`rounded-2xl px-4 py-2.5 ${
                        msg.role === "user"
                          ? "bg-user-bubble rounded-br-md"
                          : msg.isError
                          ? "bg-red-900/30 border border-red-500/30 rounded-bl-md"
                          : "bg-ai-bubble rounded-bl-md"
                      }`}
                      style={{ fontSize: settings.fontSize }}
                    >
                      {msg.isStreaming && !msg.content ? (
                        <div className="flex gap-1 py-1">
                          <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                          <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
                      ) : (
                        <div className="markdown-body prose prose-invert max-w-none">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                    {msg.role === "assistant" && !msg.isStreaming && msg.content && (
                      <div className="flex gap-1 mt-1 ml-1">
                        <button
                          onClick={() => navigator.clipboard.writeText(msg.content)}
                          className="p-1.5 text-gray-500 hover:text-white rounded"
                          title="Copy"
                        >
                          <Copy size={14} />
                        </button>
                        {idx === (currentSession?.messages.length || 0) - 1 && (
                          <button
                            onClick={regenerate}
                            className="p-1.5 text-gray-500 hover:text-white rounded"
                            title="Regenerate"
                          >
                            <RefreshCw size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {error && (
              <div className="mx-4 mb-2 px-3 py-2 bg-red-900/40 border border-red-500/30 rounded-lg text-sm text-red-200 flex justify-between">
                <span>{error}</span>
                <button onClick={() => setError(null)}><X size={16} /></button>
              </div>
            )}

            <div className="p-3 border-t border-white/5 bg-surface">
              <div className="flex items-end gap-2 max-w-4xl mx-auto">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Tulis pesan..."
                  rows={1}
                  className="flex-1 bg-surface-light rounded-2xl px-4 py-3 resize-none outline-none focus:ring-1 focus:ring-primary/50 max-h-40"
                  style={{ fontSize: settings.fontSize }}
                />
                {isGenerating ? (
                  <button
                    onClick={stopGeneration}
                    className="p-3 rounded-full bg-red-500/20 text-red-400 hover:bg-red-500/30"
                  >
                    <Square size={20} />
                  </button>
                ) : (
                  <button
                    onClick={() => sendMessage()}
                    disabled={!input.trim()}
                    className="p-3 rounded-full bg-primary text-white hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Send size={20} />
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {view === "settings" && (
          <SettingsView
            settings={settings}
            updateSetting={updateSetting}
            onBack={() => setView("chat")}
            onTest={async () => {
              const ok = await testConnection(settings);
              setError(ok ? null : "Gagal terhubung. Cek API Key & Base URL.");
              if (ok) alert("✅ Koneksi berhasil!");
            }}
            onClearHistory={() => {
              if (confirm("Hapus semua riwayat chat?")) {
                const newSess: ChatSession = {
                  id: uuidv4(),
                  title: "Chat Baru",
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  messages: [],
                };
                setSessions([newSess]);
                setCurrentId(newSess.id);
                saveSessions([newSess]);
              }
            }}
          />
        )}

        {view === "music" && (
          <MusicView
            slots={musicSlots}
            currentIndex={currentMusic?.index}
            isPlaying={isPlaying}
            onPlay={playMusic}
            onUpdate={(slots) => {
              setMusicSlots(slots);
              saveMusicSlots(slots);
            }}
            onBack={() => setView("chat")}
          />
        )}

        {view === "slots" && (
          <SlotsView
            slots={promptSlots}
            onUpdate={(slots) => {
              setPromptSlots(slots);
              savePromptSlots(slots);
            }}
            onUse={(text) => {
              setInput(text);
              setView("chat");
            }}
            onBack={() => setView("chat")}
          />
        )}
      </main>
    </div>
  );
}

function SettingsView({
  settings,
  updateSetting,
  onBack,
  onTest,
  onClearHistory,
}: {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => void;
  onBack: () => void;
  onTest: () => void;
  onClearHistory: () => void;
}) {
  const [showKey, setShowKey] = useState(false);

  return (
    <div className="flex-1 overflow-y-auto p-4 max-w-2xl mx-auto w-full">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onBack} className="p-2 hover:bg-white/5 rounded-lg">←</button>
        <h1 className="text-xl font-semibold">Pengaturan</h1>
      </div>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-wider text-gray-500 mb-3">API Configuration</h2>
        <label className="block text-sm mb-1">API Key</label>
        <div className="flex gap-2 mb-3">
          <input
            type={showKey ? "text" : "password"}
            value={settings.apiKey}
            onChange={(e) => updateSetting("apiKey", e.target.value)}
            className="flex-1 bg-surface-light rounded-xl px-4 py-2.5 outline-none focus:ring-1 focus:ring-primary/50"
            placeholder="sk-..."
          />
          <button onClick={() => setShowKey(!showKey)} className="px-3 bg-surface-light rounded-xl text-sm">
            {showKey ? "Hide" : "Show"}
          </button>
        </div>
        <label className="block text-sm mb-1">Base URL</label>
        <input
          value={settings.baseUrl}
          onChange={(e) => updateSetting("baseUrl", e.target.value)}
          className="w-full bg-surface-light rounded-xl px-4 py-2.5 mb-3 outline-none focus:ring-1 focus:ring-primary/50"
        />
        <label className="block text-sm mb-1">Model</label>
        <input
          value={settings.model}
          onChange={(e) => updateSetting("model", e.target.value)}
          className="w-full bg-surface-light rounded-xl px-4 py-2.5 mb-3 outline-none focus:ring-1 focus:ring-primary/50"
        />
        <button
          onClick={onTest}
          className="w-full py-2.5 rounded-xl bg-primary/20 text-primary hover:bg-primary/30 transition"
        >
          Test Koneksi API
        </button>
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-wider text-gray-500 mb-3">AI Personality</h2>
        <label className="block text-sm mb-1">Nama AI</label>
        <input
          value={settings.aiName}
          onChange={(e) => updateSetting("aiName", e.target.value)}
          className="w-full bg-surface-light rounded-xl px-4 py-2.5 mb-3 outline-none"
        />
        <label className="block text-sm mb-1">System Prompt</label>
        <textarea
          value={settings.systemPrompt}
          onChange={(e) => updateSetting("systemPrompt", e.target.value)}
          rows={5}
          className="w-full bg-surface-light rounded-xl px-4 py-2.5 outline-none resize-y"
        />
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-wider text-gray-500 mb-3">Generation</h2>
        <label className="flex justify-between text-sm mb-1">
          <span>Temperature</span>
          <span className="text-primary">{settings.temperature.toFixed(2)}</span>
        </label>
        <input
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={settings.temperature}
          onChange={(e) => updateSetting("temperature", parseFloat(e.target.value))}
          className="w-full mb-4 accent-primary"
        />
        <label className="flex justify-between text-sm mb-1">
          <span>Max Tokens</span>
          <span className="text-primary">{settings.maxTokens}</span>
        </label>
        <input
          type="range"
          min={256}
          max={8192}
          step={256}
          value={settings.maxTokens}
          onChange={(e) => updateSetting("maxTokens", parseInt(e.target.value))}
          className="w-full mb-4 accent-primary"
        />
        <label className="flex items-center justify-between">
          <span>Streaming Response</span>
          <input
            type="checkbox"
            checked={settings.streamEnabled}
            onChange={(e) => updateSetting("streamEnabled", e.target.checked)}
            className="w-5 h-5 accent-primary"
          />
        </label>
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-wider text-gray-500 mb-3">Tampilan</h2>
        <label className="flex justify-between text-sm mb-1">
          <span>Ukuran Font</span>
          <span className="text-primary">{settings.fontSize}px</span>
        </label>
        <input
          type="range"
          min={13}
          max={20}
          step={1}
          value={settings.fontSize}
          onChange={(e) => updateSetting("fontSize", parseInt(e.target.value))}
          className="w-full accent-primary"
        />
      </section>

      <section>
        <button
          onClick={onClearHistory}
          className="w-full py-2.5 rounded-xl border border-red-500/40 text-red-400 hover:bg-red-500/10"
        >
          Hapus Semua Riwayat Chat
        </button>
      </section>

      <p className="text-center text-xs text-gray-500 mt-10">sad_ai v1.0 • by Sudio_sad</p>
    </div>
  );
}

function MusicView({
  slots,
  currentIndex,
  isPlaying,
  onPlay,
  onUpdate,
  onBack,
}: {
  slots: MusicSlot[];
  currentIndex?: number;
  isPlaying: boolean;
  onPlay: (s: MusicSlot) => void;
  onUpdate: (s: MusicSlot[]) => void;
  onBack: () => void;
}) {
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");

  const openEdit = (i: number) => {
    setEditIndex(i);
    setTitle(slots[i]?.title || "");
    setUrl(slots[i]?.url || "");
  };

  const saveEdit = () => {
    if (editIndex === null) return;
    const next = [...slots];
    next[editIndex] = { index: editIndex, title, url };
    onUpdate(next);
    setEditIndex(null);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onBack} className="p-2 hover:bg-white/5 rounded-lg">←</button>
        <h1 className="text-xl font-semibold">Musik & Ambient</h1>
      </div>

      <p className="text-sm text-gray-400 mb-4">
        Ketuk slot untuk putar. Klik kanan / long press untuk edit URL musik.
      </p>

      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
        {slots.map((slot, i) => (
          <button
            key={i}
            onClick={() => (slot.url ? onPlay(slot) : openEdit(i))}
            onContextMenu={(e) => {
              e.preventDefault();
              openEdit(i);
            }}
            className={`aspect-square rounded-xl flex flex-col items-center justify-center p-2 border transition ${
              currentIndex === i
                ? "bg-primary/25 border-primary"
                : "bg-surface border-white/10 hover:border-primary/40"
            }`}
          >
            <span className="text-2xl mb-1">{slot.url ? "🎵" : "＋"}</span>
            <span className="text-xs text-center truncate w-full">
              {slot.title || `Slot ${i + 1}`}
            </span>
          </button>
        ))}
      </div>

      {editIndex !== null && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-surface rounded-2xl p-5 w-full max-w-md">
            <h3 className="font-semibold mb-4">Edit Slot {editIndex + 1}</h3>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul (opsional)"
              className="w-full bg-surface-light rounded-xl px-4 py-2.5 mb-3 outline-none"
            />
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="URL musik (https://...)"
              className="w-full bg-surface-light rounded-xl px-4 py-2.5 mb-4 outline-none"
            />
            <div className="flex gap-2">
              <button onClick={() => setEditIndex(null)} className="flex-1 py-2.5 rounded-xl border border-white/10">
                Batal
              </button>
              <button onClick={saveEdit} className="flex-1 py-2.5 rounded-xl bg-primary text-white">
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SlotsView({
  slots,
  onUpdate,
  onUse,
  onBack,
}: {
  slots: string[];
  onUpdate: (s: string[]) => void;
  onUse: (text: string) => void;
  onBack: () => void;
}) {
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [text, setText] = useState("");

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onBack} className="p-2 hover:bg-white/5 rounded-lg">←</button>
        <h1 className="text-xl font-semibold">30 Slot Cepat</h1>
      </div>
      <p className="text-sm text-gray-400 mb-4">
        Simpan prompt favorit. Ketuk untuk pakai, long-press untuk edit.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {slots.map((slot, i) => (
          <button
            key={i}
            onClick={() => {
              if (slot.trim()) onUse(slot);
              else {
                setEditIndex(i);
                setText(slot);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setEditIndex(i);
              setText(slot);
            }}
            className={`text-left p-4 rounded-xl border transition ${
              slot.trim() ? "bg-surface border-primary/30" : "bg-surface border-white/10"
            }`}
          >
            <div className="text-xs text-primary mb-1">Slot {i + 1}</div>
            <div className="text-sm line-clamp-3 text-gray-300">
              {slot.trim() || "Kosong – ketuk untuk isi"}
            </div>
          </button>
        ))}
      </div>

      {editIndex !== null && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-surface rounded-2xl p-5 w-full max-w-md">
            <h3 className="font-semibold mb-4">Edit Slot {editIndex + 1}</h3>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="Tulis prompt cepat..."
              className="w-full bg-surface-light rounded-xl px-4 py-2.5 mb-4 outline-none resize-y"
            />
            <div className="flex gap-2">
              <button onClick={() => setEditIndex(null)} className="flex-1 py-2.5 rounded-xl border border-white/10">
                Batal
              </button>
              <button
                onClick={() => {
                  const next = [...slots];
                  next[editIndex] = text;
                  onUpdate(next);
                  setEditIndex(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-primary text-white"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
