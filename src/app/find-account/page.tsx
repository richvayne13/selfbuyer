"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  findAccountId,
  requestPasswordReset,
  verifyResetOtp,
  verifyBusinessForPasswordReset,
  completePasswordResetWithToken,
  FindIdMatch,
} from "@/lib/supabase-auth";
import { BidTableLogoIcon } from "@/components/layout/BidTableLogo";
import {
  Search,
  KeyRound,
  Mail,
  Building2,
  Phone,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  UtensilsCrossed,
  Truck,
  Timer,
} from "lucide-react";

function formatBizNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}

function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function FindAccountContent() {
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "password" ? "password" : "id";

  const [activeTab, setActiveTab] = useState<"id" | "password">(initialTab);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "password" || t === "id") {
      setActiveTab(t);
    }
  }, [searchParams]);

  // =======================================================================
  // Tab 1: 아이디 찾기 상태
  // =======================================================================
  const [findRole, setFindRole] = useState<"ALL" | "RESTAURANT" | "SUPPLIER">("ALL");
  const [findMethod, setFindMethod] = useState<"phone" | "biz">("phone");
  const [companyNameOrRep, setCompanyNameOrRep] = useState("");
  const [findBizNumber, setFindBizNumber] = useState("");
  const [findPhone, setFindPhone] = useState("");
  const [findLoading, setFindLoading] = useState(false);
  const [findError, setFindError] = useState<string | null>(null);
  const [findSearched, setFindSearched] = useState(false);
  const [findMatches, setFindMatches] = useState<FindIdMatch[]>([]);

  // =======================================================================
  // Tab 2: 비밀번호 찾기/재설정 상태
  // =======================================================================
  type PwStep = "START" | "VERIFY_OTP" | "SENT_LINK" | "VERIFY_BIZ" | "NEW_PASSWORD" | "DONE";
  const [pwMethod, setPwMethod] = useState<"phone_biz" | "email">("phone_biz");
  const [pwStep, setPwStep] = useState<PwStep>("START");
  const [pwEmail, setPwEmail] = useState("");
  const [bridgeMatch, setBridgeMatch] = useState<FindIdMatch | null>(null);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwNotice, setPwNotice] = useState<string | null>(null);

  // OTP 인증 상태
  const [otpCode, setOtpCode] = useState("");
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(600);

  // 휴대폰·사업자 본인확인 상태 (무료 3중 일치 검증)
  const [verifyCompanyName, setVerifyCompanyName] = useState("");
  const [verifyBizNumber, setVerifyBizNumber] = useState("");
  const [verifyPhone, setVerifyPhone] = useState("");
  const [hasPhoneOnFile, setHasPhoneOnFile] = useState(true);

  // 최종 비밀번호 설정 상태
  const [verifiedToken, setVerifiedToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [resetDoneEmail, setResetDoneEmail] = useState("");

  useEffect(() => {
    if (pwStep !== "VERIFY_OTP" || otpSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setOtpSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [pwStep, otpSecondsLeft]);

  const resetRedirectUrl = useMemo(() => {
    if (typeof window === "undefined") return undefined;
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    return `${window.location.origin}${basePath}/reset-password/`;
  }, []);

  const handleFindIdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFindError(null);
    setFindSearched(false);

    if (companyNameOrRep.trim().length < 2) {
      setFindError("상호명 또는 대표자명을 2자 이상 입력해 주세요.");
      return;
    }
    const bizDigits = findBizNumber.replace(/\D/g, "");
    const phoneDigits = findPhone.replace(/\D/g, "");
    if (findMethod === "phone" && phoneDigits.length < 9) {
      setFindError("가입 시 등록한 휴대폰 번호를 정확히 입력해 주세요.");
      return;
    }
    if (findMethod === "biz" && bizDigits.length < 8) {
      setFindError("사업자등록번호를 정확히 입력해 주세요.");
      return;
    }

    setFindLoading(true);
    try {
      const res = await findAccountId({
        role: findRole,
        companyNameOrRep: companyNameOrRep.trim(),
        businessNumber: findMethod === "biz" ? bizDigits : undefined,
        phone: findMethod === "phone" ? phoneDigits : undefined,
      });

      if (!res.ok) {
        setFindError(res.error || "아이디 조회 중 오류가 발생했습니다.");
        setFindMatches([]);
        return;
      }

      setFindMatches(res.matches || []);
      setFindSearched(true);
    } catch {
      setFindError("서버와 통신하는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setFindLoading(false);
    }
  };

  const startPasswordResetFromMatch = async (match: FindIdMatch) => {
    setActiveTab("password");
    setBridgeMatch(match);
    setPwEmail("");
    setPwError(null);
    setPwNotice(null);
    setHasPhoneOnFile(match.hasPhoneOnFile);
    setVerifyCompanyName(match.companyName);
    setPwLoading(true);
    try {
      const res = await requestPasswordReset({
        bridgeToken: match.bridgeToken,
        redirectTo: resetRedirectUrl,
      });
      handleResetRequestResponse(res, match.maskedEmail);
    } catch {
      setPwError("비밀번호 재설정 요청 중 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleResetRequestResponse = (
    res: Awaited<ReturnType<typeof requestPasswordReset>>,
    fallbackMasked?: string
  ) => {
    if (!res.ok) {
      setPwError(res.error || "비밀번호 재설정 요청을 처리할 수 없습니다.");
      return;
    }

    setHasPhoneOnFile(Boolean(res.hasPhoneOnFile));
    if (res.companyName && !verifyCompanyName) {
      setVerifyCompanyName(res.companyName);
    }

    const masked = res.maskedEmail || fallbackMasked || "";
    if (res.mode === "OTP_EMAIL") {
      setOtpCode("");
      setOtpSecondsLeft((res.expiresInMinutes || 10) * 60);
      setPwNotice(`${masked} 주소로 6자리 인증번호가 발송되었습니다.`);
      setPwStep("VERIFY_OTP");
    } else if (res.mode === "RECOVERY_LINK_EMAIL") {
      setPwNotice(`${masked} 주소로 비밀번호 재설정 링크 메일을 발송했습니다.`);
      setPwStep("SENT_LINK");
    } else {
      setPwNotice(
        `${masked} 계정이 확인되었습니다. 가입 시 등록한 ${
          res.hasPhoneOnFile ? "휴대폰 번호 및 사업자 정보" : "사업자 등록 정보"
        } 본인확인 후 바로 비밀번호를 재설정할 수 있습니다.`
      );
      setPwStep("VERIFY_BIZ");
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwNotice(null);

    if (!bridgeMatch && (!pwEmail.trim() || !pwEmail.includes("@"))) {
      setPwError("가입하신 이메일 주소를 정확히 입력해 주세요.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await requestPasswordReset({
        email: bridgeMatch ? undefined : pwEmail.trim().toLowerCase(),
        bridgeToken: bridgeMatch?.bridgeToken,
        redirectTo: resetRedirectUrl,
      });
      handleResetRequestResponse(res);
    } catch {
      setPwError("서버와 통신하는 중 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    const digits = otpCode.replace(/\D/g, "");
    if (digits.length !== 6) {
      setPwError("6자리 인증번호를 입력해 주세요.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await verifyResetOtp({
        email: bridgeMatch ? undefined : pwEmail.trim().toLowerCase(),
        bridgeToken: bridgeMatch?.bridgeToken,
        code: digits,
      });
      if (!res.ok || !res.verifiedToken) {
        setPwError(res.error || "인증번호 검증에 실패했습니다.");
        return;
      }
      setVerifiedToken(res.verifiedToken);
      setPwNotice("이메일 인증이 완료되었습니다. 새 비밀번호를 설정해 주세요.");
      setPwStep("NEW_PASSWORD");
    } catch {
      setPwError("인증번호 확인 중 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleVerifyPhoneBusinessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);

    const phoneDigits = verifyPhone.replace(/\D/g, "");
    const bizDigits = verifyBizNumber.replace(/\D/g, "");
    const requirePhone = pwStep === "START" || hasPhoneOnFile;

    if (requirePhone && phoneDigits.length < 9) {
      setPwError("가입 시 등록한 휴대폰 번호를 정확히 입력해 주세요.");
      return;
    }
    if (!verifyCompanyName.trim()) {
      setPwError("가입 시 등록한 상호명을 입력해 주세요.");
      return;
    }
    if (bizDigits.length < 8) {
      setPwError("사업자등록번호를 정확히 입력해 주세요.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await verifyBusinessForPasswordReset({
        email: bridgeMatch
          ? undefined
          : pwEmail.trim()
            ? pwEmail.trim().toLowerCase()
            : undefined,
        bridgeToken: bridgeMatch?.bridgeToken,
        companyName: verifyCompanyName.trim(),
        businessNumber: bizDigits,
        phone: phoneDigits || undefined,
      });
      if (!res.ok || !res.verifiedToken) {
        setPwError(res.error || "본인확인에 실패했습니다.");
        return;
      }
      setVerifiedToken(res.verifiedToken);
      setPwNotice(
        `${res.maskedEmail || ""} 본인확인이 완료되었습니다. 새 비밀번호를 입력해 주세요.`
      );
      setPwStep("NEW_PASSWORD");
    } catch {
      setPwError("본인확인 처리 중 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleCompleteNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);

    if (newPassword.length < 6) {
      setPwError("새 비밀번호는 최소 6자 이상 입력해 주세요.");
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setPwError("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await completePasswordResetWithToken({
        verifiedToken,
        newPassword,
      });
      if (!res.ok) {
        setPwError(res.error || "비밀번호 변경에 실패했습니다.");
        return;
      }
      setResetDoneEmail(res.maskedEmail || pwEmail || bridgeMatch?.maskedEmail || "");
      setPwStep("DONE");
    } catch {
      setPwError("비밀번호 변경 중 서버 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const resetPasswordFlow = () => {
    setPwStep("START");
    setBridgeMatch(null);
    setPwError(null);
    setPwNotice(null);
    setVerifiedToken("");
    setNewPassword("");
    setNewPasswordConfirm("");
    setOtpCode("");
    setVerifyBizNumber("");
    setVerifyPhone("");
    setHasPhoneOnFile(true);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center px-4 py-12 bg-gray-50/50">
      <div className="w-full max-w-md bg-white rounded-3xl border border-gray-200 shadow-xl p-7 sm:p-8 space-y-6">
        {/* 상단 헤더 */}
        <div className="text-center flex flex-col items-center">
          <BidTableLogoIcon size="lg" className="mb-2 shadow-lg" />
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black mt-0.5">
            <ShieldCheck className="w-3 h-3" />
            <span>무료 본인확인 · Supabase 실시간 계정 복구</span>
          </span>
          <h1 className="text-2xl font-black text-gray-900 mt-1.5">
            {activeTab === "id" ? "아이디(이메일) 찾기" : "비밀번호 찾기"}
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            {activeTab === "id"
              ? "유료 문자 인증 없이 등록된 휴대폰 또는 사업자번호로 즉시 조회합니다."
              : "등록된 휴대폰·사업자 정보 또는 이메일 인증으로 안전하게 재설정합니다."}
          </p>
        </div>

        {/* 메인 탭 전환 */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-gray-100 rounded-2xl">
          <button
            type="button"
            onClick={() => setActiveTab("id")}
            className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "id"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>아이디 찾기</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("password")}
            className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "password"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>비밀번호 찾기</span>
          </button>
        </div>

        {/* ================================================================= */}
        {/* TAB 1: 아이디 찾기                                                */}
        {/* ================================================================= */}
        {activeTab === "id" && (
          <div className="space-y-4">
            {findError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{findError}</span>
              </div>
            )}

            {/* 조회 수단 선택: 휴대폰 번호 / 사업자등록번호 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setFindMethod("phone");
                  setFindError(null);
                }}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  findMethod === "phone"
                    ? "border-blue-500 bg-blue-50/70 text-blue-800"
                    : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>휴대폰 번호로 찾기</span>
                </div>
                <p className="text-[10px] opacity-80 mt-0.5">가입 연락처 일치 확인</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFindMethod("biz");
                  setFindError(null);
                }}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  findMethod === "biz"
                    ? "border-blue-500 bg-blue-50/70 text-blue-800"
                    : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>사업자번호로 찾기</span>
                </div>
                <p className="text-[10px] opacity-80 mt-0.5">사업자등록번호 대조</p>
              </button>
            </div>

            <form onSubmit={handleFindIdSubmit} className="space-y-3.5">
              {/* 회원 유형 */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-gray-700">
                  회원 구분
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { value: "ALL", label: "전체" },
                    { value: "RESTAURANT", label: "구매자(식당)" },
                    { value: "SUPPLIER", label: "판매자(유통사)" },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() =>
                        setFindRole(item.value as "ALL" | "RESTAURANT" | "SUPPLIER")
                      }
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        findRole === item.value
                          ? "bg-blue-50 border-blue-500 text-blue-700"
                          : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 상호명 / 대표자명 */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-gray-700">
                  상호명 또는 대표자명 <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={companyNameOrRep}
                    onChange={(e) => setCompanyNameOrRep(e.target.value)}
                    placeholder="예: 살롱순라 또는 홍길동"
                    className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              {findMethod === "phone" ? (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700">
                    등록된 휴대폰 번호 <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={findPhone}
                      onChange={(e) => setFindPhone(formatPhoneInput(e.target.value))}
                      placeholder="010-0000-0000"
                      className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700">
                    사업자등록번호 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={findBizNumber}
                    onChange={(e) => setFindBizNumber(formatBizNumberInput(e.target.value))}
                    placeholder="000-00-00000"
                    className="w-full px-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={findLoading}
                className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {findLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>{findLoading ? "회원 DB 조회 중..." : "아이디 찾기"}</span>
              </button>
            </form>

            {/* 조회 결과 */}
            {findSearched && (
              <div className="pt-2 space-y-2.5">
                {findMatches.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-center space-y-1.5">
                    <p className="text-xs font-bold text-gray-700">
                      일치하는 계정을 찾을 수 없습니다.
                    </p>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      입력하신 상호명(대표자명)과 {findMethod === "phone" ? "휴대폰 번호" : "사업자등록번호"}를 다시 확인하시거나 다른 조회 방식으로 시도해 주세요.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>일치하는 계정 {findMatches.length}건을 찾았습니다.</span>
                    </p>
                    {findMatches.map((m, idx) => (
                      <div
                        key={`${m.maskedEmail}-${idx}`}
                        className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                                m.role === "SUPPLIER"
                                  ? "bg-indigo-100 text-indigo-700"
                                  : "bg-orange-100 text-orange-700"
                              }`}
                            >
                              {m.role === "SUPPLIER" ? (
                                <Truck className="w-3 h-3" />
                              ) : (
                                <UtensilsCrossed className="w-3 h-3" />
                              )}
                              <span>
                                {m.role === "SUPPLIER" ? "판매자(유통사)" : "구매자(식당)"}
                              </span>
                            </span>
                            <p className="text-base font-black text-gray-900 mt-1.5">
                              {m.maskedEmail}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {m.companyName} · 가입일{" "}
                              {m.createdAt ? String(m.createdAt).slice(0, 10) : "-"}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            href="/login"
                            className="py-2.5 px-3 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 font-bold text-xs text-center transition-colors"
                          >
                            로그인하기
                          </Link>
                          <button
                            type="button"
                            onClick={() => startPasswordResetFromMatch(m)}
                            className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <span>비밀번호 재설정</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: 비밀번호 찾기 / 재설정                                     */}
        {/* ================================================================= */}
        {activeTab === "password" && (
          <div className="space-y-4">
            {pwNotice && pwStep !== "DONE" && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{pwNotice}</span>
              </div>
            )}

            {pwError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwError}</span>
              </div>
            )}

            {/* STEP 1: 무료 방식 선택 (휴대폰·사업자 3중 확인 vs 이메일 인증) */}
            {pwStep === "START" && (
              <div className="space-y-4">
                {bridgeMatch && (
                  <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold text-blue-600">
                        아이디 찾기로 선택된 계정
                      </p>
                      <p className="text-sm font-black text-gray-900">
                        {bridgeMatch.maskedEmail} ({bridgeMatch.companyName})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetPasswordFlow}
                      className="text-[11px] font-bold text-gray-500 hover:text-gray-800 underline cursor-pointer"
                    >
                      직접 입력
                    </button>
                  </div>
                )}

                {!bridgeMatch && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPwMethod("phone_biz");
                        setPwError(null);
                      }}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        pwMethod === "phone_biz"
                          ? "border-emerald-500 bg-emerald-50/70 text-emerald-800"
                          : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-black">
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>휴대폰·사업자 확인</span>
                      </div>
                      <p className="text-[10px] opacity-80 mt-0.5">0원 즉시 본인확인</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPwMethod("email");
                        setPwError(null);
                      }}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        pwMethod === "email"
                          ? "border-blue-500 bg-blue-50/70 text-blue-800"
                          : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-black">
                        <Mail className="w-3.5 h-3.5" />
                        <span>이메일 인증 찾기</span>
                      </div>
                      <p className="text-[10px] opacity-80 mt-0.5">이메일 재설정 링크</p>
                    </button>
                  </div>
                )}

                {/* 방식 A: 등록 휴대폰 + 상호명 + 사업자번호 무료 3중 확인 */}
                {!bridgeMatch && pwMethod === "phone_biz" && (
                  <form onSubmit={handleVerifyPhoneBusinessSubmit} className="space-y-3">
                    <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-[11px] text-gray-600 leading-relaxed">
                      유료 문자(SMS) 인증 없이 가입 시 등록한 <strong>휴대폰 번호·상호명·사업자등록번호</strong> 3가지 정보가 모두 일치하면 즉시 비밀번호를 변경합니다.
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-700">
                        등록된 휴대폰 번호 <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={verifyPhone}
                          onChange={(e) => setVerifyPhone(formatPhoneInput(e.target.value))}
                          placeholder="010-0000-0000"
                          className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-emerald-500 rounded-xl text-sm focus:outline-none placeholder:text-gray-300"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-700">
                        상호명 (또는 대표자명) <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                        <input
                          type="text"
                          value={verifyCompanyName}
                          onChange={(e) => setVerifyCompanyName(e.target.value)}
                          placeholder="가입 시 등록한 상호명"
                          className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-emerald-500 rounded-xl text-sm focus:outline-none placeholder:text-gray-300"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-700">
                        사업자등록번호 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={verifyBizNumber}
                        onChange={(e) => setVerifyBizNumber(formatBizNumberInput(e.target.value))}
                        placeholder="000-00-00000"
                        className="w-full px-3.5 py-3 border border-gray-200 focus:border-emerald-500 rounded-xl text-sm focus:outline-none placeholder:text-gray-300"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-700">
                        가입 이메일 <span className="text-gray-400 font-normal">(선택 - 중복 정보 구분용)</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                        <input
                          type="email"
                          value={pwEmail}
                          onChange={(e) => setPwEmail(e.target.value)}
                          placeholder="기억나시는 경우에만 입력"
                          className="w-full pl-10 pr-3.5 py-2.5 border border-gray-200 focus:border-emerald-500 rounded-xl text-xs focus:outline-none placeholder:text-gray-300"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={pwLoading}
                      className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {pwLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>
                        {pwLoading ? "등록 정보 대조 중..." : "휴대폰·사업자 본인확인"}
                      </span>
                    </button>
                  </form>
                )}

                {/* 방식 B: 이메일 입력 후 재설정 */}
                {(bridgeMatch || pwMethod === "email") && (
                  <form onSubmit={handleRequestPasswordReset} className="space-y-4">
                    {!bridgeMatch && (
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-gray-700">
                          가입하신 이메일(아이디)
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                          <input
                            type="email"
                            value={pwEmail}
                            onChange={(e) => setPwEmail(e.target.value)}
                            placeholder="example@company.com"
                            className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={pwLoading}
                      className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {pwLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      <span>
                        {pwLoading ? "계정 확인 및 처리 중..." : "이메일로 재설정 진행"}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* STEP 2A: 이메일 6자리 OTP 입력 */}
            {pwStep === "VERIFY_OTP" && (
              <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-gray-700">
                      이메일 인증번호 (6자리)
                    </label>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-600">
                      <Timer className="w-3.5 h-3.5" />
                      <span>{formatTimer(otpSecondsLeft)}</span>
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="인증번호 6자리 입력"
                    className="w-full px-4 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-center tracking-[0.4em] font-black text-lg focus:outline-none transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={pwLoading || otpSecondsLeft <= 0}
                  className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pwLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>인증번호 확인</span>
                </button>

                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1">
                  <button
                    type="button"
                    onClick={() => setPwStep("VERIFY_BIZ")}
                    className="font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    휴대폰·사업자 정보 본인확인으로 전환
                  </button>
                  <button
                    type="button"
                    onClick={resetPasswordFlow}
                    className="hover:underline cursor-pointer"
                  >
                    처음으로
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2B: Supabase 재설정 링크 메일 발송 완료 */}
            {pwStep === "SENT_LINK" && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-gray-700 space-y-2 leading-relaxed">
                  <p className="font-bold text-blue-900">
                    메일함에서 비밀번호 재설정 링크를 클릭해 주세요.
                  </p>
                  <p>
                    링크를 클릭하면 새 비밀번호 설정 화면으로 바로 이동합니다. 스팸함도 함께 확인해 주세요.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPwError(null);
                      setPwNotice(
                        "이메일 확인이 어려운 경우, 가입 시 등록한 휴대폰·사업자 정보 본인확인으로 비밀번호를 재설정할 수 있습니다."
                      );
                      setPwStep("VERIFY_BIZ");
                    }}
                    className="w-full py-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    메일이 오지 않나요? 휴대폰·사업자 본인확인으로 재설정
                  </button>
                  <button
                    type="button"
                    onClick={resetPasswordFlow}
                    className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-600 font-bold text-xs hover:bg-gray-50 cursor-pointer"
                  >
                    다른 방식으로 다시 시도
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2C: 이메일/브릿지 연계 후 휴대폰·사업자 정보 본인확인 */}
            {pwStep === "VERIFY_BIZ" && (
              <form onSubmit={handleVerifyPhoneBusinessSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700">
                    상호명 (식당명 / 유통사명) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={verifyCompanyName}
                      onChange={(e) => setVerifyCompanyName(e.target.value)}
                      placeholder="가입 시 등록한 상호명"
                      className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700">
                    사업자등록번호 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={verifyBizNumber}
                    onChange={(e) =>
                      setVerifyBizNumber(formatBizNumberInput(e.target.value))
                    }
                    placeholder="000-00-00000"
                    className="w-full px-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                  />
                </div>

                {hasPhoneOnFile && (
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-gray-700">
                      등록된 휴대폰 번호 <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={verifyPhone}
                        onChange={(e) =>
                          setVerifyPhone(formatPhoneInput(e.target.value))
                        }
                        placeholder="010-0000-0000"
                        className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={pwLoading}
                  className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pwLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{pwLoading ? "등록 정보 대조 중..." : "본인확인 완료"}</span>
                </button>

                <button
                  type="button"
                  onClick={resetPasswordFlow}
                  className="w-full py-2 text-[11px] font-bold text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  처음 단계로 돌아가기
                </button>
              </form>
            )}

            {/* STEP 3: 새 비밀번호 입력 */}
            {pwStep === "NEW_PASSWORD" && (
              <form onSubmit={handleCompleteNewPassword} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700">
                    새 비밀번호 (6자 이상)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                    <input
                      type={showPw ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="새 비밀번호를 입력해 주세요"
                      className="w-full pl-10 pr-10 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 cursor-pointer"
                      aria-label="비밀번호 표시 전환"
                    >
                      {showPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700">
                    새 비밀번호 확인
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                    <input
                      type={showPw ? "text" : "password"}
                      value={newPasswordConfirm}
                      onChange={(e) => setNewPasswordConfirm(e.target.value)}
                      placeholder="새 비밀번호를 한 번 더 입력해 주세요"
                      className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={pwLoading}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pwLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {pwLoading ? "새 비밀번호 저장 중..." : "비밀번호 변경 완료"}
                  </span>
                </button>
              </form>
            )}

            {/* STEP 4: 완료 */}
            {pwStep === "DONE" && (
              <div className="py-4 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-black text-gray-900">
                    비밀번호가 변경되었습니다!
                  </h2>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    {resetDoneEmail ? (
                      <>
                        <strong className="text-gray-800">{resetDoneEmail}</strong>{" "}
                        계정의 비밀번호가 Supabase Auth에 안전하게 반영되었습니다.
                      </>
                    ) : (
                      "새 비밀번호가 안전하게 반영되었습니다."
                    )}
                  </p>
                </div>
                <Link
                  href="/login"
                  className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm shadow-md flex items-center justify-center gap-1.5"
                >
                  <span>새 비밀번호로 로그인하기</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* 하단 로그인 돌아가기 */}
        <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
          <Link
            href="/login"
            className="inline-flex items-center gap-1 font-bold text-gray-500 hover:text-gray-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>로그인으로 돌아가기</span>
          </Link>
          <Link
            href="/restaurant/register"
            className="font-bold text-blue-600 hover:underline"
          >
            신규 회원가입
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function FindAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[75vh] flex items-center justify-center text-xs text-gray-400">
          계정 찾기 화면을 불러오는 중...
        </div>
      }
    >
      <FindAccountContent />
    </Suspense>
  );
}
