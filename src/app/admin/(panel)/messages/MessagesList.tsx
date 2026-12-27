"use client";

import { deleteMessageAction, setMessageReadAction } from "@/app/admin/actions";
import { useToast } from "@/components/ui/Toast";
import type { StoredMessage } from "@/lib/content-store";
import {
  ChevronDown,
  ChevronUp,
  Mail,
  MailOpen,
  Reply,
  Trash2,
} from "lucide-react";
import { internationalDigits, parseContactDetail } from "@/lib/contact-detail";
import { subjectLabel } from "@/lib/format";
import { whatsappUrl } from "@/lib/whatsapp";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

export function MessagesList({ messages }: { messages: StoredMessage[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages.filter((m) => {
      if (filter === "unread" && m.read) return false;
      if (filter === "read" && !m.read) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
      );
    });
  }, [messages, query, filter]);

  const toggleOpen = (m: StoredMessage) => {
    const next = openId === m.id ? null : m.id;
    setOpenId(next);
    if (next && !m.read) {
      start(async () => {
        const res = await setMessageReadAction(m.id, true);
        if (!res.ok) {
          toast({ title: res.error, variant: "error" });
          return;
        }
        router.refresh();
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="panel-field max-w-xs"
          placeholder="Search name, email or text…"
          aria-label="Search name, email or text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="panel-field max-w-[150px]"
          aria-label="Filter by read state"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>
        <span className="text-sm" style={{ color: "var(--panel-muted)" }}>
          {filtered.length} of {messages.length}
        </span>
      </div>

      <div className={`panel-card overflow-hidden ${pending ? "opacity-60" : ""}`}>
        {filtered.length === 0 ? (
          <p
            className="px-5 py-14 text-center text-sm"
            style={{ color: "var(--panel-muted)" }}
          >
            {messages.length === 0
              ? "No messages yet. Requests from the contact page land here."
              : "Nothing matches this filter."}
          </p>
        ) : (
          <ul>
            {filtered.map((m) => {
              const open = openId === m.id;
              return (
                <li
                  key={m.id}
                  className="border-b last:border-b-0"
                  style={{ borderColor: "var(--panel-border)" }}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    className="flex w-full cursor-pointer items-center text-start gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--panel-hover)]"
                    onClick={() => toggleOpen(m)}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={
                        m.read
                          ? { background: "var(--panel-hover)", color: "var(--panel-muted)" }
                          : { background: "var(--accent-light)", color: "var(--accent)" }
                      }
                    >
                      {m.read ? <MailOpen size={15} /> : <Mail size={15} />}
                    </span>

                    <span className="block min-w-0 flex-1">
                      <span
                        className={`block truncate text-sm ${m.read ? "font-medium" : "font-bold"}`}
                      >
                        <bdi>{m.name}</bdi>
                        <span
                          className="ms-2 font-normal"
                          style={{ color: "var(--panel-muted)" }}
                        >
                          <bdi>{m.email}</bdi>
                        </span>
                      </span>
                      <span
                        className="block truncate text-xs"
                        style={{ color: "var(--panel-muted)" }}
                      >
                        <span className="font-medium">{subjectLabel(m.subject)}</span>
                        {" — "}
                        <bdi>{m.message}</bdi>
                      </span>
                    </span>

                    <time
                      className="shrink-0 text-xs tabular-nums"
                      style={{ color: "var(--panel-faint)" }}
                    >
                      {new Date(m.createdAt).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    {open ? (
                      <ChevronUp size={15} style={{ color: "var(--panel-faint)" }} />
                    ) : (
                      <ChevronDown size={15} style={{ color: "var(--panel-faint)" }} />
                    )}
                  </button>

                  {open && (
                    <div className="space-y-3 px-5 pb-4 pt-1.5 ps-[4.25rem]">
                      <p
                        dir="auto"
                        className="whitespace-pre-wrap rounded-lg p-4 text-sm"
                        style={{ background: "var(--panel-hover)" }}
                      >
                        {m.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <ReplyLink message={m} />
                        <button
                          className="panel-btn panel-btn-ghost !py-1.5 text-xs"
                          onClick={() =>
                            start(async () => {
                              const res = await setMessageReadAction(m.id, !m.read);
                              if (!res.ok) {
                                toast({ title: res.error, variant: "error" });
                                return;
                              }
                              router.refresh();
                            })
                          }
                        >
                          Mark as {m.read ? "unread" : "read"}
                        </button>
                        {confirmId === m.id ? (
                          <>
                            <button
                              className="panel-btn panel-btn-danger !py-1.5 text-xs"
                              onClick={() =>
                                start(async () => {
                                  const res = await deleteMessageAction(m.id);
                                  if (!res.ok) {
                                    toast({ title: res.error, variant: "error" });
                                    return;
                                  }
                                  setConfirmId(null);
                                  toast({
                                    title: "Message deleted",
                                    variant: "success",
                                  });
                                  router.refresh();
                                })
                              }
                            >
                              Confirm delete
                            </button>
                            <button
                              className="panel-btn panel-btn-ghost !py-1.5 text-xs"
                              onClick={() => setConfirmId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            className="panel-btn panel-btn-danger !py-1.5 text-xs"
                            onClick={() => setConfirmId(m.id)}
                          >
                            <Trash2 size={14} />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Answers on whatever the sender left: email, WhatsApp, or a plain call. */
function ReplyLink({ message: m }: { message: StoredMessage }) {
  const detail = parseContactDetail(m.email);
  const international = detail?.kind === "phone" ? internationalDigits(detail.value) : null;
  const [href, text] =
    detail?.kind !== "phone"
      ? [`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${subjectLabel(m.subject)}`)}`, "Reply by email"]
      : international
        ? [whatsappUrl("", international), "Reply on WhatsApp"]
        : [`tel:${detail.value}`, "Call"];

  return (
    <a
      href={href}
      {...(international ? { target: "_blank", rel: "noreferrer" } : {})}
      className="panel-btn panel-btn-primary !py-1.5 text-xs"
    >
      <Reply size={14} />
      {text}
    </a>
  );
}
