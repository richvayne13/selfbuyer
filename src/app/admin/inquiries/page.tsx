"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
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
} from "lucide-react";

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

  const loadData = useCallback(async () => {
    setLoading(true);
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

      if (inqRes.data) {
        const list = inqRes.data as InquiryRow[];
        setInquiries(list);
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0].id);
        }
      }
      if (admRes.data) {
        setAdmins(admRes.data as AdminRecipient[]);
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, selectedId]);

  const loadMessages = useCallback(
    async (inquiryId: string) => {
      const { data } = await supabase
        .from("support_messages")
        .select("*")
        .eq("inquiry_id", inquiryId)
        .order("created_at", { ascending: true });
      if (data) setMessages(data as MessageRow[]);
    },
    [supabase]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedId) {
      void loadMessages(selectedId);
    }
  }, [selectedId, loadMessages]);

  const selectedInquiry = inquiries.find((i) => i.id === selectedId) || null;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry || !replyText.trim()) return;
    setSending(true);
    try {
      const content = replyText.trim();
      const { data: inserted } = await supabase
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

      await supabase
        .from("support_inquiries")
        .update({
          status: "ANSWERED",
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedInquiry.id);

      if (inserted) {
        setMessages((prev) => [...prev, inserted as MessageRow]);
      }
      setReplyText("");
      void loadData();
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

      {/* 좌측 목록 + 우측 대화창 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-700">
            접수된 1:1 문의 ({inquiries.length}건)
          </div>
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">불러오는 중...</div>
            ) : inquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                아직 접수된 1:1 문의가 없습니다.
              </div>
            ) : (
              inquiries.map((inq) => (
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
                        inq.status === "ANSWERED" ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {inq.status === "ANSWERED" ? (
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
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-blue-500" />
                    <span>{inq.region}</span>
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
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black">
                    {selectedInquiry.user_name} ({selectedInquiry.user_email})
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {selectedInquiry.user_role === "BUYER" ? "구매자(식당)" : "판매자(유통사)"} ·{" "}
                    {selectedInquiry.region}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  ID: {selectedInquiry.id.slice(0, 8)}
                </span>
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
                        {m.sender_name} · {m.channel}
                      </span>
                      <div
                        className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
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
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-4 bg-white border-t border-slate-200 flex gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="사용자에게 보낼 답변을 입력하세요..."
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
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
