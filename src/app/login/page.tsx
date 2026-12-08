"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRole } from "@/contexts/RoleContext";
import { loginUser, getRegisteredUsers, UserAccount } from "@/lib/auth-storage";
import {
  signInWithSupabaseEmail,
  mirrorUserToLocalRegistry,
} from "@/lib/supabase-auth";
import {
  UtensilsCrossed,
  Truck,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Loader2,
  Database,
} from "lucide-react";
import { BidTableLogoIcon } from "@/components/layout/BidTableLogo";

export default function LoginPage() {
  const router = useRouter();
  const { setCurrentUser } = useRole();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [socialModal, setSocialModal] = useState<string | null>(null);

  const routeAfterLogin = (role: string) => {
    if (role === "SUPPLIER") {
      router.push("/supplier");
    } else if (role === "ADMIN") {
      router.push("/admin");
    } else {
      router.push("/mypage");
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAuthNotice(null);

    if (!email.trim()) {
      setError("아이디(이메일)를 입력해 주세요.");
      return;
    }
    if (!password) {
      setError("비밀번호를 입력해 주세요.");
      return;
    }

    setLoading(true);
    try {
      // 1. 이메일 형식이면 실제 Supabase Auth로 먼저 인증
      if (email.includes("@")) {
        const sbRes = await signInWithSupabaseEmail(email, password);
        if (sbRes.success && sbRes.user) {
          mirrorUserToLocalRegistry(sbRes.user);
          setCurrentUser(sbRes.user);
          setAuthNotice("Supabase Auth 인증 성공! 이동 중...");
          routeAfterLogin(sbRes.user.role);
          return;
        }

        // 2. Supabase Auth에 없는 기존 로컬 데모 계정이면 로컬 레지스트리 폴백 확인
        const localRes = loginUser(email, password);
        if (localRes.success && localRes.user) {
          setCurrentUser(localRes.user);
          routeAfterLogin(localRes.user.role);
          return;
        }

        setError(sbRes.error || localRes.error || "이메일 또는 비밀번호를 확인해 주세요.");
        return;
      }

      // 이메일 형식이 아닌 관리자/데모 아이디(예: richman2561)
      const localRes = loginUser(email, password);
      if (!localRes.success || !localRes.user) {
        setError(localRes.error || "로그인에 실패했습니다.");
        return;
      }

      setCurrentUser(localRes.user);
      routeAfterLogin(localRes.user.role);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (demoEmail: string, demoPass = "password123") => {
    setError(null);
    setAuthNotice(null);
    setLoading(true);
    try {
      if (demoEmail.includes("@")) {
        const sbRes = await signInWithSupabaseEmail(demoEmail, demoPass);
        if (sbRes.success && sbRes.user) {
          mirrorUserToLocalRegistry(sbRes.user);
          setCurrentUser(sbRes.user);
          if (sbRes.user.role === "SUPPLIER") router.push("/supplier");
          else if (sbRes.user.role === "ADMIN") router.push("/admin");
          else router.push("/");
          return;
        }
      }
      const result = loginUser(demoEmail, demoPass);
      if (result.success && result.user) {
        setCurrentUser(result.user);
        if (result.user.role === "SUPPLIER") router.push("/supplier");
        else if (result.user.role === "ADMIN") router.push("/admin");
        else router.push("/");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleNaverOAuthLogin = () => {
    const clientId =
      process.env.NEXT_PUBLIC_NAVER_CLIENT_ID || "1rNl0FTZtD5SpWn6ra15";
    const callbackUrl =
      typeof window !== "undefined" && window.location.origin.includes("vercel.app")
        ? `${window.location.origin}/api/auth/callback/naver`
        : "https://selfbuyer-sbhk.vercel.app/api/auth/callback/naver";
    const state = `sb_${Date.now()}`;
    if (typeof window !== "undefined") {
      sessionStorage.setItem("naver_oauth_state", state);
      const authUrl = `https://nid.naver.com/oauth2.0/authorize?response_type=code&client_id=${encodeURIComponent(
        clientId
      )}&redirect_uri=${encodeURIComponent(callbackUrl)}&state=${encodeURIComponent(state)}`;
      window.location.href = authUrl;
    }
  };

  const [registeredUsers, setRegisteredUsers] = useState<UserAccount[]>([]);

  useEffect(() => {
    setRegisteredUsers(getRegisteredUsers());
  }, []);

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center px-4 py-12 bg-gray-50/50">
      <div className="w-full max-w-sm bg-white rounded-3xl border border-gray-200 shadow-xl p-8 space-y-6">
        {/* 타이틀 (숨고 캡처 6 디자인 매칭) */}
        <div className="text-center flex flex-col items-center">
          <BidTableLogoIcon size="lg" className="mb-2 shadow-lg" />
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black mt-0.5">
            <Database className="w-3 h-3" />
            <span>Supabase Auth 실시간 인증 연동</span>
          </span>
          <h1 className="text-2xl font-black text-gray-900 mt-1">로그인</h1>
          <p className="text-xs text-gray-400 mt-1">
            식당 사장님과 유통사를 잇는 식자재 플랫폼, 셀프바이어
          </p>
        </div>

        {authNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{authNotice}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-gray-700">아이디 또는 이메일</label>
              <span className="text-[10px] text-blue-600 font-bold">관리자 ID: richman2561</span>
            </div>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="richman2561 또는 가입하신 이메일"
              className="w-full px-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-gray-700">비밀번호</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호를 입력해 주세요."
              className="w-full px-3.5 py-3 border border-gray-200 focus:border-blue-500 rounded-xl text-sm focus:outline-none transition-all placeholder:text-gray-300"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? "Supabase 인증 확인 중..." : "로그인"}</span>
          </button>

          {/* 아이디 찾기 / 비밀번호 찾기 */}
          <div className="flex items-center justify-center gap-3 pt-0.5 text-xs font-bold text-gray-500">
            <Link
              href="/find-account?tab=id"
              className="hover:text-blue-600 transition-colors"
            >
              아이디 찾기
            </Link>
            <span className="text-gray-300">|</span>
            <Link
              href="/find-account?tab=password"
              className="hover:text-blue-600 transition-colors"
            >
              비밀번호 찾기
            </Link>
          </div>
        </form>

        {/* 구매자 / 판매자 회원가입 선택 링크 */}
        <div className="pt-1 pb-1">
          <p className="text-[11px] font-bold text-gray-400 text-center mb-2">
            아직 견적식탁 회원이 아니신가요?
          </p>
          <div className="grid grid-cols-2 gap-2 text-center">
            <Link
              href="/restaurant/register"
              className="py-2.5 px-3 rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100 text-orange-700 text-xs font-bold transition-colors"
            >
              🍝 구매자(식당) 가입
            </Link>
            <Link
              href="/supplier/register"
              className="py-2.5 px-3 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors"
            >
              🥩 판매자(유통사) 가입
            </Link>
          </div>
        </div>

        {/* 소셜 로그인 버튼들 (카카오 & 네이버 숨고 스타일) */}
        <div className="space-y-2 pt-2">
          <button
            type="button"
            onClick={() => setSocialModal("카카오")}
            className="w-full py-3 rounded-xl bg-[#FEE500] hover:brightness-95 text-black font-bold text-xs flex items-center justify-center space-x-2 transition-all shadow-xs"
          >
            <span className="text-sm">💬</span>
            <span>카카오로 시작하기</span>
          </button>

          <button
            type="button"
            onClick={handleNaverOAuthLogin}
            className="w-full py-3 rounded-xl bg-[#03C75A] hover:brightness-95 text-white font-bold text-xs flex items-center justify-center space-x-2 transition-all shadow-xs cursor-pointer"
          >
            <span className="font-black text-sm">N</span>
            <span>네이버로 시작하기</span>
          </button>
        </div>

        {/* 빠른 원클릭 체험 로그인 섹션 */}
        <div className="pt-4 border-t border-gray-100">
          <p className="text-[11px] font-bold text-gray-400 text-center mb-2">
            체험용 계정 원클릭 즉시 접속
          </p>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <button
              onClick={() => handleQuickLogin("salon@soonra.com")}
              className="p-2 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 text-[11px] font-bold transition-colors"
            >
              🍝 살롱순라
            </button>
            <button
              onClick={() => handleQuickLogin("soonra@meat.com")}
              className="p-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold transition-colors"
            >
              🥩 순라정육
            </button>
            <button
              onClick={() => handleQuickLogin("richman2561", "11qqaazz..")}
              className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold transition-colors border border-emerald-200"
            >
              👑 관리자
            </button>
          </div>

          {/* 내가 신규 가입한 계정 목록 및 원클릭 불러오기 */}
          {registeredUsers.length > 0 && (
            <div className="mt-3 pt-3 border-t border-dashed border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 mb-1.5 flex items-center justify-between">
                <span>실시간 저장된 가입 회원 DB ({registeredUsers.length}명)</span>
                <span className="text-[9px] text-emerald-600 font-extrabold">● 정상 저장됨</span>
              </p>
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {registeredUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setEmail(u.email);
                      setPassword(
                        u.password && u.password !== "supabase-auth-managed"
                          ? u.password
                          : ""
                      );
                    }}
                    className="w-full text-left p-1.5 rounded-lg bg-gray-50 hover:bg-blue-50 text-[10px] text-gray-700 flex items-center justify-between transition-colors border border-gray-100"
                  >
                    <span className="font-bold truncate max-w-[150px]">
                      {u.name} ({u.email})
                    </span>
                    <span className="text-blue-600 font-extrabold shrink-0">입력 ↵</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 카카오/네이버 소셜 로그인 연동 안내 모달 */}
      {socialModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95 space-y-4">
            <button
              onClick={() => setSocialModal(null)}
              className="absolute right-4 top-4 text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-2">
              <span className="text-xl">
                {socialModal === "카카오" ? "💬" : "🟢"}
              </span>
              <h3 className="text-base font-black text-gray-900">
                {socialModal} 로그인 연동 안내
              </h3>
            </div>

            <div className="text-xs text-gray-600 space-y-2 leading-relaxed bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
              <p>
                현재 카카오/네이버 로그인은 <strong>UI 디자인 프리뷰</strong> 상태입니다.
              </p>
              <p>
                실제 사용자의 카카오/네이버 계정으로 연동하려면 <strong>카카오 디벨로퍼스(REST API 키)</strong> 및 <strong>네이버 개발자 센터(Client ID)</strong>의 개발자 앱 등록이 필요합니다.
              </p>
              <p className="font-bold text-indigo-700">
                지금 바로 개별 계정을 생성하여 로그인하시려면 상단의 [판매자 회원가입]을 통해 고유한 아이디/비밀번호로 즉시 가입하고 로그인하실 수 있습니다!
              </p>
            </div>

            <div className="flex space-x-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSocialModal(null);
                  handleQuickLogin("salon@soonra.com");
                }}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs hover:bg-gray-200"
              >
                1초 체험 로그인
              </button>
              <Link
                href="/supplier/register"
                onClick={() => setSocialModal(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#6366F1] text-white font-bold text-xs text-center hover:bg-[#4F46E5]"
              >
                진짜 회원가입 하기
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
