"use client";

import React from "react";
import Link from "next/link";
import { useRole } from "@/contexts/RoleContext";
import heroIllustration from "@/assets/selfbuyer-hero-illustration.jpg";
import { ServiceOverviewCarousel } from "@/components/landing/ServiceOverviewCarousel";
import { WebtoonStoryCarousel } from "@/components/landing/WebtoonStoryCarousel";
import {
  ArrowRight,
  Sparkles,
  Store,
  Truck,
  ShieldCheck,
  CheckCircle2,
  Lock,
} from "lucide-react";

interface LandingServicePageProps {
  onSwitchView?: (view: "service" | "buyer" | "supplier") => void;
}

export function LandingServicePage({ onSwitchView }: LandingServicePageProps) {
  const { currentUser } = useRole();
  const isBuyerLocked = currentUser?.role === "SUPPLIER";
  const isSupplierLocked = currentUser?.role === "RESTAURANT";
  return (
    <div className="w-full flex flex-col min-h-screen bg-white overflow-hidden">
      {/* =========================================================================
          SECTION 1. 첫 화면 대형 배너: "채용부터 서빙, 마감까지 1인 10역 하시는 사장님..."
         ========================================================================= */}
      <section id="banner" className="w-full bg-white pt-16 sm:pt-24 pb-12 sm:pb-20 px-6 sm:px-12 lg:px-20 border-b border-gray-200 relative overflow-hidden">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-gradient-to-r from-blue-100/35 via-indigo-50/25 to-emerald-100/35 blur-3xl pointer-events-none rounded-full" />

        <div className="max-w-5xl mx-auto text-center space-y-8 relative z-10">
          <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-white border border-gray-200/80 shadow-xs text-xs sm:text-sm font-bold text-gray-700">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>셀프바이어의 약속</span>
          </div>

          <div className="space-y-2.5 sm:space-y-3.5 max-w-5xl mx-auto">
            <h1 className="text-xl sm:text-3xl md:text-4xl lg:text-[42px] font-black text-gray-950 tracking-tight leading-snug md:whitespace-nowrap break-keep">
              &ldquo;채용부터 서빙, 마감까지 1인 10역 하시는 사장님.
            </h1>
            <div className="space-y-1.5 sm:space-y-2.5 pt-1 sm:pt-2">
              <p className="text-xl sm:text-3xl md:text-4xl lg:text-[40px] font-extrabold text-gray-800 tracking-tight leading-snug break-keep">
                그 많고 많은 업무 중
              </p>
              <p className="text-2xl sm:text-4xl md:text-5xl lg:text-[52px] font-black text-blue-600 tracking-tight leading-snug break-keep">
                &lsquo;구매 업무&rsquo;만은
              </p>
              <p className="text-xl sm:text-3xl md:text-4xl lg:text-[40px] font-extrabold text-gray-900 tracking-tight leading-snug break-keep">
                저희가 완벽하게 해결해 드릴게요.&rdquo;
              </p>
            </div>
          </div>

          <p className="text-sm sm:text-lg text-gray-500 font-medium max-w-2xl mx-auto leading-relaxed pt-2 break-keep">
            발품 팔던 거래처 미팅, 매달 오르는 불투명한 식자재 단가 비교까지.<br className="hidden sm:inline" />
            {" "}품목만 등록하면 셀프바이어가 가장 투명하고 합리적인 직거래를 연결합니다.
          </p>

          <div className="pt-6 sm:pt-8 flex flex-wrap items-center justify-center gap-4">
            {isBuyerLocked ? (
              <button
                type="button"
                disabled
                title="공급·유통사 계정으로 로그인 중에는 BUYER 메뉴를 사용할 수 없습니다."
                className="px-8 py-4 rounded-2xl bg-gray-200 text-gray-500 font-bold text-base sm:text-lg flex items-center space-x-2 whitespace-nowrap shrink-0 opacity-60 cursor-not-allowed"
              >
                <Lock className="w-5 h-5" />
                <span>BUYER 메인 비활성화</span>
              </button>
            ) : onSwitchView ? (
              <button
                type="button"
                onClick={() => onSwitchView("buyer")}
                className="px-8 py-4 rounded-2xl bg-gray-950 hover:bg-black text-white font-bold text-base sm:text-lg shadow-xl hover:shadow-2xl hover:scale-105 transition-all flex items-center space-x-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>BUYER 메인으로 시작하기</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : (
              <Link
                href="/buyer"
                className="px-8 py-4 rounded-2xl bg-gray-950 hover:bg-black text-white font-bold text-base sm:text-lg shadow-xl hover:shadow-2xl hover:scale-105 transition-all flex items-center space-x-2 whitespace-nowrap shrink-0"
              >
                <span>BUYER 메인으로 시작하기</span>
                <ArrowRight className="w-5 h-5" />
              </Link>
            )}

            <Link
              href="/pilot"
              className="px-8 py-4 rounded-2xl bg-white hover:bg-gray-50 text-blue-600 border-2 border-blue-600 font-bold text-base sm:text-lg shadow-md hover:shadow-lg hover:scale-105 transition-all flex items-center space-x-2 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-5 h-5 text-blue-600" />
              <span>시범 사이트에서 즉시 체험하기</span>
            </Link>
          </div>

          {/* 셀프바이어 프로젝트 컨셉 일러스트 (도매 물류 허브 ↔ 외식 매장 콜드체인 직거래 연결) */}
          <div className="pt-8 sm:pt-12 max-w-4xl mx-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroIllustration.src}
              alt="채용·조리·서빙·마감 1인 10역 사장님의 구매 업무를 셀프바이어가 견적 비교와 도매 콜드체인 직거래로 완벽하게 해결하는 일러스트"
              className="w-full h-auto mx-auto select-none pointer-events-none mix-blend-multiply"
            />
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 2. 좌우 50:50 분리 Hero (BUYER 화이트 vs SUPPLIER 블랙)
         ========================================================================= */}
      <section id="split-hero" className="w-full border-b border-gray-200">
        <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[calc(100vh-5rem)]">
          {/* ----------------- 좌측: BUYER (외식업 사장님 · 화이트 톤) ----------------- */}
          <div
            id="buyer"
            className="flex flex-col justify-between p-8 sm:p-12 lg:p-16 xl:p-20 bg-white text-gray-900 border-b lg:border-b-0 lg:border-r border-gray-200"
          >
            <div className="space-y-8">
              {/* 상단 뱃지 & 서브타이틀 & 메인 헤드라인 */}
              <div className="space-y-4">
                <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 font-extrabold text-xs tracking-wider uppercase border border-blue-200">
                  <Store className="w-4 h-4 text-blue-600" />
                  <span>BUYER (외식업 사장님)</span>
                </div>

                <h2 className="text-2xl sm:text-3xl xl:text-4xl font-black text-gray-950 leading-snug tracking-tight break-keep">
                  구매할 품목 정보만 기재하면<br className="hidden sm:inline" />
                  {" "}<span className="text-blue-600">여러 SUPPLIER</span>로부터 견적을 받고<br className="hidden sm:inline" />
                  {" "}가장 합리적인 거래처 선정까지,
                </h2>
              </div>

              {/* 페인포인트 1~4번 웹툰 카드 자동 슬라이드 */}
              <WebtoonStoryCarousel variant="buyer" />
            </div>

            {/* 좌측 하단 액션 버튼 그룹 */}
            <div className="pt-8 sm:pt-10 flex flex-col sm:flex-row gap-3">
              {isBuyerLocked ? (
                <button
                  type="button"
                  disabled
                  title="공급·유통사 계정으로 로그인 중에는 BUYER 메뉴를 사용할 수 없습니다."
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-sm sm:text-base opacity-60 cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Lock className="w-4 h-4" />
                  <span>BUYER 모드 비활성화 (공급사 로그인 중)</span>
                </button>
              ) : onSwitchView ? (
                <button
                  type="button"
                  onClick={() => onSwitchView("buyer")}
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base shadow-md shadow-blue-500/20 transition-all hover:scale-[1.02] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>BUYER 메인 화면으로 이동</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <Link
                  href="/buyer"
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base shadow-md shadow-blue-500/20 transition-all hover:scale-[1.02] whitespace-nowrap shrink-0"
                >
                  <span>BUYER 메인 화면으로 이동</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}

              {!isBuyerLocked && (
                <Link
                  href="/rfq/new"
                  className="inline-flex items-center justify-center space-x-2 px-5 py-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-sm sm:text-base transition-all whitespace-nowrap shrink-0"
                >
                  <span>품목 등록하고 무료 견적 받기</span>
                </Link>
              )}
            </div>
          </div>

          {/* ----------------- 우측: SUPPLIER (납품·유통업체 · 다크 톤) ----------------- */}
          <div
            id="supplier"
            className="flex flex-col justify-between p-8 sm:p-12 lg:p-16 xl:p-20 bg-[#272a2e] text-white"
          >
            <div className="space-y-8">
              {/* 상단 뱃지 & 서브타이틀 & 메인 헤드라인 */}
              <div className="space-y-4">
                <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-white/10 text-zinc-200 font-extrabold text-xs tracking-wider uppercase border border-white/20 backdrop-blur-sm">
                  <Truck className="w-4 h-4 text-emerald-400" />
                  <span>SUPPLIER (납품·유통업체)</span>
                </div>

                <h2 className="text-2xl sm:text-3xl xl:text-4xl font-black text-white leading-snug tracking-tight break-keep">
                  권역별, 업태별 사장님을 한 눈에 확인하고,<br className="hidden sm:inline" />
                  {" "}별도의 미팅없이 견적시 필요한 정보를 열람,<br className="hidden sm:inline" />
                  {" "}<span className="text-emerald-400">자신있는 단가제시</span>로 새로운 거래처 발굴까지
                </h2>
              </div>

              {/* 페인포인트 1~4번 웹툰 카드 자동 슬라이드 */}
              <WebtoonStoryCarousel variant="supplier" />
            </div>

            {/* 우측 하단 액션 버튼 그룹 */}
            <div className="pt-8 sm:pt-10 flex flex-col sm:flex-row gap-3">
              {isSupplierLocked ? (
                <button
                  type="button"
                  disabled
                  title="구매자 계정으로 로그인 중에는 SUPPLIER 메뉴를 사용할 수 없습니다."
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-zinc-700 text-zinc-400 font-bold text-sm sm:text-base opacity-60 cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Lock className="w-4 h-4" />
                  <span>SUPPLIER 모드 비활성화 (구매자 로그인 중)</span>
                </button>
              ) : onSwitchView ? (
                <button
                  type="button"
                  onClick={() => onSwitchView("supplier")}
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm sm:text-base shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.02] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>SUPPLIER 메인 화면으로 이동</span>
                  <ArrowRight className="w-4 h-4 text-zinc-950" />
                </button>
              ) : (
                <Link
                  href="/supplier"
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm sm:text-base shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.02] whitespace-nowrap shrink-0"
                >
                  <span>SUPPLIER 메인 화면으로 이동</span>
                  <ArrowRight className="w-4 h-4 text-zinc-950" />
                </Link>
              )}

              {!isSupplierLocked && (
                <Link
                  href="/supplier/rfqs"
                  className="inline-flex items-center justify-center space-x-2 px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm sm:text-base transition-all border border-white/10 whitespace-nowrap shrink-0"
                >
                  <span>외식 매장 견적 공고함 열람</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 3. 서비스 소개 (상단 메뉴의 "서비스소개" 클릭 시 바로 연결)
         ========================================================================= */}
      <section id="service" className="w-full py-20 sm:py-28 px-6 sm:px-12 lg:px-20 bg-white">
        <div className="max-w-6xl mx-auto space-y-16">
          <div className="text-center space-y-4">
            <span className="text-xs sm:text-sm font-extrabold text-blue-600 tracking-wider uppercase bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
              SERVICE OVERVIEW
            </span>
            <h3 className="text-2xl sm:text-4xl font-extrabold text-gray-900 tracking-tight">
              셀프바이어는 어떻게 사장님의 부담을 줄일까요?
            </h3>
            <p className="text-sm sm:text-base text-gray-500 max-w-xl mx-auto break-keep">
              미팅과 영업 비용을 없애고, 바이어와 서플라이어를 투명하게 직결하는 3단계 프로세스
            </p>
          </div>

          {/* 상단 대형 비주얼 프리뷰 카드 + 좌우 화살표 슬라이드 + 하단 1·2·3 컴팩트 줄글 스텝 */}
          <ServiceOverviewCarousel />

          <div className="p-8 rounded-2xl bg-gradient-to-r from-gray-900 to-gray-800 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg">
            <div className="space-y-1 text-center md:text-left">
              <p className="text-lg font-bold">지금 바로 셀프바이어에서 시작해보세요</p>
              <p className="text-xs sm:text-sm text-gray-300">
                구매자는 무료 견적 비교, 공급사는 무료 거래처 발굴이 가능합니다.
              </p>
            </div>
            <div className="flex items-center gap-3">
              {onSwitchView ? (
                <button
                  type="button"
                  onClick={() => onSwitchView("buyer")}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer"
                >
                  BUYER 메인 보기
                </button>
              ) : (
                <Link
                  href="/buyer"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm transition-all whitespace-nowrap"
                >
                  BUYER 메인 보기
                </Link>
              )}

              {onSwitchView ? (
                <button
                  type="button"
                  onClick={() => onSwitchView("supplier")}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer"
                >
                  SUPPLIER 메인 보기
                </button>
              ) : (
                <Link
                  href="/supplier"
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs sm:text-sm transition-all whitespace-nowrap"
                >
                  SUPPLIER 메인 보기
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
