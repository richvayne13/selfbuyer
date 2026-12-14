"use client";

import React from "react";
import Link from "next/link";
import heroIllustration from "@/assets/selfbuyer-hero-illustration.jpg";
import { ServiceOverviewCarousel } from "@/components/landing/ServiceOverviewCarousel";
import { Sparkles } from "lucide-react";

interface LandingServicePageProps {
  onSwitchView?: (view: "service" | "buyer" | "supplier") => void;
}

export function LandingServicePage({ onSwitchView }: LandingServicePageProps) {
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

          {/* 셀프바이어 프로젝트 컨셉 일러스트 (도매 물류 허브 ↔ 외식 매장 콜드체인 직거래 연결) */}
          <div className="pt-4 sm:pt-8 max-w-4xl mx-auto">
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
          SECTION 2. 서비스 소개 (상단 메뉴의 "서비스소개" 클릭 시 바로 연결)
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
