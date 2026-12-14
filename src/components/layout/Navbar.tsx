"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRole } from "@/contexts/RoleContext";
import {
  Menu,
  X,
  User,
  LogOut,
  Sparkles,
  FileSpreadsheet,
  Lock,
  Coins,
} from "lucide-react";
import BidTableLogo from "@/components/layout/BidTableLogo";
import { NavbarNotificationBell } from "@/components/layout/NavbarNotificationBell";
import {
  fetchMileageBalance,
  getCachedMileageBalance,
} from "@/lib/mileage-store";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, logout } = useRole();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentView, setCurrentView] = useState<string>("service");
  const [mileageBalance, setMileageBalance] = useState<number | null>(null);

  // 판매자 로그인 시 실시간 마일리지 잔액 동기화
  useEffect(() => {
    if (currentUser?.role !== "SUPPLIER") {
      setMileageBalance(null);
      return;
    }
    setMileageBalance(getCachedMileageBalance(currentUser.id));
    void fetchMileageBalance(currentUser.id).then((bal) => setMileageBalance(bal));

    const onMileageUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.userId === currentUser.id && typeof detail?.balance === "number") {
        setMileageBalance(detail.balance);
      } else {
        void fetchMileageBalance(currentUser.id).then((bal) => setMileageBalance(bal));
      }
    };
    window.addEventListener("selfbuyer:mileage_updated", onMileageUpdated);
    return () => window.removeEventListener("selfbuyer:mileage_updated", onMileageUpdated);
  }, [currentUser]);

  // 현재 브라우저 URL의 view 파라미터나 라우트 확인
  useEffect(() => {
    if (typeof window !== "undefined") {
      const updateCurrentView = () => {
        if (pathname === "/buyer") {
          setCurrentView("buyer");
        } else if (pathname === "/supplier") {
          setCurrentView("supplier");
        } else if (pathname?.startsWith("/why")) {
          setCurrentView("why");
        } else if (pathname === "/") {
          const params = new URLSearchParams(window.location.search);
          const v = params.get("view");
          if (v === "buyer" || v === "supplier" || v === "service") {
            setCurrentView(v);
          } else {
            setCurrentView("service");
          }
        } else {
          setCurrentView("");
        }
      };

      updateCurrentView();
      window.addEventListener("popstate", updateCurrentView);
      return () => window.removeEventListener("popstate", updateCurrentView);
    }
  }, [pathname]);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    router.push("/");
  };

  const isBuyerLocked = currentUser?.role === "SUPPLIER";
  const isSupplierLocked = currentUser?.role === "RESTAURANT";

  const handleNavMode = (targetMode: "buyer" | "supplier" | "service") => {
    if (targetMode === "buyer" && isBuyerLocked) return;
    if (targetMode === "supplier" && isSupplierLocked) return;
    setMobileMenuOpen(false);
    setCurrentView(targetMode);
    router.push(`/?view=${targetMode}`);
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-gray-100 transition-all">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16 sm:h-20">
          
          {/* Logo & Main Nav Links */}
          <div className="flex items-center gap-4 2xl:gap-6 min-w-0">
            <BidTableLogo size="md" compactTaglineOnXl />

            {/* Desktop Navigation: 서비스소개 / 왜 셀프바이어야만 하는가 / BUYER / SUPPLIER / 시범체험 */}
            <nav className="hidden xl:flex items-center gap-1.5 2xl:gap-2 text-[14px] font-semibold whitespace-nowrap">
              {/* 1. 서비스소개 */}
              <button
                type="button"
                onClick={() => handleNavMode("service")}
                className={`px-2.5 py-2 rounded-xl transition-all text-[14px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  currentView === "service"
                    ? "bg-gray-100 text-gray-950 shadow-xs"
                    : "text-gray-600 hover:text-gray-950 hover:bg-gray-50"
                }`}
              >
                서비스소개
              </button>

              {/* 2. 왜 셀프바이어야만 하는가 (웹툰 스토리 분리 카테고리) */}
              <Link
                href="/why"
                className={`px-2.5 py-2 rounded-xl transition-all text-[14px] font-bold whitespace-nowrap shrink-0 ${
                  currentView === "why"
                    ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200 shadow-xs"
                    : "text-gray-700 hover:text-blue-600 hover:bg-blue-50/70"
                }`}
              >
                왜 셀프바이어야만 하는가
              </Link>

              {/* 3. BUYER (2단 스택: 상단 BUYER / 하단 매장 사장님) */}
              <button
                type="button"
                disabled={isBuyerLocked}
                onClick={() => handleNavMode("buyer")}
                title={
                  isBuyerLocked
                    ? "공급·유통사 계정으로 로그인 중에는 구매자 메뉴를 사용할 수 없습니다."
                    : "BUYER 매장 사장님 화면"
                }
                className={`flex flex-col items-center justify-center leading-none px-3 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  isBuyerLocked
                    ? "opacity-40 cursor-not-allowed text-gray-400 bg-gray-100"
                    : currentView === "buyer"
                    ? "bg-blue-600 text-white shadow-sm ring-2 ring-blue-600/20 cursor-pointer"
                    : "text-gray-800 hover:text-blue-600 hover:bg-blue-50/80 cursor-pointer"
                }`}
              >
                <span className="flex items-center gap-1 text-[14px] font-extrabold tracking-tight leading-tight">
                  {isBuyerLocked && <Lock className="w-3 h-3 text-gray-400 shrink-0" />}
                  <span>BUYER</span>
                </span>
                <span
                  className={`mt-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
                    isBuyerLocked
                      ? "text-gray-500"
                      : currentView === "buyer"
                      ? "text-blue-100"
                      : "text-blue-600"
                  }`}
                >
                  매장 사장님
                </span>
              </button>

              {/* 4. SUPPLIER (2단 스택: 상단 SUPPLIER / 하단 공급·유통사) */}
              <button
                type="button"
                disabled={isSupplierLocked}
                onClick={() => handleNavMode("supplier")}
                title={
                  isSupplierLocked
                    ? "구매자 계정으로 로그인 중에는 공급·유통사 메뉴를 사용할 수 없습니다."
                    : "SUPPLIER 공급·유통사 화면"
                }
                className={`flex flex-col items-center justify-center leading-none px-3 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  isSupplierLocked
                    ? "opacity-40 cursor-not-allowed text-gray-400 bg-gray-100"
                    : currentView === "supplier"
                    ? "bg-[#272a2e] text-white shadow-sm ring-2 ring-gray-900/20 cursor-pointer"
                    : "text-gray-800 hover:text-gray-950 hover:bg-gray-100 cursor-pointer"
                }`}
              >
                <span className="flex items-center gap-1 text-[14px] font-extrabold tracking-tight leading-tight">
                  {isSupplierLocked && <Lock className="w-3 h-3 text-gray-400 shrink-0" />}
                  <span>SUPPLIER</span>
                </span>
                <span
                  className={`mt-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
                    isSupplierLocked
                      ? "text-gray-500"
                      : currentView === "supplier"
                      ? "text-emerald-300"
                      : "text-zinc-500"
                  }`}
                >
                  공급·유통사
                </span>
              </button>

              {/* 5. BUYER 체험해보기 */}
              <Link
                href="/pilot"
                className={`flex flex-col items-center justify-center leading-none px-3 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 border ${
                  pathname?.startsWith("/pilot")
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-600/20"
                    : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200/80"
                }`}
              >
                <span className="flex items-center gap-1 text-[14px] font-extrabold tracking-tight leading-tight">
                  <Sparkles
                    className={`w-3.5 h-3.5 shrink-0 ${
                      pathname?.startsWith("/pilot") ? "text-indigo-100" : "text-indigo-600"
                    }`}
                  />
                  <span>BUYER</span>
                </span>
                <span
                  className={`mt-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
                    pathname?.startsWith("/pilot") ? "text-indigo-100" : "text-indigo-600"
                  }`}
                >
                  체험해보기
                </span>
              </Link>
            </nav>
          </div>

          {/* Right Action Links */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0 whitespace-nowrap">
            {currentUser ? (
              <div className="flex items-center space-x-2 shrink-0 whitespace-nowrap">
                {currentUser.role === "ADMIN" && (
                  <Link
                    href="/admin/members"
                    className="hidden lg:inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-all shadow-xs shrink-0 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>회원명부 엑셀</span>
                  </Link>
                )}
                {currentUser.role === "SUPPLIER" && mileageBalance !== null && (
                  <Link
                    href="/mypage"
                    title="보유 셀프캐시 확인 및 충전 (입찰 1건당 1,000원 차감)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-black font-mono tabular-nums transition shrink-0 whitespace-nowrap"
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="font-sans text-[11px] font-extrabold text-amber-700">셀프캐시</span>
                    <span>{mileageBalance.toLocaleString()}원</span>
                  </Link>
                )}
                <Link
                  href="/mypage"
                  title={`마이페이지 · ${currentUser.name}`}
                  className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-800 text-xs sm:text-sm font-bold transition-all shrink-0 whitespace-nowrap"
                >
                  <User className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="whitespace-nowrap max-w-[120px] 2xl:max-w-[170px] truncate">{currentUser.name}</span>
                </Link>

                {/* 종 아이콘 알림 (프로필 아이콘 바로 우측) */}
                <NavbarNotificationBell />

                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:text-rose-600 hover:bg-rose-50 transition-colors flex items-center space-x-1 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">로그아웃</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0 whitespace-nowrap">
                <Link
                  href="/login"
                  className="text-xs sm:text-sm font-semibold text-gray-600 hover:text-blue-600 px-2 py-1.5 transition-colors whitespace-nowrap"
                >
                  로그인
                </Link>
                <button
                  type="button"
                  onClick={() => handleNavMode("buyer")}
                  className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>시작하기</span>
                </button>
                {/* 마이페이지 프로필 아이콘 & 종 알림 아이콘 분리 배치 */}
                <Link
                  href="/mypage"
                  title="마이페이지"
                  aria-label="마이페이지"
                  className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-gray-700 hover:text-blue-600 transition-all flex items-center justify-center"
                >
                  <User className="w-4 h-4" />
                </Link>
                <NavbarNotificationBell />
              </div>
            )}

            {/* Mobile Menu Toggle Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="xl:hidden p-2 rounded-xl text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-gray-100 py-4 px-2 space-y-3 bg-white animate-in slide-in-from-top-2">
            <div className="flex flex-col space-y-1.5">
              <button
                type="button"
                onClick={() => handleNavMode("service")}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold text-sm transition-all ${
                  currentView === "service"
                    ? "bg-gray-100 text-gray-900"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                서비스소개
              </button>

              <Link
                href="/why"
                onClick={() => setMobileMenuOpen(false)}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold text-sm flex items-center justify-between transition-all ${
                  currentView === "why"
                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                    : "text-gray-700 hover:bg-blue-50 hover:text-blue-600"
                }`}
              >
                <span>왜 셀프바이어야만 하는가</span>
                <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-blue-50 text-blue-600">
                  웹툰 스토리
                </span>
              </Link>

              <button
                type="button"
                disabled={isBuyerLocked}
                onClick={() => handleNavMode("buyer")}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold text-sm flex items-center justify-between transition-all ${
                  isBuyerLocked
                    ? "opacity-40 cursor-not-allowed bg-gray-100 text-gray-400"
                    : currentView === "buyer"
                    ? "bg-blue-600 text-white"
                    : "text-gray-700 hover:bg-blue-50 hover:text-blue-600"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {isBuyerLocked && <Lock className="w-3.5 h-3.5" />}
                  <span>BUYER</span>
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    isBuyerLocked
                      ? "bg-gray-200 text-gray-500"
                      : currentView === "buyer"
                      ? "bg-white/20 text-white"
                      : "bg-blue-50 text-blue-600"
                  }`}
                >
                  {isBuyerLocked ? "접근 제한" : "구매자 메인 대시보드"}
                </span>
              </button>

              <button
                type="button"
                disabled={isSupplierLocked}
                onClick={() => handleNavMode("supplier")}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold text-sm flex items-center justify-between transition-all ${
                  isSupplierLocked
                    ? "opacity-40 cursor-not-allowed bg-gray-100 text-gray-400"
                    : currentView === "supplier"
                    ? "bg-[#272a2e] text-white"
                    : "text-gray-700 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {isSupplierLocked && <Lock className="w-3.5 h-3.5" />}
                  <span>SUPPLIER</span>
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    isSupplierLocked
                      ? "bg-gray-200 text-gray-500"
                      : currentView === "supplier"
                      ? "bg-white/20 text-emerald-300"
                      : "bg-zinc-100 text-zinc-700"
                  }`}
                >
                  {isSupplierLocked ? "접근 제한" : "판매자 메인 대시보드"}
                </span>
              </button>

              <Link
                href="/pilot"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-xl font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 text-sm flex items-center justify-between"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>BUYER 체험해보기</span>
                </span>
                <span className="text-xs text-indigo-500 font-normal">구매업무 경감</span>
              </Link>

              {currentUser?.role === "ADMIN" && (
                <Link
                  href="/admin/members"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2.5 rounded-xl font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 text-sm flex items-center justify-between border border-emerald-200"
                >
                  <span className="flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>입점 회원 엑셀 명부</span>
                  </span>
                  <span className="text-xs text-emerald-600 font-normal">관리자 전용</span>
                </Link>
              )}
            </div>

            <div className="border-t border-gray-100 pt-3 flex items-center justify-between">
              {currentUser ? (
                <button
                  onClick={handleLogout}
                  className="w-full py-2 text-center text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg"
                >
                  로그아웃
                </button>
              ) : (
                <div className="w-full flex items-center gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 py-2 text-center rounded-lg border border-gray-200 text-xs font-bold text-gray-700"
                  >
                    로그인
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleNavMode("buyer")}
                    className="flex-1 py-2 text-center rounded-lg bg-blue-600 text-white text-xs font-bold"
                  >
                    시작하기
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
