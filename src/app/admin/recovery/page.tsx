"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  fetchAdminRecoveryOverview,
  adminClearRecoveryLimits,
  issueAdminRecoverySession,
  getStoredAdminRecoveryToken,
  AdminRecoveryLogRow,
  AdminIncompleteMember,
  AdminRecoveryOverviewResponse,
} from "@/lib/supabase-auth";
import {
  KeyRound,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Unlock,
  Lock,
  Loader2,
  Users,
  Wallet,
  ExternalLink,
  Search,
} from "lucide-react";

const ACTION_LABELS: Record<string, { label: string; badge: string }> = {
  FIND_ID: {
    label: "아이디 찾기",
    badge: "bg-sky-500/20 text-sky-200 border-sky-400/30",
  },
  SEND_RESET_SMS_OTP: {
    label: "SMS 인증 발송",
    badge: "bg-blue-500/20 text-blue-200 border-blue-400/30",
  },
  VERIFY_RESET_SMS_OTP: {
    label: "SMS 인증 검증",
    badge: "bg-indigo-500/20 text-indigo-200 border-indigo-400/30",
  },
  SEND_RESET_EMAIL: {
    label: "이메일 재설정 발송",
    badge: "bg-slate-500/20 text-slate-200 border-slate-400/30",
  },
  VERIFY_RESET_OTP: {
    label: "이메일 OTP 검증",
    badge: "bg-slate-500/20 text-slate-200 border-slate-400/30",
  },
  COMPLETE_RESET: {
    label: "비밀번호 변경 완료",
    badge: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
  },
  ADMIN_AUTH: {
    label: "관리자 보안인증",
    badge: "bg-purple-500/20 text-purple-200 border-purple-400/30",
  },
  ADMIN_UPDATE_MEMBER: {
    label: "관리자 정보수정",
    badge: "bg-amber-500/20 text-amber-200 border-amber-400/30",
  },
  ADMIN_RESET_PASSWORD: {
    label: "관리자 비번초기화",
    badge: "bg-orange-500/20 text-orange-200 border-orange-400/30",
  },
  ADMIN_CLEAR_LIMITS: {
    label: "관리자 차단해제",
    badge: "bg-teal-500/20 text-teal-200 border-teal-400/30",
  },
};

function formatKstDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export default function AdminRecoveryLogsPage() {
  const [hasToken, setHasToken] = useState(false);
  const [unlockPw, setUnlockPw] = useState("");
  const [unlockLoading, setUnlockLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminRecoveryOverviewResponse | null>(
    null
  );

  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [resultFilter, setResultFilter] = useState<"ALL" | "SUCCESS" | "FAIL">(
    "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");

  // CS 빠른 차단 해제 상태
  const [clearTarget, setClearTarget] = useState("");
  const [clearBusy, setClearBusy] = useState(false);
  const [clearNotice, setClearNotice] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    const token = getStoredAdminRecoveryToken();
    if (!token) {
      setHasToken(false);
      return;
    }
    setHasToken(true);
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminRecoveryOverview(150);
      if (!res.ok) {
        if (res.error?.includes("세션") || res.error?.includes("인증")) {
          setHasToken(false);
        }
        setErrorMsg(res.error || "계정복구 감사 로그를 불러오지 못했습니다.");
        return;
      }
      setOverview(res);
    } catch {
      setErrorMsg("서버와 통신하는 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPw) return;
    setUnlockLoading(true);
    setErrorMsg(null);
    try {
      const res = await issueAdminRecoverySession("richman2561", unlockPw);
      if (!res.ok) {
        setErrorMsg(res.error || "관리자 보안 인증에 실패했습니다.");
        return;
      }
      setUnlockPw("");
      setHasToken(true);
      await loadOverview();
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleQuickClearLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = clearTarget.trim();
    if (!raw) return;
    setClearBusy(true);
    setClearNotice(null);
    setErrorMsg(null);
    try {
      const isEmail = raw.includes("@");
      const res = await adminClearRecoveryLimits({
        email: isEmail ? raw : undefined,
        phone: isEmail ? undefined : raw,
      });
      if (!res.ok) {
        setErrorMsg(res.error || "차단 해제에 실패했습니다.");
        return;
      }
      setClearNotice(res.message || "차단이 해제되었습니다.");
      setClearTarget("");
      await loadOverview();
    } finally {
      setClearBusy(false);
    }
  };

  const filteredLogs = useMemo<AdminRecoveryLogRow[]>(() => {
    const rows = overview?.logs || [];
    return rows.filter((row) => {
      if (actionFilter !== "ALL" && row.action !== actionFilter) return false;
      if (resultFilter === "SUCCESS" && !row.success) return false;
      if (resultFilter === "FAIL" && row.success) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = `${row.action} ${row.target_email_masked || ""} ${
          row.detail || ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [overview?.logs, actionFilter, resultFilter, searchQuery]);

  const stats = overview?.stats;
  const incompleteMembers: AdminIncompleteMember[] =
    overview?.incompleteMembers || [];

  return (
    <div className="space-y-6 text-slate-100">
      {/* 상단 헤더 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-blue-900/80 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-[11px] font-black mb-1.5">
            <KeyRound className="w-3.5 h-3.5 text-blue-300" />
            <span>계정복구 · SMS 발송 감사 &amp; 보안 관제</span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            아이디 찾기 · SMS 비밀번호 재설정 백데이터 모니터
          </h1>
          <p className="text-xs text-blue-200/80 mt-1">
            Solapi SMS 발송량·예상 과금, OTP 실패·무차별 시도 탐지, 회원 복구 정합성 및 CS 차단 해제를 실시간으로 관리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/members"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-900/80 hover:bg-blue-800 border border-blue-700 text-blue-100 text-xs font-bold transition"
          >
            <Users className="w-3.5 h-3.5" />
            <span>회원명부·정보수정</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading || !hasToken}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-black transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>새로고침</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-500/60 text-rose-200 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 관리자 보안 세션 미연결 시 잠금 해제 카드 */}
      {!hasToken ? (
        <div className="max-w-md mx-auto bg-[#0e274d] border border-blue-800 rounded-3xl p-7 space-y-5 shadow-xl">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center mx-auto text-blue-300">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black text-white">
              관리자 보안 세션 연결
            </h2>
            <p className="text-xs text-blue-200/80 leading-relaxed">
              감사 로그 조회 및 CS 차단 해제는 서버 측 관리자 보안 토큰 검증 후 접근할 수 있습니다.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3">
            <input
              type="password"
              value={unlockPw}
              onChange={(e) => setUnlockPw(e.target.value)}
              placeholder="운영관리자 비밀번호 입력"
              className="w-full px-3.5 py-3 rounded-xl border border-blue-700 bg-blue-950/70 text-white text-sm font-mono focus:outline-none focus:border-blue-400"
            />
            <button
              type="submit"
              disabled={unlockLoading || !unlockPw}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {unlockLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>감사 로그 및 CS 제어 열기</span>
            </button>
          </form>
        </div>
      ) : (
        <>
          {/* Solapi 실발송 연동 상태 배너 */}
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              overview?.solapiConfigured
                ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-100"
                : "bg-amber-950/50 border-amber-500/40 text-amber-100"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {overview?.solapiConfigured ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs space-y-0.5">
                <p className="font-black text-sm">
                  {overview?.solapiConfigured
                    ? "Solapi 실제 SMS 문자 발송 활성화됨"
                    : "현재 SMS 테스트 시뮬레이션 모드 동작 중 (Solapi 키 미등록)"}
                </p>
                <p className="opacity-85">
                  {overview?.solapiConfigured
                    ? "비밀번호 찾기 시 가입자의 휴대폰으로 6자리 SMS 인증번호가 실시간 발송됩니다."
                    : "Supabase Edge Function Secrets에 SOLAPI_API_KEY, SOLAPI_API_SECRET, SOLAPI_SENDER_PHONE을 등록하면 코드 수정 없이 즉시 실발송됩니다."}
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-black shrink-0 self-start sm:self-center ${
                overview?.solapiConfigured
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                  : "bg-amber-500/20 text-amber-300 border border-amber-400/40"
              }`}
            >
              {overview?.solapiConfigured ? "LIVE SMS" : "TEST MODE"}
            </span>
          </div>

          {/* 4대 KPI 카드 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#0e274d] border border-blue-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-blue-300 font-bold">
                <span>오늘 SMS 발송 (KST)</span>
                <MessageSquareText className="w-4 h-4 text-blue-400" />
              </div>
              <p className="text-2xl font-black text-white">
                {stats?.todaySmsReal ?? 0}
                <span className="text-xs font-bold text-blue-300 ml-1">건 (실발송)</span>
              </p>
              <p className="text-[11px] text-blue-300/80">
                오늘 테스트 발송: {stats?.todaySmsTest ?? 0}건
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#0e274d] border border-blue-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-blue-300 font-bold">
                <span>이번 달 SMS 예상 과금</span>
                <Wallet className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-black text-emerald-300">
                {(stats?.monthEstimatedCostKrw ?? 0).toLocaleString()}원
              </p>
              <p className="text-[11px] text-blue-300/80">
                실발송 {stats?.monthSmsReal ?? 0}건 (건당 약 18원 기준) · 테스트 {stats?.monthSmsTest ?? 0}건
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#0e274d] border border-blue-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-blue-300 font-bold">
                <span>최근 24시간 보안·오류</span>
                <ShieldAlert className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-black text-amber-300">
                OTP 실패 {stats?.last24hFailedOtp ?? 0}건
              </p>
              <p className="text-[11px] text-blue-300/80">
                솔라피 오류 {stats?.last24hSolapiErrors ?? 0}건 · 아이디조회 실패 {stats?.last24hFindIdFail ?? 0}/{stats?.last24hFindIdTotal ?? 0}건
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#0e274d] border border-blue-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-blue-300 font-bold">
                <span>회원 복구정보 정합성</span>
                <Users className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl font-black text-white">
                {stats?.readyForFindId ?? 0} / {stats?.totalMembers ?? 0}
                <span className="text-xs font-bold text-emerald-300 ml-1.5">정상</span>
              </p>
              <p className="text-[11px] text-blue-300/80">
                SMS 가능 {stats?.readyForSmsReset ?? 0}명 · 누락 위험 {stats?.incompleteCount ?? 0}명
              </p>
            </div>
          </div>

          {/* 복구정보 누락 회원 경고 (누락 시에만 표시) */}
          {incompleteMembers.length > 0 && (
            <div className="p-5 rounded-2xl bg-rose-950/40 border border-rose-500/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-black text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <span>계정복구 필수 정보 누락 회원 ({incompleteMembers.length}명)</span>
                </h2>
                <Link
                  href="/admin/members"
                  className="text-xs font-bold text-rose-200 hover:underline inline-flex items-center gap-1"
                >
                  <span>회원명부에서 바로 보완하기</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {incompleteMembers.map((m) => (
                  <div
                    key={m.email}
                    className="p-3 rounded-xl bg-slate-950/60 border border-rose-500/30 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {m.companyName || "(상호 미입력)"} · {m.email}
                      </p>
                      <p className="text-[11px] text-rose-300 mt-0.5">
                        누락 항목: {m.missing.join(", ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CS 빠른 차단(Rate Limit)·쿨다운 해제 */}
          <div className="p-5 rounded-2xl bg-[#0e274d] border border-blue-800 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Unlock className="w-4 h-4 text-amber-400" />
                <span>CS 빠른 SMS 발송 한도 · 오입력 차단 해제</span>
              </h2>
              <span className="text-[11px] text-blue-300">
                10분 5회 발송 제한 또는 5회 오입력으로 막힌 회원을 즉시 해제합니다.
              </span>
            </div>

            {clearNotice && (
              <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{clearNotice}</span>
              </div>
            )}

            <form
              onSubmit={handleQuickClearLimits}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={clearTarget}
                onChange={(e) => setClearTarget(e.target.value)}
                placeholder="회원 이메일(예: salon@soonra.com) 또는 휴대폰 번호(예: 010-8888-9999)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-blue-700 bg-blue-950/70 text-white text-xs placeholder:text-blue-400/60 focus:outline-none focus:border-blue-400"
              />
              <button
                type="submit"
                disabled={clearBusy || !clearTarget.trim()}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {clearBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Unlock className="w-3.5 h-3.5" />
                )}
                <span>차단 즉시 해제</span>
              </button>
            </form>
          </div>

          {/* 감사 로그 테이블 */}
          <div className="rounded-2xl bg-[#0e274d] border border-blue-800 overflow-hidden shadow-lg">
            <div className="p-4 border-b border-blue-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <h2 className="text-sm font-black text-white">
                계정복구 · SMS 발송 감사 로그 ({filteredLogs.length}건)
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-blue-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="이메일 / 상세 로그 검색..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-blue-700 bg-blue-950/70 text-xs text-white placeholder:text-blue-400/60 focus:outline-none focus:border-blue-400"
                  />
                </div>

                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-700 bg-blue-950 text-xs text-blue-100 font-bold focus:outline-none focus:border-blue-400"
                >
                  <option value="ALL">전체 이벤트</option>
                  <option value="FIND_ID">아이디 찾기</option>
                  <option value="SEND_RESET_SMS_OTP">SMS 인증 발송</option>
                  <option value="VERIFY_RESET_SMS_OTP">SMS 인증 검증</option>
                  <option value="COMPLETE_RESET">비밀번호 변경 완료</option>
                  <option value="ADMIN_UPDATE_MEMBER">관리자 정보수정</option>
                  <option value="ADMIN_RESET_PASSWORD">관리자 비번초기화</option>
                  <option value="ADMIN_CLEAR_LIMITS">관리자 차단해제</option>
                </select>

                <select
                  value={resultFilter}
                  onChange={(e) =>
                    setResultFilter(e.target.value as "ALL" | "SUCCESS" | "FAIL")
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-blue-700 bg-blue-950 text-xs text-blue-100 font-bold focus:outline-none focus:border-blue-400"
                >
                  <option value="ALL">성공/실패 전체</option>
                  <option value="SUCCESS">성공만</option>
                  <option value="FAIL">실패만</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-blue-950/80 border-b border-blue-800 text-blue-300 text-[11px] font-bold">
                    <th className="py-2.5 px-4 whitespace-nowrap">시각 (KST)</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">이벤트 유형</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">대상 계정 (마스킹)</th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-center">결과</th>
                    <th className="py-2.5 px-4">상세 내용 (솔라피/사유)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-900/60">
                  {loading && filteredLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-blue-300/70"
                      >
                        로그를 불러오는 중입니다...
                      </td>
                    </tr>
                  ) : filteredLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-blue-300/70"
                      >
                        조건에 해당하는 계정복구 로그가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((row) => {
                      const meta = ACTION_LABELS[row.action] || {
                        label: row.action,
                        badge: "bg-slate-500/20 text-slate-200 border-slate-400/30",
                      };
                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-blue-900/30 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono text-[11px] text-blue-200 whitespace-nowrap">
                            {formatKstDateTime(row.created_at)}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-black ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-xs text-white whitespace-nowrap">
                            {row.target_email_masked || "-"}
                          </td>
                          <td className="py-2.5 px-4 text-center whitespace-nowrap">
                            {row.success ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                                <CheckCircle2 className="w-3 h-3" />
                                성공
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-black">
                                <XCircle className="w-3 h-3" />
                                실패
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-blue-200/80 break-all">
                            {row.detail || "-"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
