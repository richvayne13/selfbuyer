"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { updatePasswordWithRecoverySession } from "@/lib/supabase-auth";
import { BidTableLogoIcon } from "@/components/layout/BidTableLogo";
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"CHECKING" | "READY" | "INVALID" | "DONE">(
    "CHECKING"
  );
  const [userEmail, setUserEmail] = useState<string>("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    const initRecovery = async () => {
      try {
        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const type = searchParams.get("type");

        if (code) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exErr && !cancelled) {
            setError("비밀번호 재설정 링크가 만료되었거나 유효하지 않습니다.");
            setStatus("INVALID");
            return;
          }
        } else if (tokenHash && type === "recovery") {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (otpErr && !cancelled) {
            setError("비밀번호 재설정 인증 토큰이 만료되었거나 유효하지 않습니다.");
            setStatus("INVALID");
            return;
          }
        }

        const { data } = await supabase.auth.getUser();
        if (!cancelled && data?.user) {
          setUserEmail(data.user.email || "");
          setStatus("READY");
          return;
        }
      } catch {
        // 아래 onAuthStateChange 대기
      }

      if (!cancelled) {
        setTimeout(async () => {
          if (cancelled) return;
          const { data } = await supabase.auth.getUser();
          if (data?.user) {
            setUserEmail(data.user.email || "");
            setStatus("READY");
          } else {
            setStatus((prev) => (prev === "CHECKING" ? "INVALID" : prev));
          }
        }, 1200);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (
        (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") &&
        session?.user
      ) {
        setUserEmail(session.user.email || "");
        setStatus("READY");
      }
    });

    void initRecovery();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError("새 비밀번호는 최소 6자 이상 입력해 주세요.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await updatePasswordWithRecoverySession(newPassword);
      if (!res.ok) {
        setError(res.error || "비밀번호 변경에 실패했습니다.");
        return;
      }
      setStatus("DONE");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center px-4 py-12 bg-gray-50/50">
      <div className="w-full max-w-md bg-white rounded-3xl border border-gray-200 shadow-xl p-8 space-y-6">
        <div className="text-center flex flex-col items-center">
          <BidTableLogoIcon size="lg" className="mb-2 shadow-lg" />
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black">
            <ShieldCheck className="w-3 h-3" />
            <span>Supabase Auth 비밀번호 재설정</span>
          </span>
          <h1 className="text-2xl font-black text-gray-900 mt-1.5">
            새 비밀번호 설정
          </h1>
          {userEmail && (
            <p className="text-xs text-gray-500 mt-1 font-semibold">
              대상 계정: {userEmail}
            </p>
          )}
        </div>

        {status === "CHECKING" && (
          <div className="py-10 flex flex-col items-center gap-3 text-gray-500 text-xs font-bold">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <span>비밀번호 재설정 인증 링크를 확인하는 중입니다...</span>
          </div>
        )}

        {status === "INVALID" && (
          <div className="space-y-4 text-center">
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {error ||
                  "유효한 비밀번호 재설정 세션을 찾을 수 없습니다. 링크가 만료되었을 수 있습니다."}
              </span>
            </div>
            <Link
              href="/find-account?tab=password"
              className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm flex items-center justify-center gap-1.5"
            >
              <span>비밀번호 찾기 다시 진행하기</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {status === "READY" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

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
                  className="w-full pl-10 pr-10 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 cursor-pointer"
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
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="새 비밀번호를 한 번 더 입력해 주세요"
                  className="w-full pl-10 pr-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? "변경 중..." : "새 비밀번호 저장"}</span>
            </button>
          </form>
        )}

        {status === "DONE" && (
          <div className="py-4 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-black text-gray-900">
                비밀번호 변경 완료
              </h2>
              <p className="text-xs text-gray-500">
                새 비밀번호로 바로 로그인하실 수 있습니다.
              </p>
            </div>
            <Link
              href="/login"
              className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm flex items-center justify-center gap-1.5"
            >
              <span>로그인하러 가기</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[75vh] flex items-center justify-center text-xs text-gray-400">
          로딩 중...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
