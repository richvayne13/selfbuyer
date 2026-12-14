"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRole } from "@/contexts/RoleContext";
import { WebtoonStoryCarousel } from "@/components/landing/WebtoonStoryCarousel";
import {
  ArrowRight,
  Sparkles,
  Store,
  Truck,
  Lock,
} from "lucide-react";

export default function WhySelfbuyerPage() {
  const router = useRouter();
  const { currentUser } = useRole();
  const isBuyerLocked = currentUser?.role === "SUPPLIER";
  const isSupplierLocked = currentUser?.role === "RESTAURANT";

  return (
    <div className="w-full flex flex-col min-h-screen bg-white overflow-hidden">
      {/* 상단 인트로 헤더 */}
      <section className="w-full bg-gradient-to-b from-slate-50 via-white to-white pt-12 sm:pt-16 pb-10 sm:pb-12 px-6 sm:px-12 lg:px-20 border-b border-gray-200">
        <div className="max-w-5xl mx-auto text-center space-y-4">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-xs sm:text-sm font-extrabold text-blue-700 tracking-wide">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>WHY SELFBUYER</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-black text-gray-950 tracking-tight leading-tight break-keep">
            왜 셀프바이어야만 하는가?
          </h1>
          <p className="text-sm sm:text-base lg:text-lg text-gray-600 font-medium max-w-2xl mx-auto leading-relaxed break-keep">
            사장님은 매장에만 집중하고, 공급사는 실력으로만 평가받는 투명한 식자재 직거래.
            <br className="hidden sm:inline" />
            {" "}바이어와 서플라이어 각각의 현장에서 셀프바이어가 필요한 이유를 웹툰으로 확인해 보세요.
          </p>
        </div>
      </section>

      {/* 좌우 50:50 분리 웹툰 스토리 섹션 (BUYER 화이트 vs SUPPLIER 다크) */}
      <section id="split-hero" className="w-full border-b border-gray-200">
        <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[calc(100vh-10rem)]">
          {/* ----------------- 좌측: BUYER (외식업 사장님 · 화이트 톤) ----------------- */}
          <div
            id="buyer"
            className="flex flex-col justify-between p-8 sm:p-12 lg:p-16 xl:p-20 bg-white text-gray-900 border-b lg:border-b-0 lg:border-r border-gray-200"
          >
            <div className="space-y-8">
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
              ) : (
                <button
                  type="button"
                  onClick={() => router.push("/?view=buyer")}
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base shadow-md shadow-blue-500/20 transition-all hover:scale-[1.02] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>BUYER 메인 화면으로 이동</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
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
              ) : (
                <button
                  type="button"
                  onClick={() => router.push("/?view=supplier")}
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm sm:text-base shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.02] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>SUPPLIER 메인 화면으로 이동</span>
                  <ArrowRight className="w-4 h-4 text-zinc-950" />
                </button>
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
    </div>
  );
}
