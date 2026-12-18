"use client";

import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Navigation, Send } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { getDisplayErrorMessage } from "@/lib/error-message";
import type { ChatMessageItem } from "@/components/EventDetailClient";

type ChatGroupItem = {
  id: string;
  title: string;
  location: string;
  coverImageUrl: string | null;
  messageCount: number;
};

type EventChatClientProps = {
  currentEvent: {
    id: string;
    title: string;
    location: string;
  };
  groups: ChatGroupItem[];
  initialMessages: ChatMessageItem[];
};

const QUICK_PILLS = ["At Gate 2", "On my way", "Inside already"];

function mergeChatMessages(
  current: ChatMessageItem[],
  incoming: ChatMessageItem[],
) {
  const uniqueMessages = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    if (message.id) uniqueMessages.set(message.id, message);
  }
  return [...uniqueMessages.values()].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
}

function formatTimeShort(iso: string) {
  return new Intl.DateTimeFormat("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Lagos",
  }).format(new Date(iso));
}

export default function EventChatClient({
  currentEvent,
  groups,
  initialMessages,
}: EventChatClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState<ChatMessageItem[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "live" | "reconnecting"
  >("connecting");
  const messagesRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    let active = true;
    const channel = supabase
      .channel(`event-chat-${currentEvent.id}`)
      .on("broadcast", { event: "message" }, (payload) => {
        const incoming = payload.payload as ChatMessageItem | undefined;
        if (!incoming?.id || incoming.eventId !== currentEvent.id) return;
        setMessages((prev) => mergeChatMessages(prev, [incoming]));
      })
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setConnectionStatus("live");
          // Re-fetch after reconnect so messages sent while offline are restored.
          void axios
            .get<{ messages: ChatMessageItem[] }>("/api/chat/message", {
              params: { eventId: currentEvent.id },
            })
            .then(({ data }) => {
              if (active) {
                setMessages((prev) => mergeChatMessages(prev, data.messages));
              }
            })
            .catch(() => {
              // Keep the messages already on screen if history cannot refresh.
            });
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setConnectionStatus("reconnecting");
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, currentEvent.id]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container || !stickToBottomRef.current) return;
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError("");
    try {
      const { data } = await axios.post<{ message: ChatMessageItem }>(
        "/api/chat/message",
        { eventId: currentEvent.id, content: trimmed },
      );
      setMessages((prev) => mergeChatMessages(prev, [data.message]));
      setInput("");
    } catch (err) {
      setError(getDisplayErrorMessage(err, "Could not send message."));
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendText(input);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
            <span className="h-2 w-2 rounded-full bg-[#0FA958]" />
            24-Hour Disappearing Chat
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white">
            Live Event Chat Groups
          </h1>
        </div>

        <Link
          href={`/events/${currentEvent.id}/directions`}
          className="inline-flex h-10 items-center gap-2 self-start rounded-full bg-[#E8F5E9] px-4 text-xs font-bold text-[#06301C] transition hover:bg-[#D5EED9]"
        >
          <Navigation size={14} />
          Get Directions to Venue
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Active event groups */}
        <aside className="rounded-3xl border border-gray-100 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#10251a] lg:col-span-4">
          <h2 className="px-2 text-sm font-extrabold text-[#06301C] dark:text-white">
            Active event groups
          </h2>

          <div className="mt-3 space-y-2.5">
            {groups.map((group) => {
              const active = group.id === currentEvent.id;
              return (
                <Link
                  key={group.id}
                  href={`/events/${group.id}/chat`}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                    active
                      ? "border-[#06301C] bg-[#E8F5E9] dark:border-[#0FA958] dark:bg-[#17472D]"
                      : "border-[#E6EFE9] bg-[#F7FAF8] hover:border-[#0FA958] dark:border-white/10 dark:bg-white/5"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-[#06301C]">
                      {group.coverImageUrl ? (
                        <Image
                          src={group.coverImageUrl}
                          alt={group.title}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-white/70">
                          <CalendarDays size={16} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#06301C] dark:text-white">
                        {group.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-white/60">
                        {group.location || "Venue TBA"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-[#06301C] text-white"
                        : "bg-[#E8F5E9] text-[#06301C]"
                    }`}
                  >
                    {group.messageCount}
                  </span>
                </Link>
              );
            })}
          </div>
        </aside>

        {/* Right: Chat Thread */}
        <section className="flex min-h-[480px] flex-col rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#E8EFEA] pb-4 dark:border-white/10">
            <div>
              <h2 className="text-base font-extrabold text-[#06301C] dark:text-white">
                {currentEvent.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-white/60">
                {currentEvent.location || "Venue TBA"} · Live attendee &amp; host group
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                connectionStatus === "live"
                  ? "bg-[#E8F5E9] text-[#06301C]"
                  : "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200"
              }`}
              role="status"
              aria-live="polite"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connectionStatus === "live" ? "bg-[#0FA958]" : "bg-amber-500"
                }`}
              />
              {connectionStatus === "live"
                ? "Live"
                : connectionStatus === "connecting"
                  ? "Connecting..."
                  : "Reconnecting..."}
            </span>
          </div>

          <div
            ref={messagesRef}
            onScroll={(event) => {
              const container = event.currentTarget;
              stickToBottomRef.current =
                container.scrollHeight - container.scrollTop - container.clientHeight < 80;
            }}
            role="log"
            aria-label="Event chat messages"
            aria-live="polite"
            className="my-4 max-h-[380px] flex-1 space-y-3 overflow-y-auto pr-1"
          >
            {messages.length === 0 ? (
              <div className="rounded-2xl bg-[#F7FAF8] p-6 text-center text-xs text-slate-500 dark:bg-white/5 dark:text-white/60">
                No messages in the last 24 hours. Start the conversation below!
              </div>
            ) : (
              messages.map((msg) =>
                msg.role === "SYSTEM" ? (
                  <div
                    key={msg.id}
                    className="rounded-xl bg-[#E8F5E9] px-3.5 py-2 text-xs font-semibold text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]"
                  >
                    {msg.content}
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className="rounded-2xl bg-[#F7FAF8] p-3.5 dark:bg-white/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#06301C] dark:text-white">
                          {msg.senderName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            msg.role === "ORGANIZER"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#E8F5E9] text-[#06301C]"
                          }`}
                        >
                          {msg.role === "ORGANIZER" ? "Host" : "Attendee"}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {formatTimeShort(msg.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-5 text-slate-600 dark:text-white/75">
                      {msg.content}
                    </p>
                  </div>
                ),
              )
            )}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              Quick status:
            </span>
            {QUICK_PILLS.map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => void sendText(pill)}
                disabled={sending}
                className="rounded-full bg-[#EEF5F0] px-3 py-1 text-[11px] font-bold text-[#06301C] transition hover:bg-[#E8F5E9] disabled:opacity-60"
              >
                {pill}
              </button>
            ))}
          </div>

          {error && (
            <p className="mb-2 text-xs font-semibold text-red-600">{error}</p>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1000}
              placeholder={`Message everyone at ${currentEvent.title}...`}
              className="h-11 min-w-0 flex-1 rounded-full border border-[#DCE8E0] bg-[#F7FAF8] px-4 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send chat message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#06301C] text-white transition hover:bg-[#0A4429] disabled:opacity-60"
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
