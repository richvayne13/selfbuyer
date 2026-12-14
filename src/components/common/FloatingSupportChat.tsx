"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { useRole } from "@/contexts/RoleContext";
import {
  createClient,
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
} from "@/lib/supabase/client";
import { SIGNUP_REGION_DISTRICTS } from "@/lib/regions";
import {
  MessageCircle,
  X,
  Send,
  LogIn,
  UserPlus,
  Store,
  Truck,
  MapPin,
  CheckCircle2,
  Loader2,
  AlertCircle,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

interface SupportInquiry {
  id: string;
  user_email: string;
  user_name: string;
  user_role: "BUYER" | "SELLER";
  region: string;
  status: "OPEN" | "ANSWERED" | "CLOSED";
  created_at: string;
  updated_at: string;
}

interface SupportMessage {
  id: string;
  inquiry_id: string;
  sender_type: "USER" | "ADMIN" | "BOT";
  sender_name: string;
  content: string;
  channel: "WEB" | "TELEGRAM" | "EMAIL";
  created_at: string;
}

interface AlertDeliveryStatus {
  telegram?: { ok: boolean; error?: string };
  email?: { ok: boolean; recipients?: string[]; error?: string };
  networkError?: string;
}

const SIDO_LIST = Object.keys(SIGNUP_REGION_DISTRICTS);
const CONFIGURED_ALERT_ENDPOINT =
  process.env.NEXT_PUBLIC_SUPPORT_ALERT_API_URL || "";

const QUICK_INQUIRY_TOPICS = [
  "견적·입찰 진행 방법이 궁금합니다.",
  "계정·비밀번호 또는 사업자 정보 변경을 요청합니다.",
  "공급사 입점 및 단가표 등록 문의드립니다.",
  "정산·결제 관련 문의드립니다.",
];

function formatBubbleTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "";
  }
}

function getLastReadStorageKey(email?: string): string {
  return `selfbuyer_support_last_read_${(email || "").trim().toLowerCase()}`;
}

