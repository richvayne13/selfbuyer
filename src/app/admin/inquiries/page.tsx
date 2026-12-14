"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  createClient,
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
} from "@/lib/supabase/client";
import { useRole } from "@/contexts/RoleContext";
import {
  MessageSquare,
  Send,
  RefreshCw,
  Store,
  Truck,
  MapPin,
  Mail,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  Lock,
  Unlock,
} from "lucide-react";

function formatAdminTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "";
  }
}

interface InquiryRow {
  id: string;
  user_email: string;
  user_name: string;
  user_role: "BUYER" | "SELLER";
  region: string;
  status: "OPEN" | "ANSWERED" | "CLOSED";
  last_message_preview: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  inquiry_id: string;
  sender_type: "USER" | "ADMIN" | "BOT";
  sender_name: string;
  sender_email: string | null;
  content: string;
  channel: "WEB" | "TELEGRAM" | "EMAIL";
  created_at: string;
}

interface AdminRecipient {
  id: string;
  email: string;
  display_name: string;
  email_enabled: boolean;
  telegram_enabled: boolean;
}

export default function AdminInquiriesPage() {
  const supabase = useMemo(() => createClient(), []);
  const { currentUser } = useRole();

  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [admins, setAdmins] = useState<AdminRecipient[]>([]);
  const [replyText, setReplyText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "ANSWERED" | "CLOSED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const msgEndRef = useRef<HTMLDivElement | null>(null);
  const [tgStatus, setTgStatus] = useState<{
    telegramConfigured: boolean;
    hasBotToken: boolean;
    adminChatCount: number;
    webhookUrl: string;
    webhookConnected: boolean;
  } | null>(null);
  const [tgSyncing, setTgSyncing] = useState(false);
  const [tgNotice, setTgNotice] = useState<string | null>(null);

  const checkTelegramStatus = useCallback(async () => {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      DEFAULT_SUPABASE_PUBLISHABLE_KEY;
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/support-telegram-bot`, {
        method: "GET",
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      });
      const data = await res.json().catch(() => null);
      if (data?.ok) {
        setTgStatus({
          telegramConfigured: Boolean(data.telegramConfigured),
          hasBotToken: Boolean(data.hasBotToken),
          adminChatCount: Number(data.adminChatCount || 0),
          webhookUrl: String(data.webhookUrl || ""),
          webhookConnected: Boolean(
            data.webhookInfo?.url &&
              String(data.webhookInfo.url).includes("support-telegram-bot")
          ),
        });
      }
    } catch {
      // ignore status check errors
    }
  }, []);

  const handleSetupTelegramWebhook = async () => {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      DEFAULT_SUPABASE_PUBLISHABLE_KEY;
    setTgSyncing(true);
    setTgNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/support-telegram-bot`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
        body: JSON.stringify({ action: "setup-webhook" }),
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "텔레그램 웹훅 연결에 실패했습니다.");
      } else {
        setTgNotice(data.message || "텔레그램 양방향 웹훅이 연결되었습니다.");
        await checkTelegramStatus();
      }
    } finally {
      setTgSyncing(false);
    }
  };

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const [inqRes, admRes] = await Promise.all([
          supabase
            .from("support_inquiries")
            .select("*")
            .order("updated_at", { ascending: false }),
          supabase
            .from("admin_alert_recipients")
            .select("*")
            .order("created_at", { ascending: true }),
        ]);

        if (inqRes.error) {
          setErrorMsg(inqRes.error.message || "문의 목록을 불러오지 못했습니다.");
        } else if (inqRes.data) {
          const list = inqRes.data as InquiryRow[];
          setInquiries(list);
          setSelectedId((prev) => prev || (list.length > 0 ? list[0].id : null));
        }
        if (admRes.data) {
          setAdmins(admRes.data as AdminRecipient[]);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [supabase]
  );

  const loadMessages = useCallback(
    async (inquiryId: string) => {
      const { data, error } = await supabase
        .from("support_messages")
        .select("*")
        .eq("inquiry_id", inquiryId)
        .order("created_at", { ascending: true });
      if (error) {
        setErrorMsg(error.message || "대화 내역을 불러오지 못했습니다.");
        return;
      }
      if (data) setMessages(data as MessageRow[]);
    },
    [supabase]
  );

  useEffect(() => {
    void loadData();
    void checkTelegramStatus();
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void loadData(true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [loadData, checkTelegramStatus]);

  useEffect(() => {
    if (selectedId) {
      void loadMessages(selectedId);
      const timer = setInterval(() => {
        if (typeof document === "undefined" || document.visibilityState === "visible") {
          void loadMessages(selectedId);
        }
      }, 5000);
      return () => clearInterval(timer);
    }
  }, [selectedId, loadMessages]);

  const selectedInquiry = inquiries.find((i) => i.id === selectedId) || null;

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => {
      if (statusFilter !== "ALL" && inq.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = `${inq.user_name} ${inq.user_email} ${inq.region} ${
          inq.last_message_preview || ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inquiries, statusFilter, searchQuery]);

  const openCount = useMemo(
    () => inquiries.filter((i) => i.status === "OPEN").length,
    [inquiries]
  );

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  const handleToggleInquiryStatus = async () => {
    if (!selectedInquiry) return;
    const nextStatus = selectedInquiry.status === "CLOSED" ? "OPEN" : "CLOSED";
    setUpdatingStatus(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase
        .from("support_inquiries")
        .update({
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedInquiry.id);
      if (error) {
        setErrorMsg(error.message || "상담 상태 변경에 실패했습니다.");
        return;
      }
      setInquiries((prev) =>
        prev.map((i) =>
          i.id === selectedInquiry.id ? { ...i, status: nextStatus } : i
        )
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry || !replyText.trim()) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const content = replyText.trim();
      const { data: inserted, error: msgErr } = await supabase
        .from("support_messages")
        .insert({
          inquiry_id: selectedInquiry.id,
          sender_type: "ADMIN",
          sender_name: currentUser?.name || "셀프바이어 운영관리자",
          sender_email: currentUser?.email || "richman13@naver.com",
          content,
          channel: "WEB",
        })
        .select("*")
        .single();

      if (msgErr || !inserted) {
        setErrorMsg(msgErr?.message || "답변 저장에 실패했습니다.");
        return;
      }

      const { error: updErr } = await supabase
        .from("support_inquiries")
        .update({
          status: "ANSWERED",
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedInquiry.id);

      if (updErr) {
        setErrorMsg(updErr.message || "문의 상태 업데이트에 실패했습니다.");
      }

      setMessages((prev) => [...prev, inserted as MessageRow]);
      setReplyText("");
      void loadData(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* 상단 관리자 알림 수신자 현황 */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-950 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-blue-600" />
            <span>1:1 플로팅 챗봇 문의 &amp; 실시간 답변 센터</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            회원이 플로팅 챗봇에서 보낸 문의를 확인하고 답변하면, 사용자 채팅창에 실시간 반영됩니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {admins.map((a) => (
            <span
              key={a.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold"
            >
              <Mail className="w-3 h-3 text-blue-600" />
              <span>{a.email}</span>
            </span>
          ))}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>새로고침</span>
          </button>
        </div>
      </div>

      {/* 텔레그램 24시간 양방향 알림 연동 상태 배너 */}
      {tgStatus && (
        <div
          className={`p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
            tgStatus.telegramConfigured && tgStatus.webhookConnected
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-sky-50 border-sky-200 text-sky-950"
          }`}
        >
          <div className="space-y-1">
            <div className="font-black flex items-center gap-2">
              <Send className="w-4 h-4 text-sky-600" />
              <span>
                텔레그램 무료 양방향 1:1 알림:{" "}
                {tgStatus.telegramConfigured && tgStatus.webhookConnected
                  ? `연동 완료 (수신 채팅방 ${tgStatus.adminChatCount}곳 · 24시간 웹훅 활성)`
                  : tgStatus.hasBotToken
                    ? "봇 토큰 확인됨 — 웹훅 연결 또는 Chat ID 등록이 필요합니다"
                    : "미연동 (Supabase Secrets에 TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_IDS 등록 필요)"}
              </span>
            </div>
            <p className="text-[11px] opacity-85 leading-relaxed">
              {tgStatus.telegramConfigured && tgStatus.webhookConnected
                ? "고객이 1:1 문의를 보내면 텔레그램으로 즉시 알림이 오고, 알림 메시지에 그대로 '답장(Reply)'하면 고객 채팅창에 자동 반영됩니다."
                : "1) 텔레그램 @BotFather에서 봇 생성 후 토큰을 Supabase Secrets(TELEGRAM_BOT_TOKEN)에 등록 → 2) 우측 [웹훅 자동 연결] 클릭 → 3) 봇에게 /myid 를 보내 받은 번호를 TELEGRAM_ADMIN_CHAT_IDS에 등록하세요."}
            </p>
            {tgNotice && (
              <p className="text-[11px] font-black text-emerald-700">✓ {tgNotice}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleSetupTelegramWebhook()}
            disabled={tgSyncing}
            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {tgSyncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{tgStatus.webhookConnected ? "웹훅 재연결" : "웹훅 자동 연결"}</span>
          </button>
        </div>
      )}

      {/* 오류 안내 배너 */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {/* 좌측 목록 + 우측 대화창 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-black text-slate-700">
              <span>접수된 1:1 문의 ({filteredInquiries.length}/{inquiries.length}건)</span>
              {openCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                  답변대기 {openCount}건
                </span>
              )}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="고객명, 이메일, 권역, 내용 검색..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { key: "ALL", label: "전체" },
                { key: "OPEN", label: "대기" },
                { key: "ANSWERED", label: "완료" },
                { key: "CLOSED", label: "종료" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key as any)}
                  className={`py-1 rounded-lg text-[10px] font-black transition cursor-pointer ${
                    statusFilter === tab.key
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">불러오는 중...</div>
            ) : filteredInquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                조건에 맞는 1:1 문의가 없습니다.
              </div>
            ) : (
              filteredInquiries.map((inq) => (
                <button
                  key={inq.id}
                  type="button"
                  onClick={() => setSelectedId(inq.id)}
                  className={`w-full text-left p-4 transition cursor-pointer space-y-1.5 ${
                    selectedId === inq.id ? "bg-blue-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                        inq.user_role === "BUYER"
                          ? "bg-orange-500 text-white"
                          : "bg-indigo-600 text-white"
                      }`}
                    >
                      {inq.user_role === "BUYER" ? (
                        <>
                          <Store className="w-2.5 h-2.5" /> 구매자
                        </>
                      ) : (
                        <>
                          <Truck className="w-2.5 h-2.5" /> 판매자
                        </>
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-extrabold ${
                        inq.status === "CLOSED"
                          ? "text-slate-500"
                          : inq.status === "ANSWERED"
                            ? "text-emerald-600"
                            : "text-rose-600"
                      }`}
                    >
                      {inq.status === "CLOSED" ? (
                        <>
                          <Lock className="w-3 h-3" /> 상담종료
                        </>
                      ) : inq.status === "ANSWERED" ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> 답변완료
                        </>
                      ) : (
                        <>
                          <Clock className="w-3 h-3" /> 답변대기
                        </>
                      )}
                    </span>
                  </div>
                  <div className="text-xs font-black text-slate-900">
                    {inq.user_name}{" "}
                    <span className="font-normal text-slate-400">({inq.user_email})</span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-blue-500 shrink-0" />
                      <span className="truncate">{inq.region}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono shrink-0">
                      {formatAdminTime(inq.updated_at)}
                    </span>
                  </div>
                  {inq.last_message_preview && (
                    <p className="text-xs text-slate-600 truncate">
                      {inq.last_message_preview}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs flex flex-col min-h-[560px]">
          {selectedInquiry ? (
            <>
              <div className="px-5 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black">
                    {selectedInquiry.user_name} ({selectedInquiry.user_email})
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {selectedInquiry.user_role === "BUYER" ? "구매자(식당)" : "판매자(유통사)"} ·{" "}
                    {selectedInquiry.region} ·{" "}
                    <span className="font-mono text-slate-400">
                      ID: {selectedInquiry.id.slice(0, 8)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void handleToggleInquiryStatus()}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                    selectedInquiry.status === "CLOSED"
                      ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                      : "bg-slate-700 hover:bg-slate-600 text-slate-100"
                  }`}
                >
                  {selectedInquiry.status === "CLOSED" ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>상담 다시 열기</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>상담 종료</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 p-5 space-y-3 bg-slate-50/60 overflow-y-auto max-h-[420px]">
                {messages.map((m) => {
                  const isAdmin = m.sender_type === "ADMIN";
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAdmin ? "items-end" : "items-start"}`}
                    >
                      <span className="text-[10px] font-bold text-slate-400 mb-0.5 px-1">
                        {m.sender_name} · {m.channel === "TELEGRAM" ? "텔레그램" : "웹"} ·{" "}
                        {formatAdminTime(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                          isAdmin
                            ? "bg-emerald-600 text-white rounded-tr-sm"
                            : "bg-white border border-slate-200 text-slate-900 rounded-tl-sm"
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })}
                <div ref={msgEndRef} />
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-4 bg-white border-t border-slate-200 flex items-end gap-2"
              >
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (replyText.trim() && !sending) {
                        void handleSendReply(e as any);
                      }
                    }
                  }}
                  placeholder="사용자에게 보낼 답변을 입력하세요... (Enter 전송 · Shift+Enter 줄바꿈)"
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 resize-none"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>답변 전송</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              좌측에서 문의를 선택하면 대화 내역과 답변창이 표시됩니다.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
