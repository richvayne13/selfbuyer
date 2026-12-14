"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  findAccountId,
  sendPasswordResetSmsOtp,
  verifyPasswordResetSmsOtp,
  requestPasswordReset,
  verifyResetOtp,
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
  User,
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
  MessageSquareText,
  RefreshCw,
  X,
  FileBadge2,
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

  const switchTab = (nextTab: "id" | "password") => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "password" || t === "id") {
      setActiveTab(t);
    }
  }, [searchParams]);

  // =======================================================================
  // Tab 1: 아이디 찾기 상태 (휴대폰 인증 없이 가게명 + 사업자번호 + 대표자명)
  // =======================================================================
  const [findRole, setFindRole] = useState<"ALL" | "RESTAURANT" | "SUPPLIER">("ALL");
  const [findCompanyName, setFindCompanyName] = useState("");
  const [findBizNumber, setFindBizNumber] = useState("");
  const [findRepresentative, setFindRepresentative] = useState("");
  const [findLoading, setFindLoading] = useState(false);
  const [findError, setFindError] = useState<string | null>(null);
  const [findSearched, setFindSearched] = useState(false);
  const [findMatches, setFindMatches] = useState<FindIdMatch[]>([]);
  const [showIdModal, setShowIdModal] = useState(false);

  // =======================================================================
  // Tab 2: 비밀번호 찾기/재설정 상태 (휴대폰 SMS 인증 기본 + 이메일 보조)
  // =======================================================================
  type PwStep =
    | "START"
    | "VERIFY_SMS_OTP"
    | "VERIFY_EMAIL_OTP"
    | "SENT_LINK"
    | "NEW_PASSWORD"
    | "DONE";
  const [pwMethod, setPwMethod] = useState<"sms" | "email">("sms");
  const [pwStep, setPwStep] = useState<PwStep>("START");
  const [pwEmail, setPwEmail] = useState("");
  const [smsPhone, setSmsPhone] = useState("");
  const [bridgeMatch, setBridgeMatch] = useState<FindIdMatch | null>(null);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwNotice, setPwNotice] = useState<string | null>(null);

  // SMS OTP 인증 상태
  const [smsOtpCode, setSmsOtpCode] = useState("");
  const [smsSecondsLeft, setSmsSecondsLeft] = useState(180);
  const [smsResendCooldown, setSmsResendCooldown] = useState(0);
  const [smsTargetMaskedPhone, setSmsTargetMaskedPhone] = useState("");
  const [smsTargetMaskedEmail, setSmsTargetMaskedEmail] = useState("");
  const [smsDeliveryMode, setSmsDeliveryMode] = useState<
    "SOLAPI_SMS" | "TEST_SIMULATION" | null
  >(null);
  const [smsTestOtpCode, setSmsTestOtpCode] = useState<string | null>(null);

  // 이메일 OTP 인증 상태
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailOtpSecondsLeft, setEmailOtpSecondsLeft] = useState(600);

  // 최종 비밀번호 설정 상태
  const [verifiedToken, setVerifiedToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [resetDoneEmail, setResetDoneEmail] = useState("");

  // SMS OTP 3분 타이머
  useEffect(() => {
    if (pwStep !== "VERIFY_SMS_OTP" || smsSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSmsSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [pwStep, smsSecondsLeft]);

  // SMS 재발송 30초 쿨다운 타이머
  useEffect(() => {
    if (smsResendCooldown <= 0) return;
    const timer = setInterval(() => {
      setSmsResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [smsResendCooldown]);

  // 모달 ESC 키 닫기 지원
  useEffect(() => {
    if (!showIdModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowIdModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showIdModal]);

  // 이메일 OTP 타이머
  useEffect(() => {
    if (pwStep !== "VERIFY_EMAIL_OTP" || emailOtpSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setEmailOtpSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [pwStep, emailOtpSecondsLeft]);

  const resetRedirectUrl = useMemo(() => {
    if (typeof window === "undefined") return undefined;
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    return `${window.location.origin}${basePath}/reset-password/`;
  }, []);

  // =======================================================================
  // Tab 1 핸들러: 아이디 찾기 (가게명 + 사업자등록번호 + 대표자 이름)
  // =======================================================================
  const handleFindIdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFindError(null);
    setFindSearched(false);

    if (findCompanyName.trim().length < 2) {
      setFindError("가게명(상호명)을 2자 이상 입력해 주세요.");
      return;
    }
    const bizDigits = findBizNumber.replace(/\D/g, "");
    if (bizDigits.length < 8) {
      setFindError("사업자등록번호 10자리를 정확히 입력해 주세요.");
      return;
    }
    if (findRepresentative.trim().length < 2) {
      setFindError("대표자 이름을 2자 이상 입력해 주세요.");
      return;
    }

    setFindLoading(true);
    try {
      const res = await findAccountId({
        role: findRole,
        companyName: findCompanyName.trim(),
        businessNumber: bizDigits,
        representative: findRepresentative.trim(),
      });

      if (!res.ok) {
        setFindError(res.error || "아이디 조회 중 오류가 발생했습니다.");
        setFindMatches([]);
        return;
      }

      const matches = res.matches || [];
      setFindMatches(matches);
      setFindSearched(true);
      if (matches.length > 0) {
        setShowIdModal(true);
      }
    } catch {
      setFindError("서버와 통신하는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setFindLoading(false);
    }
  };

  // 아이디 찾기 결과에서 비밀번호 재설정(휴대폰 SMS 인증)으로 바로 이동
  const startPasswordResetFromMatch = (match: FindIdMatch) => {
    setShowIdModal(false);
    switchTab("password");
    setBridgeMatch(match);
    setPwMethod(match.hasPhoneOnFile ? "sms" : "email");
    setPwStep("START");
    setPwEmail("");
    setSmsPhone("");
    setPwError(null);
    setPwNotice(
      match.hasPhoneOnFile
        ? `${match.maskedEmail} 계정이 선택되었습니다. 등록된 휴대폰(${match.maskedPhone || "등록 연락처"})으로 SMS 인증을 진행해 주세요.`
        : `${match.maskedEmail} 계정에 등록된 휴대폰 번호가 없어 이메일 인증으로 안내합니다.`
    );
    setSmsOtpCode("");
    setSmsTestOtpCode(null);
    setSmsDeliveryMode(null);
  };

  // =======================================================================
  // Tab 2 핸들러: 휴대폰 SMS OTP 발송 & 검증
  // =======================================================================
  const triggerSendSmsOtp = async () => {
    setPwError(null);
    setPwNotice(null);

    const phoneDigits = smsPhone.replace(/\D/g, "");
    if (!bridgeMatch && phoneDigits.length < 9) {
      setPwError("가입 시 등록한 휴대폰 번호를 정확히 입력해 주세요.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await sendPasswordResetSmsOtp({
        email: bridgeMatch
          ? undefined
          : pwEmail.trim()
            ? pwEmail.trim().toLowerCase()
            : undefined,
        bridgeToken: bridgeMatch?.bridgeToken,
        phone: phoneDigits || undefined,
      });

      if (!res.ok) {
        if (res.retryAfterSeconds) {
          setSmsResendCooldown(res.retryAfterSeconds);
        }
        setPwError(res.error || "SMS 인증번호 발송에 실패했습니다.");
        return;
      }

      setSmsOtpCode("");
      setSmsSecondsLeft(res.expiresInSeconds || 180);
      setSmsResendCooldown(res.resendCooldownSeconds || 30);
      setSmsTargetMaskedPhone(res.maskedPhone || bridgeMatch?.maskedPhone || "");
      setSmsTargetMaskedEmail(res.maskedEmail || bridgeMatch?.maskedEmail || "");
      setSmsDeliveryMode(res.deliveryMode || "SOLAPI_SMS");
      setSmsTestOtpCode(res.testOtpCode || null);
      setPwNotice(
        res.deliveryMode === "TEST_SIMULATION"
          ? `${res.maskedPhone || "등록 휴대폰"} 대상 SMS 테스트 인증번호가 발급되었습니다.`
          : `${res.maskedPhone || "등록 휴대폰"} 번호로 6자리 SMS 인증번호가 발송되었습니다.`
      );
      setPwStep("VERIFY_SMS_OTP");
    } catch {
      setPwError("SMS 발송 요청 중 서버 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleSendSmsOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await triggerSendSmsOtp();
  };

  const handleVerifySmsOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);

    const digits = smsOtpCode.replace(/\D/g, "");
    if (digits.length !== 6) {
      setPwError("문자로 받으신 6자리 인증번호를 입력해 주세요.");
      return;
    }
    if (smsSecondsLeft <= 0) {
      setPwError("인증번호 유효시간(3분)이 만료되었습니다. 재발송해 주세요.");
      return;
    }

    setPwLoading(true);
    try {
      const phoneDigits = smsPhone.replace(/\D/g, "");
      const res = await verifyPasswordResetSmsOtp({
        email: bridgeMatch
          ? undefined
          : pwEmail.trim()
            ? pwEmail.trim().toLowerCase()
            : undefined,
        bridgeToken: bridgeMatch?.bridgeToken,
        phone: phoneDigits || undefined,
        code: digits,
      });

      if (!res.ok || !res.verifiedToken) {
        setPwNotice(null);
        setPwError(res.error || "SMS 인증번호 확인에 실패했습니다.");
        return;
      }

      setVerifiedToken(res.verifiedToken);
      setSmsTestOtpCode(null);
      setPwNotice(
        `${res.maskedEmail || smsTargetMaskedEmail} 휴대폰 본인인증이 완료되었습니다. 새 비밀번호를 설정해 주세요.`
      );
      setPwStep("NEW_PASSWORD");
    } catch {
      setPwError("인증번호 확인 중 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  // =======================================================================
  // Tab 2 보조 핸들러: 이메일 인증 발송 & 검증
  // =======================================================================
  const handleRequestEmailReset = async (e: React.FormEvent) => {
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

      if (!res.ok) {
        setPwError(res.error || "비밀번호 재설정 메일 요청을 처리할 수 없습니다.");
        return;
      }

      const masked = res.maskedEmail || bridgeMatch?.maskedEmail || "";
      if (res.mode === "OTP_EMAIL") {
        setEmailOtpCode("");
        setEmailOtpSecondsLeft((res.expiresInMinutes || 10) * 60);
        setPwNotice(`${masked} 주소로 6자리 인증번호 메일이 발송되었습니다.`);
        setPwStep("VERIFY_EMAIL_OTP");
      } else if (res.mode === "RECOVERY_LINK_EMAIL") {
        setPwNotice(`${masked} 주소로 비밀번호 재설정 링크 메일을 발송했습니다.`);
        setPwStep("SENT_LINK");
      } else {
        setPwMethod("sms");
        setPwNotice(
          "이메일 발송 한도로 인해 휴대폰 SMS 인증으로 전환했습니다. 등록된 휴대폰으로 인증번호를 받아 주세요."
        );
        setPwStep("START");
      }
    } catch {
      setPwError("서버와 통신하는 중 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleVerifyEmailOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    const digits = emailOtpCode.replace(/\D/g, "");
    if (digits.length !== 6) {
      setPwError("이메일로 받으신 6자리 인증번호를 입력해 주세요.");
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
        setPwError(res.error || "이메일 인증번호 검증에 실패했습니다.");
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

  // =======================================================================
  // Tab 2 최종 단계: 새 비밀번호 저장
  // =======================================================================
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
      setResetDoneEmail(
        res.maskedEmail || smsTargetMaskedEmail || pwEmail || bridgeMatch?.maskedEmail || ""
      );
      setPwStep("DONE");
    } catch {
      setPwError("비밀번호 변경 중 서버 오류가 발생했습니다.");
    } finally {
      setPwLoading(false);
    }
  };

  const resetPasswordFlow = () => {
    setPwStep("START");
    setPwMethod("sms");
    setBridgeMatch(null);
    setPwError(null);
    setPwNotice(null);
    setVerifiedToken("");
    setNewPassword("");
    setNewPasswordConfirm("");
    setSmsOtpCode("");
    setSmsTestOtpCode(null);
    setSmsDeliveryMode(null);
    setSmsResendCooldown(0);
    setEmailOtpCode("");
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center px-4 pt-10 pb-24 sm:py-12 bg-gray-50/50">
      <div className="w-full max-w-md bg-white rounded-3xl border border-gray-200 shadow-xl p-7 sm:p-8 space-y-6">
        {/* 상단 헤더 */}
        <div className="text-center flex flex-col items-center">
          <BidTableLogoIcon size="lg" className="mb-2 shadow-lg" />
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-black mt-0.5">
            <ShieldCheck className="w-3 h-3" />
            <span>
              {activeTab === "id"
                ? "사업자 정보 간편 조회"
                : "휴대폰 SMS 본인인증 비밀번호 재설정"}
            </span>
          </span>
          <h1 className="text-2xl font-black text-gray-900 mt-1.5">
            {activeTab === "id" ? "아이디(이메일) 찾기" : "비밀번호 찾기"}
          </h1>
          <p className="text-xs text-gray-400 mt-1 leading-relaxed">
            {activeTab === "id"
              ? "가게명(상호명), 사업자등록번호, 대표자 이름으로 아이디를 바로 확인합니다."
              : "가입 시 등록한 휴대폰으로 SMS 인증번호를 받아 안전하게 재설정합니다."}
          </p>
        </div>

        {/* 메인 탭 전환 */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-gray-100 rounded-2xl">
          <button
            type="button"
            onClick={() => switchTab("id")}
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
            onClick={() => switchTab("password")}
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
        {/* TAB 1: 아이디 찾기 (가게명 + 사업자등록번호 + 대표자 이름, SMS 없음) */}
        {/* ================================================================= */}
        {activeTab === "id" && (
          <div className="space-y-4">
            {findError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{findError}</span>
              </div>
            )}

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
                      className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap transition-all cursor-pointer ${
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

              {/* 1. 가게명 (상호명) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-gray-700">
                  가게명 (상호명) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={findCompanyName}
                    onChange={(e) => setFindCompanyName(e.target.value)}
                    placeholder="예: 살롱순라 또는 벨엘미트"
                    className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              {/* 2. 사업자등록번호 */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-gray-700">
                  사업자등록번호 <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <FileBadge2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={findBizNumber}
                    onChange={(e) =>
                      setFindBizNumber(formatBizNumberInput(e.target.value))
                    }
                    placeholder="000-00-00000"
                    className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              {/* 3. 대표자 이름 */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-gray-700">
                  대표자 이름 <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={findRepresentative}
                    onChange={(e) => setFindRepresentative(e.target.value)}
                    placeholder="예: 홍길동"
                    className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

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
                <span>{findLoading ? "가입 정보 확인 중..." : "아이디 찾기"}</span>
              </button>
            </form>

            {/* 인라인 조회 결과 (팝업을 닫은 뒤에도 유지) */}
            {findSearched && (
              <div className="pt-2 space-y-2.5">
                {findMatches.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-center space-y-1.5">
                    <p className="text-xs font-bold text-gray-700">
                      일치하는 계정을 찾을 수 없습니다.
                    </p>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      가입 시 입력하신 가게명(상호명), 사업자등록번호, 대표자 이름이 모두 일치해야 조회됩니다.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>일치하는 계정 {findMatches.length}건을 찾았습니다.</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowIdModal(true)}
                        className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        팝업으로 보기
                      </button>
                    </div>
                    {findMatches.map((m, idx) => (
                      <div
                        key={`${m.maskedEmail}-${idx}`}
                        className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3"
                      >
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
                            {m.companyName}
                            {m.representative ? ` (${m.representative})` : ""} · 가입일{" "}
                            {m.createdAt ? String(m.createdAt).slice(0, 10) : "-"}
                          </p>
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
        {/* TAB 2: 비밀번호 찾기 / 재설정 (휴대폰 SMS 인증 기본)               */}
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

            {/* STEP 1: 인증 방식 선택 (휴대폰 SMS 인증 / 이메일 인증) */}
            {pwStep === "START" && (
              <div className="space-y-4">
                {bridgeMatch && (
                  <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold text-blue-600">
                        아이디 찾기로 선택된 계정
                      </p>
                      <p className="text-sm font-black text-gray-900">
                        {bridgeMatch.maskedEmail}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {bridgeMatch.companyName}
                        {bridgeMatch.maskedPhone
                          ? ` · 등록 휴대폰 ${bridgeMatch.maskedPhone}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetPasswordFlow}
                      className="text-[11px] font-bold text-gray-500 hover:text-gray-800 underline shrink-0 cursor-pointer"
                    >
                      직접 입력
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPwMethod("sms");
                      setPwError(null);
                    }}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      pwMethod === "sms"
                        ? "border-blue-500 bg-blue-50/70 text-blue-800"
                        : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>휴대폰 SMS 인증</span>
                    </div>
                    <p className="text-[10px] opacity-80 mt-0.5">
                      6자리 문자 인증번호
                    </p>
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
                      <span>이메일 인증</span>
                    </div>
                    <p className="text-[10px] opacity-80 mt-0.5">
                      이메일 재설정 링크
                    </p>
                  </button>
                </div>

                {/* 방식 A: 휴대폰 SMS 인증 (기본) */}
                {pwMethod === "sms" && (
                  <form onSubmit={handleSendSmsOtpSubmit} className="space-y-3.5">
                    {bridgeMatch ? (
                      <div className="space-y-3">
                        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600 leading-relaxed space-y-1">
                          <p className="font-bold text-gray-800 flex items-center gap-1.5">
                            <MessageSquareText className="w-4 h-4 text-blue-600" />
                            <span>등록된 휴대폰으로 SMS 인증번호를 발송합니다.</span>
                          </p>
                          <p className="text-[11px] text-gray-500">
                            수신 번호:{" "}
                            <strong className="text-gray-800">
                              {bridgeMatch.maskedPhone || "등록된 휴대폰 번호"}
                            </strong>
                          </p>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-bold text-gray-700">
                            휴대폰 번호 확인{" "}
                            <span className="text-gray-400 font-normal">
                              (선택 - 비워두면 등록된 번호로 바로 발송)
                            </span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                            <input
                              type="text"
                              inputMode="numeric"
                              value={smsPhone}
                              onChange={(e) =>
                                setSmsPhone(formatPhoneInput(e.target.value))
                              }
                              placeholder="010-0000-0000"
                              className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none placeholder:text-gray-300"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1">
                          <label className="block text-xs font-bold text-gray-700">
                            등록된 휴대폰 번호 <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                            <input
                              type="text"
                              inputMode="numeric"
                              value={smsPhone}
                              onChange={(e) =>
                                setSmsPhone(formatPhoneInput(e.target.value))
                              }
                              placeholder="010-0000-0000"
                              className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none placeholder:text-gray-300"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-bold text-gray-700">
                            가입 이메일(아이디){" "}
                            <span className="text-gray-400 font-normal">
                              (선택 - 동일 번호 다중 계정 구분용)
                            </span>
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                            <input
                              type="email"
                              value={pwEmail}
                              onChange={(e) => setPwEmail(e.target.value)}
                              placeholder="example@company.com"
                              className="w-full pl-10 pr-3.5 py-2.5 border border-gray-200 focus:border-blue-500 rounded-xl text-xs focus:outline-none placeholder:text-gray-300"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    <button
                      type="submit"
                      disabled={pwLoading}
                      className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {pwLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <MessageSquareText className="w-4 h-4" />
                      )}
                      <span>
                        {pwLoading
                          ? "SMS 인증번호 발송 중..."
                          : "SMS 인증번호 받기"}
                      </span>
                    </button>
                  </form>
                )}

                {/* 방식 B: 이메일 인증 (보조) */}
                {pwMethod === "email" && (
                  <form onSubmit={handleRequestEmailReset} className="space-y-4">
                    {!bridgeMatch && (
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-gray-700">
                          가입하신 이메일(아이디) <span className="text-rose-500">*</span>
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
                        <Mail className="w-4 h-4" />
                      )}
                      <span>
                        {pwLoading ? "메일 발송 중..." : "이메일로 재설정 진행"}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* STEP 2A: 휴대폰 SMS 6자리 OTP 입력 */}
            {pwStep === "VERIFY_SMS_OTP" && (
              <form onSubmit={handleVerifySmsOtpSubmit} className="space-y-4">
                {/* Solapi API 키 미등록 시 테스트 모드 안내 배너 */}
                {smsDeliveryMode === "TEST_SIMULATION" && smsTestOtpCode && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-amber-800">
                        SMS 테스트 모드 (Solapi 키 미등록)
                      </span>
                      <button
                        type="button"
                        onClick={() => setSmsOtpCode(smsTestOtpCode)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        인증번호 자동 입력
                      </button>
                    </div>
                    <p className="text-xs text-amber-900">
                      발급된 테스트 인증번호:{" "}
                      <strong className="text-base tracking-widest font-black">
                        {smsTestOtpCode}
                      </strong>
                    </p>
                    <p className="text-[10px] text-amber-700 leading-relaxed">
                      Supabase Secrets에 <code className="font-mono">SOLAPI_API_KEY</code>,{" "}
                      <code className="font-mono">SOLAPI_API_SECRET</code>,{" "}
                      <code className="font-mono">SOLAPI_SENDER_PHONE</code>을 등록하면
                      실제 휴대폰 문자로 발송됩니다.
                    </p>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between text-xs">
                  <span className="text-gray-500">인증번호 수신 번호</span>
                  <span className="font-black text-gray-900">
                    {smsTargetMaskedPhone || smsPhone || "-"}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-gray-700">
                      SMS 인증번호 (6자리)
                    </label>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-extrabold ${
                        smsSecondsLeft <= 30 ? "text-rose-600" : "text-blue-600"
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>
                        {smsSecondsLeft > 0
                          ? formatTimer(smsSecondsLeft)
                          : "만료됨"}
                      </span>
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={smsOtpCode}
                    onChange={(e) =>
                      setSmsOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="000000"
                    className="w-full px-4 py-3.5 border border-gray-200 focus:border-blue-500 rounded-xl text-center tracking-[0.45em] font-black text-xl focus:outline-none transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={pwLoading || smsSecondsLeft <= 0 || smsOtpCode.length !== 6}
                  className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pwLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{pwLoading ? "인증번호 확인 중..." : "인증번호 확인"}</span>
                </button>

                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1">
                  <button
                    type="button"
                    disabled={pwLoading || smsResendCooldown > 0}
                    onClick={triggerSendSmsOtp}
                    className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline disabled:text-gray-400 disabled:no-underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>
                      {smsResendCooldown > 0
                        ? `인증번호 재발송 (${smsResendCooldown}초)`
                        : "인증번호 재발송"}
                    </span>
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

            {/* STEP 2B: 이메일 6자리 OTP 입력 */}
            {pwStep === "VERIFY_EMAIL_OTP" && (
              <form onSubmit={handleVerifyEmailOtpSubmit} className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-gray-700">
                      이메일 인증번호 (6자리)
                    </label>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-600">
                      <Timer className="w-3.5 h-3.5" />
                      <span>{formatTimer(emailOtpSecondsLeft)}</span>
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={emailOtpCode}
                    onChange={(e) =>
                      setEmailOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="인증번호 6자리 입력"
                    className="w-full px-4 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-center tracking-[0.4em] font-black text-lg focus:outline-none transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={pwLoading || emailOtpSecondsLeft <= 0}
                  className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pwLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>인증번호 확인</span>
                </button>

                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPwMethod("sms");
                      setPwStep("START");
                    }}
                    className="font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    휴대폰 SMS 인증으로 전환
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

            {/* STEP 2C: Supabase 재설정 링크 메일 발송 완료 */}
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
                      setPwNotice(null);
                      setPwMethod("sms");
                      setPwStep("START");
                    }}
                    className="w-full py-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    메일이 오지 않나요? 휴대폰 SMS 인증으로 재설정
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
                        계정의 비밀번호가 안전하게 변경되었습니다.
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
            href={findRole === "SUPPLIER" ? "/supplier/register" : "/restaurant/register"}
            className="font-bold text-blue-600 hover:underline"
          >
            신규 회원가입
          </Link>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 아이디 찾기 결과 팝업 모달                                         */}
      {/* ================================================================= */}
      {showIdModal && findMatches.length > 0 && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-xs px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="find-id-modal-title"
          onClick={() => setShowIdModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-200 p-6 sm:p-7 space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowIdModal(false)}
              className="absolute right-5 top-5 p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              aria-label="팝업 닫기"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center space-y-1.5 pt-1">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2
                id="find-id-modal-title"
                className="text-lg font-black text-gray-900"
              >
                아이디를 찾았습니다
              </h2>
              <p className="text-xs text-gray-500">
                입력하신 가게 정보와 일치하는 가입 아이디(이메일)입니다.
              </p>
            </div>

            <div className="space-y-3 max-h-[50vh] overflow-y-auto">
              {findMatches.map((m, idx) => (
                <div
                  key={`modal-${m.maskedEmail}-${idx}`}
                  className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3"
                >
                  <div className="space-y-1">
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
                    <p className="text-lg font-black text-gray-900 tracking-tight pt-0.5">
                      {m.maskedEmail}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {m.companyName}
                      {m.representative ? ` · 대표 ${m.representative}` : ""} · 가입일{" "}
                      {m.createdAt ? String(m.createdAt).slice(0, 10) : "-"}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      className="py-2.5 px-3 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-800 font-bold text-xs text-center transition-colors"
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

            <button
              type="button"
              onClick={() => setShowIdModal(false)}
              className="w-full py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition-colors cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>
      )}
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