export function FloatingSupportChat() {
  const { currentUser, isLoggedIn } = useRole();
  const supabase = useMemo(() => createClient(), []);

  const [isOpen, setIsOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"BUYER" | "SELLER" | null>(null);
  const [sido, setSido] = useState("서울특별시");
  const [district, setDistrict] = useState("종로구");
  const [regionConfirmed, setRegionConfirmed] = useState(false);

  const [activeInquiry, setActiveInquiry] = useState<SupportInquiry | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [alertStatus, setAlertStatus] = useState<AlertDeliveryStatus | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const skipAutoLoadRef = useRef(false);

  const markInquiryAsRead = useCallback((email?: string) => {
    if (typeof window === "undefined" || !email) return;
    try {
      window.localStorage.setItem(
        getLastReadStorageKey(email),
        new Date().toISOString()
      );
    } catch {
      // ignore storage errors
    }
    setUnreadCount(0);
  }, []);

  const selectedRegionLabel = useMemo(
    () => (sido === "기타 전국 지역" ? district : `${sido} ${district}`),
    [sido, district]
  );

  // 스크롤 하단 유지
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, selectedRole, regionConfirmed]);

  // 로그인한 사용자의 기존 진행 중 문의 불러오기
  const loadExistingInquiry = useCallback(async () => {
    if (!currentUser?.email) return;
    try {
      setLoadingHistory(true);
      const { data: inqData, error: inqErr } = await supabase
        .from("support_inquiries")
        .select("*")
        .eq("user_email", currentUser.email.trim().toLowerCase())
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (inqErr) {
        setErrorMsg("기존 문의 내역을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }

      if (inqData) {
        setActiveInquiry(inqData as SupportInquiry);
        setSelectedRole(inqData.user_role as "BUYER" | "SELLER");
        setRegionConfirmed(true);

        const { data: msgData } = await supabase
          .from("support_messages")
          .select("*")
          .eq("inquiry_id", inqData.id)
          .order("created_at", { ascending: true });

        if (msgData) {
          setMessages(msgData as SupportMessage[]);
        }
      } else if (currentUser.role === "RESTAURANT") {
        setSelectedRole("BUYER");
      } else if (currentUser.role === "SUPPLIER") {
        setSelectedRole("SELLER");
      }
    } catch {
      // 초기 진입 시 테이블 조회 실패는 무시
    } finally {
      setLoadingHistory(false);
    }
  }, [currentUser?.email, currentUser?.role, supabase]);

  useEffect(() => {
    if (
      isOpen &&
      isLoggedIn &&
      currentUser?.email &&
      !activeInquiry &&
      !skipAutoLoadRef.current
    ) {
      void loadExistingInquiry();
    }
  }, [isOpen, isLoggedIn, currentUser?.email, activeInquiry, loadExistingInquiry]);

  // 로그아웃 시 위젯 상태 초기화
  useEffect(() => {
    if (!isLoggedIn) {
      skipAutoLoadRef.current = false;
      setActiveInquiry(null);
      setMessages([]);
      setSelectedRole(null);
      setRegionConfirmed(false);
      setAlertStatus(null);
      setErrorMsg(null);
      setUnreadCount(0);
    }
  }, [isLoggedIn]);

  // 챗봇 창 열릴 때 미읽음 초기화
  useEffect(() => {
    if (isOpen && currentUser?.email) {
      markInquiryAsRead(currentUser.email);
    }
  }, [isOpen, currentUser?.email, messages.length, markInquiryAsRead]);

  // 챗봇 창이 닫혀 있을 때도 관리자 새 답변 미읽음 배지 확인 (15초 주기)
  useEffect(() => {
    if (!isLoggedIn || !currentUser?.email || isOpen) return;
    const email = currentUser.email.trim().toLowerCase();

    const checkUnread = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const { data: inq } = await supabase
          .from("support_inquiries")
          .select("id")
          .eq("user_email", email)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!inq?.id) return;

        const lastRead =
          typeof window !== "undefined"
            ? window.localStorage.getItem(getLastReadStorageKey(email))
            : null;

        let q = supabase
          .from("support_messages")
          .select("id", { count: "exact", head: true })
          .eq("inquiry_id", inq.id)
          .eq("sender_type", "ADMIN");

        if (lastRead) {
          q = q.gt("created_at", lastRead);
        }

        const { count } = await q;
        setUnreadCount(count || 0);
      } catch {
        // ignore background check error
      }
    };

    void checkUnread();
    const timer = setInterval(checkUnread, 15000);
    return () => clearInterval(timer);
  }, [isLoggedIn, currentUser?.email, isOpen, supabase]);

  // 관리자 답변 실시간 수신 (5초 폴링 + 열린 창에서만 활성화)
  useEffect(() => {
    if (!isOpen || !activeInquiry?.id) return;
    const poll = async () => {
      try {
        const [{ data: msgData }, { data: inqData }] = await Promise.all([
          supabase
            .from("support_messages")
            .select("*")
            .eq("inquiry_id", activeInquiry.id)
            .order("created_at", { ascending: true }),
          supabase
            .from("support_inquiries")
            .select("*")
            .eq("id", activeInquiry.id)
            .maybeSingle(),
        ]);
        if (msgData) setMessages(msgData as SupportMessage[]);
        if (inqData) setActiveInquiry(inqData as SupportInquiry);
      } catch {
        // ignore polling error
      }
    };
    const timer = setInterval(poll, 5000);
    return () => clearInterval(timer);
  }, [isOpen, activeInquiry?.id, supabase]);

  const handleResetChat = () => {
    skipAutoLoadRef.current = true;
    setActiveInquiry(null);
    setMessages([]);
    setSelectedRole(
      currentUser?.role === "SUPPLIER"
        ? "SELLER"
        : currentUser?.role === "RESTAURANT"
          ? "BUYER"
          : null
    );
    setRegionConfirmed(false);
    setAlertStatus(null);
    setErrorMsg(null);
  };

  const triggerAdminAlert = async (params: {
    inquiryId: string;
    userRole: "BUYER" | "SELLER";
    region: string;
    userName: string;
    userEmail: string;
    message: string;
  }) => {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      DEFAULT_SUPABASE_PUBLISHABLE_KEY;

    const endpoint =
      CONFIGURED_ALERT_ENDPOINT.trim() ||
      `${supabaseUrl}/functions/v1/support-telegram-bot`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
        body: JSON.stringify({
          action: "notify-inquiry",
          ...params,
        }),
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json().catch(() => null);
      if (data) {
        if (data.telegram?.ok || data.email?.ok) {
          setAlertStatus({
            telegram: data.telegram,
            email: data.email,
          });
        } else {
          setAlertStatus({
            networkError:
              currentUser?.role === "ADMIN"
                ? data.telegram?.error ||
                  "문의는 DB에 저장되었습니다. Supabase Secrets에 TELEGRAM_BOT_TOKEN과 TELEGRAM_ADMIN_CHAT_IDS를 등록하면 텔레그램 실시간 알림이 동작합니다."
                : "문의가 운영자 1:1 답변 센터에 정상 접수되었습니다. 답변이 등록되면 이 채팅창에 바로 표시됩니다.",
          });
        }
      }
    } catch {
      setAlertStatus({
        networkError:
          "문의가 운영자 1:1 답변 센터에 정상 접수되었습니다. 답변이 등록되면 이 채팅창에 바로 표시됩니다.",
      });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !currentUser || !selectedRole || !regionConfirmed) return;

    const text = inputText.trim();
    setSending(true);
    setErrorMsg(null);

    try {
      let inquiry = activeInquiry;
      const normalizedEmail = currentUser.email.trim().toLowerCase();

      // 1. 문의 세션이 없으면 Supabase support_inquiries에 생성
      if (!inquiry) {
        const { data: createdInq, error: inqErr } = await supabase
          .from("support_inquiries")
          .insert({
            user_id: currentUser.id,
            user_email: normalizedEmail,
            user_name: currentUser.name,
            user_role: selectedRole,
            region: selectedRegionLabel,
            status: "OPEN",
            last_message_preview: text.slice(0, 120),
          })
          .select("*")
          .single();

        if (inqErr || !createdInq) {
          throw new Error(inqErr?.message || "문의 세션 생성에 실패했습니다.");
        }
        inquiry = createdInq as SupportInquiry;
        setActiveInquiry(inquiry);
      } else {
        const { error: updErr } = await supabase
          .from("support_inquiries")
          .update({
            status: "OPEN",
            last_message_preview: text.slice(0, 120),
            updated_at: new Date().toISOString(),
          })
          .eq("id", inquiry.id);

        if (updErr) {
          throw new Error(updErr.message || "문의 상태 갱신에 실패했습니다.");
        }
        setActiveInquiry({ ...inquiry, status: "OPEN" });
      }

      // 2. 메시지 저장 (support_messages)
      const { data: createdMsg, error: msgErr } = await supabase
        .from("support_messages")
        .insert({
          inquiry_id: inquiry.id,
          sender_type: "USER",
          sender_name: currentUser.name,
          sender_email: normalizedEmail,
          content: text,
          channel: "WEB",
        })
        .select("*")
        .single();

      if (msgErr || !createdMsg) {
        throw new Error(msgErr?.message || "메시지 저장에 실패했습니다.");
      }

      setMessages((prev) => [...prev, createdMsg as SupportMessage]);
      setInputText("");

      // 3. 관리자(2인 이메일 + 텔레그램 양방향 봇) 알림 비동기 발송
      void triggerAdminAlert({
        inquiryId: inquiry.id,
        userRole: inquiry.user_role,
        region: inquiry.region,
        userName: currentUser.name,
        userEmail: normalizedEmail,
        message: text,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "문의 전송 중 오류가 발생했습니다.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {/* 챗봇 팝업 패널 */}
      {isOpen && (
        <div className="w-[350px] sm:w-[390px] max-w-[calc(100vw-2rem)] bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
          {/* 상단 헤더 */}
          <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-blue-300" />
              </div>
              <div>
                <h3 className="text-sm font-black tracking-tight flex items-center gap-1.5">
                  <span>셀프바이어 1:1 문의 챗봇</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                </h3>
                <p className="text-[11px] text-blue-200">
                  {isLoggedIn
                    ? `${currentUser?.name}님 · 운영자 실시간 답변 연동`
                    : "로그인 후 1:1 상담을 시작할 수 있습니다"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {isLoggedIn && activeInquiry && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="새 문의 시작"
                  className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="챗봇 닫기"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 본문 영역 */}
          {!isLoggedIn ? (
            /* ==================== 비로그인: 로그인·회원가입 유도 화면 ==================== */
            <div className="p-6 space-y-5 bg-slate-50/70">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black">
                  <ShieldCheck className="w-3 h-3" />
                  <span>회원 전용 실시간 상담</span>
                </div>
                <p className="text-sm font-black text-slate-900 leading-snug">
                  로그인하시면 1:1 챗봇 문의 서비스를 이용하실 수 있습니다!
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  구매자(식당)·판매자(유통사) 구분과 거래 권역을 선택해 질문을 남겨주시면,
                  셀프바이어 운영팀이 확인 후 바로 이 채팅창으로 답변해 드립니다.
                </p>
              </div>

              <div className="space-y-2.5">
                <Link
                  href="/login"
                  onClick={() => setIsOpen(false)}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <LogIn className="w-4 h-4" />
                  <span>로그인하고 바로 문의하기</span>
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/restaurant/register"
                    onClick={() => setIsOpen(false)}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-orange-50 text-orange-700 border border-orange-200 font-bold text-[11px] flex items-center justify-center gap-1 transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>구매자 회원가입</span>
                  </Link>
                  <Link
                    href="/supplier/register"
                    onClick={() => setIsOpen(false)}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[11px] flex items-center justify-center gap-1 transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>판매자 회원가입</span>
                  </Link>
                </div>
                <Link
                  href="/find-account"
                  onClick={() => setIsOpen(false)}
                  className="block text-center text-[11px] font-bold text-slate-500 hover:text-blue-600 pt-1 underline"
                >
                  아이디·비밀번호를 잊으셨나요? 계정 찾기
                </Link>
              </div>
            </div>
          ) : (
            /* ==================== 로그인 완료: 단계별 챗봇 대화 화면 ==================== */
            <>
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/70 min-h-[300px] max-h-[430px]"
              >
                {loadingHistory ? (
                  <div className="flex items-center justify-center py-10 text-xs text-slate-400 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>이전 상담 내역을 불러오는 중...</span>
                  </div>
                ) : (
                  <>
                    {/* 봇 인사 & STEP 1: 구매자 vs 판매자 선택 */}
                    <div className="bg-white rounded-2xl rounded-tl-sm border border-slate-200 p-3.5 shadow-2xs space-y-2.5 text-xs">
                      <p className="font-bold text-slate-800 leading-relaxed">
                        안녕하세요, <strong>{currentUser?.name}</strong>님! 👋
                        <br />
                        먼저 <strong>구매자(식당)</strong>이신가요,{" "}
                        <strong>판매자(유통사)</strong>이신가요?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={Boolean(activeInquiry)}
                          onClick={() => setSelectedRole("BUYER")}
                          className={`py-2.5 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:cursor-default ${
                            selectedRole === "BUYER"
                              ? "bg-orange-500 text-white border-orange-600 shadow-xs"
                              : "bg-slate-50 hover:bg-orange-50 text-slate-700 border-slate-200"
                          }`}
                        >
                          <Store className="w-3.5 h-3.5" />
                          <span>구매자 (식당)</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(activeInquiry)}
                          onClick={() => setSelectedRole("SELLER")}
                          className={`py-2.5 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:cursor-default ${
                            selectedRole === "SELLER"
                              ? "bg-indigo-600 text-white border-indigo-700 shadow-xs"
                              : "bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200"
                          }`}
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>판매자 (유통사)</span>
                        </button>
                      </div>
                    </div>

                    {/* STEP 2: 거래 권역 선택 */}
                    {selectedRole && (
                      <div className="bg-white rounded-2xl rounded-tl-sm border border-slate-200 p-3.5 shadow-2xs space-y-2.5 text-xs">
                        <p className="font-bold text-slate-800 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>주로 거래하시는 권역을 선택해 주세요.</span>
                        </p>

                        {!regionConfirmed ? (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={sido}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setSido(next);
                                  const list = SIGNUP_REGION_DISTRICTS[next] || [];
                                  setDistrict(list[0] || "");
                                }}
                                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                              >
                                {SIDO_LIST.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={district}
                                onChange={(e) => setDistrict(e.target.value)}
                                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                              >
                                {(SIGNUP_REGION_DISTRICTS[sido] || []).map((d) => (
                                  <option key={d} value={d}>
                                    {d}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              onClick={() => setRegionConfirmed(true)}
                              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs cursor-pointer transition"
                            >
                              권역 선택 완료 ({selectedRegionLabel})
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 font-bold">
                            <span>
                              선택 권역: {activeInquiry?.region || selectedRegionLabel}
                            </span>
                            {!activeInquiry && (
                              <button
                                type="button"
                                onClick={() => setRegionConfirmed(false)}
                                className="text-[10px] underline cursor-pointer"
                              >
                                변경
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* STEP 3 안내 + 빠른 문의 칩 */}
                    {selectedRole && regionConfirmed && (
                      <div className="bg-white rounded-2xl rounded-tl-sm border border-slate-200 p-3.5 shadow-2xs text-xs text-slate-700 leading-relaxed space-y-2.5">
                        <div>
                          <p className="font-bold text-slate-900 mb-1">
                            무엇을 도와드릴까요? 💬
                          </p>
                          <p className="text-[11px] text-slate-500">
                            아래 입력창에 질문을 보내시면 <strong>운영관리자</strong>에게
                            실시간 알림이 전달되며, 답변이 달리면 이 채팅창에 바로 표시됩니다.
                          </p>
                        </div>
                        {messages.length === 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {QUICK_INQUIRY_TOPICS.map((topic) => (
                              <button
                                key={topic}
                                type="button"
                                onClick={() => setInputText(topic)}
                                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-[10px] font-bold text-slate-600 transition cursor-pointer"
                              >
                                {topic}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 실시간 대화 내역 */}
                    {messages.map((m) => {
                      const isUser = m.sender_type === "USER";
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                        >
                          <span className="text-[10px] font-bold text-slate-400 mb-0.5 px-1">
                            {isUser
                              ? m.sender_name
                              : `${m.sender_name} (${
                                  m.channel === "TELEGRAM" ? "실시간 답변" : "관리자 답변"
                                })`}
                          </span>
                          <div className={`flex items-end gap-1.5 max-w-[90%] ${isUser ? "flex-row-reverse" : "flex-row"}`}>
                            <div
                              className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                                isUser
                                  ? "bg-blue-600 text-white rounded-tr-sm font-medium"
                                  : "bg-emerald-600 text-white rounded-tl-sm font-medium shadow-xs"
                              }`}
                            >
                              {m.content}
                            </div>
                            <span className="text-[9px] text-slate-400 shrink-0 pb-0.5">
                              {formatBubbleTime(m.created_at)}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* 상담 종료 안내 */}
                    {activeInquiry?.status === "CLOSED" && (
                      <div className="p-3 rounded-xl bg-slate-200/70 border border-slate-300 text-[11px] text-slate-700 font-bold text-center">
                        상담이 종료되었습니다. 추가 문의가 필요하시면 메시지를 보내 다시 열 수 있습니다.
                      </div>
                    )}

                    {/* 접수 완료 안내 (일반 회원은 깔끔한 문구, 관리자는 전송 상세 표시) */}
                    {alertStatus && (
                      <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[10px] text-slate-600 space-y-1">
                        <div className="font-extrabold text-slate-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>
                            {currentUser?.role === "ADMIN"
                              ? "문의가 Supabase DB에 정상 접수되었습니다."
                              : "운영팀에 문의가 정상 접수되었습니다."}
                          </span>
                        </div>
                        {currentUser?.role === "ADMIN" && alertStatus.telegram && (
                          <p>
                            • 텔레그램 알림:{" "}
                            {alertStatus.telegram.ok
                              ? "전송 완료"
                              : `미발송 (${alertStatus.telegram.error})`}
                          </p>
                        )}
                        {currentUser?.role === "ADMIN" && alertStatus.email && (
                          <p>
                            • 관리자 이메일:{" "}
                            {alertStatus.email.ok
                              ? `전송 완료 (${(alertStatus.email.recipients || []).join(", ")})`
                              : `미발송 (${alertStatus.email.error})`}
                          </p>
                        )}
                        {currentUser?.role !== "ADMIN" && (
                          <p className="text-slate-500">
                            담당자 확인 후 답변이 등록되면 채팅 버튼에 알림 배지로 바로 안내해 드립니다.
                          </p>
                        )}
                        {currentUser?.role === "ADMIN" && alertStatus.networkError && (
                          <p className="text-slate-500">{alertStatus.networkError}</p>
                        )}
                      </div>
                    )}

                    {errorMsg && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 하단 메시지 입력창 */}
              <form
                onSubmit={handleSendMessage}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  disabled={!selectedRole || !regionConfirmed || sending}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    !selectedRole
                      ? "위에서 구매자/판매자를 먼저 선택해 주세요"
                      : !regionConfirmed
                        ? "위에서 거래 권역을 선택 완료해 주세요"
                        : "궁금한 내용을 입력해 주세요..."
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 text-xs disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!selectedRole || !regionConfirmed || !inputText.trim() || sending}
                  className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white transition cursor-pointer disabled:cursor-not-allowed shrink-0"
                  aria-label="문의 전송"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* 우측 하단 플로팅 실행 버튼 (미읽음 답변 빨간 배지 포함) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative group flex items-center gap-2.5 px-4 py-3.5 rounded-full bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xl shadow-blue-600/30 transition-all cursor-pointer"
        aria-label="1:1 문의 챗봇 열기"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="text-xs font-black tracking-tight">
          {isOpen ? "상담 닫기" : unreadCount > 0 ? "새 답변 도착" : "1:1 문의"}
        </span>
        {!isOpen && unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center shadow-md ring-2 ring-white animate-bounce">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}
