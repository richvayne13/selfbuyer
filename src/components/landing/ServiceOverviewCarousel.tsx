"use client";

import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Check,
  Sparkles,
  TrendingDown,
  Coins,
  Clock,
  ShieldCheck,
  Gavel,
} from "lucide-react";

const STEPS = [
  {
    num: "01",
    title: "품목 및 사용량 간단 기재",
    desc: "영업 미팅 없이 매장에서 쓰는 품목과 월 사용량(kg)만 적으면 공고가 즉시 시작됩니다.",
    accent: "blue",
  },
  {
    num: "02",
    title: "전문 공급사의 실시간 단가 제안",
    desc: "권역 내 공급사가 엑셀 입찰 시트에 포장단위·공급가를 직접 입력해 투명하게 역제안합니다.",
    accent: "emerald",
  },
  {
    num: "03",
    title: "원클릭 견적 비교 & 원가 절감",
    desc: "도착한 견적을 품목별 최저가로 한눈에 비교하고 매달 수십~수백만 원의 원가를 절감합니다.",
    accent: "indigo",
  },
] as const;

export function ServiceOverviewCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? STEPS.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev === STEPS.length - 1 ? 0 : prev + 1));
  };

  const currentStep = STEPS[activeIndex];
  const stepTheme =
    currentStep.accent === "blue"
      ? {
          card: "border-blue-500 bg-white bg-gradient-to-br from-blue-50 via-white to-sky-50 ring-4 ring-blue-500/15 shadow-blue-500/15",
          badge: "bg-blue-600 text-white shadow-md shadow-blue-600/30",
          label: "text-blue-600 bg-blue-100 border-blue-200",
          dotActive: "bg-blue-600 w-7",
        }
      : currentStep.accent === "emerald"
        ? {
            card: "border-emerald-500 bg-white bg-gradient-to-br from-emerald-50 via-white to-teal-50 ring-4 ring-emerald-500/15 shadow-emerald-500/15",
            badge: "bg-emerald-600 text-white shadow-md shadow-emerald-600/30",
            label: "text-emerald-700 bg-emerald-100 border-emerald-200",
            dotActive: "bg-emerald-600 w-7",
          }
        : {
            card: "border-indigo-500 bg-white bg-gradient-to-br from-indigo-50 via-white to-violet-50 ring-4 ring-indigo-500/15 shadow-indigo-500/15",
            badge: "bg-indigo-600 text-white shadow-md shadow-indigo-600/30",
            label: "text-indigo-700 bg-indigo-100 border-indigo-200",
            dotActive: "bg-indigo-600 w-7",
          };

  return (
    <div className="space-y-4">
      {/* =========================================================================
          상단 2배 확대 강조 스텝 카드 (그림 위에 크게 띄워 표시 · 화살표 전환 연동)
         ========================================================================= */}
      <div className="relative z-20 max-w-3xl mx-auto px-2 sm:px-4 -mb-7 sm:-mb-8">
        <div
          key={currentStep.num}
          className={`rounded-3xl border-2 px-6 py-6 sm:px-9 sm:py-8 min-h-[152px] sm:min-h-[176px] shadow-2xl transition-all flex flex-col justify-center animate-in fade-in slide-in-from-bottom-2 duration-200 ${stepTheme.card}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <div
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-black text-xl sm:text-2xl shrink-0 ${stepTheme.badge}`}
            >
              {currentStep.num}
            </div>

            <div className="flex-1 min-w-0 space-y-2 text-left">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-black tracking-wider uppercase ${stepTheme.label}`}
                >
                  STEP {currentStep.num} / 0{STEPS.length}
                </span>

                {/* 미니 스텝 인디케이터 (클릭으로도 전환 가능) */}
                <div className="flex items-center gap-1.5">
                  {STEPS.map((s, idx) => (
                    <button
                      key={s.num}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`STEP ${s.num} ${s.title}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        activeIndex === idx
                          ? stepTheme.dotActive
                          : "w-2 bg-slate-300 hover:bg-slate-400"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <h4 className="text-xl sm:text-2xl md:text-[26px] font-black text-slate-950 tracking-tight leading-snug break-keep">
                {currentStep.title}
              </h4>
              <p className="text-sm sm:text-base text-slate-600 font-semibold leading-relaxed break-keep">
                {currentStep.desc}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          큰 비주얼 쇼케이스 카드 (실제 화면 프리뷰 + 좌우 화살표 슬라이드)
         ========================================================================= */}
      <div className="relative flex items-center gap-3">
        {/* 좌측 화살표 */}
        <button
          type="button"
          onClick={handlePrev}
          aria-label="이전 단계 화면 보기"
          className="hidden sm:flex w-12 h-12 rounded-full bg-white border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50 shadow-lg items-center justify-center text-slate-700 hover:text-blue-700 shrink-0 transition cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* 메인 대형 쇼케이스 카드 */}
        <div className="flex-1 rounded-3xl border border-slate-200 bg-white shadow-xl overflow-hidden transition-all">
          {/* 상단 미니 브라우저 바 (위 강조 카드가 겹쳐 떠 있도록 상단 여백 확보) */}
          <div className="px-4 sm:px-5 pt-10 sm:pt-11 pb-3 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              </div>
              <span className="ml-2 px-2.5 py-0.5 rounded-md bg-white/10 text-[11px] font-mono text-slate-200 truncate">
                {activeIndex === 0 && "selfbuyer · STEP 01 구매요청서(PR) 품목 및 사용량 기재"}
                {activeIndex === 1 && "selfbuyer · STEP 02 공급사 엑셀 단가 입력 시트"}
                {activeIndex === 2 && "selfbuyer · STEP 03 원클릭 최저가 견적 비교표"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-mono font-bold text-slate-400">
                {activeIndex + 1} / {STEPS.length}
              </span>
              {/* 모바일용 상단 화살표 */}
              <div className="flex sm:hidden items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="이전"
                  className="p-1 rounded-md bg-white/10 text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="다음"
                  className="p-1 rounded-md bg-white/10 text-white cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 슬라이드 본문 */}
          <div className="min-h-[340px] sm:min-h-[370px] flex flex-col justify-center">
            {/* ---------- STEP 01: 구매요청서(PR) 품목 & 사용량 기재 화면 ---------- */}
            {activeIndex === 0 && (
              <div className="p-5 sm:p-7 bg-slate-50/70 space-y-4 animate-in fade-in duration-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                      PURCHASE REQUEST (PR)
                    </span>
                    <h4 className="text-base sm:text-lg font-black text-slate-900">
                      <span className="text-blue-600">살롱순라</span>의 구매요청서
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-black inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> 견적 허용 7일
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-black inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> 최소 3개월 유지
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  {/* 좌측 품목 입력 시트 */}
                  <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100/90 text-[11px] text-slate-600 border-b border-slate-200">
                          <th className="py-2.5 px-3 font-black text-slate-900">품목 *</th>
                          <th className="py-2.5 px-3 font-semibold text-slate-400">브랜드/등급</th>
                          <th className="py-2.5 px-3 font-semibold text-slate-400">보관</th>
                          <th className="py-2.5 px-3 text-right font-black text-slate-900">
                            월 사용량 *
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[
                          { name: "살치살", spec: "상관없음 · 초이스", storage: "냉장", qty: "150 kg" },
                          { name: "차돌박이", spec: "상관없음 · 상관없음", storage: "냉동", qty: "100 kg" },
                          { name: "채끝등심", spec: "상관없음 · 상관없음", storage: "냉장", qty: "100 kg" },
                        ].map((row) => (
                          <tr key={row.name} className="hover:bg-blue-50/40">
                            <td className="py-2.5 px-3 font-black text-slate-900">{row.name}</td>
                            <td className="py-2.5 px-3 text-slate-500 text-[11px]">{row.spec}</td>
                            <td className="py-2.5 px-3 text-slate-500 text-[11px]">{row.storage}</td>
                            <td className="py-2.5 px-3 text-right">
                              <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-mono font-black text-blue-700">
                                {row.qty}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* 우측 공급사 기입 공란 프리뷰 */}
                  <div className="lg:col-span-4 bg-slate-900 text-white rounded-2xl p-4 border border-dashed border-slate-700 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <span className="text-[10px] font-black text-emerald-400">
                        SUPPLIER 제안 영역
                      </span>
                      <p className="text-xs font-extrabold">견적 단가 (공급사 기입란)</p>
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      {["살치살 · 150kg", "차돌박이 · 100kg", "채끝등심 · 100kg"].map((slot) => (
                        <div
                          key={slot}
                          className="px-3 py-2 rounded-lg bg-slate-800 border border-dashed border-slate-600 flex items-center justify-between"
                        >
                          <span className="text-slate-300 font-semibold">{slot}</span>
                          <span className="text-emerald-400 font-mono font-bold">원/kg 예정</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 하단 토글 조건 칩 요약 */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold">
                    배송요일: 상관없음
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">
                    결제: 셀프바이어 안심결제
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold">
                    원산지: 상관없음
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-bold">
                    가공·샘플: 샘플 선요청
                  </span>
                </div>
              </div>
            )}

            {/* ---------- STEP 02: 공급사 엑셀 스타일 단가 입찰 시트 화면 ---------- */}
            {activeIndex === 1 && (
              <div className="p-5 sm:p-7 bg-[#14171c] text-zinc-100 space-y-4 animate-in fade-in duration-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-black">
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      순라정육 · 엑셀 입찰 시트
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold font-mono">
                      견적 접수중 D-6
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[11px] font-mono font-black">
                    <Coins className="w-3.5 h-3.5" />
                    셀프캐시 10,000원 (입찰 -1,000원)
                  </span>
                </div>

                {/* 실제 고밀도 엑셀 테이블 프리뷰 */}
                <div className="rounded-xl border border-zinc-700 overflow-x-auto bg-[#1c2026]">
                  <table className="w-full border-collapse text-xs whitespace-nowrap">
                    <thead>
                      <tr className="bg-[#252a33] text-zinc-300 border-b border-zinc-700 text-[11px]">
                        <th className="py-2 px-2.5 text-center border-r border-zinc-700">#</th>
                        <th className="py-2 px-3 text-left border-r border-zinc-700">요청 품목</th>
                        <th className="py-2 px-3 text-right border-r border-zinc-700">월 소요량</th>
                        <th className="py-2 px-3 text-right border-r border-zinc-700 bg-blue-950/40 text-blue-300">
                          포장단위
                        </th>
                        <th className="py-2 px-3 text-right border-r border-zinc-700 bg-blue-950/40 text-blue-300">
                          포장공급가 (입력)
                        </th>
                        <th className="py-2 px-3 text-right border-r border-zinc-700 bg-emerald-950/40 text-emerald-300">
                          환산 단가 (=가격/단위)
                        </th>
                        <th className="py-2 px-3 text-right bg-emerald-950/25 text-emerald-200">
                          월 예상 공급액
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800 font-mono tabular-nums">
                      {[
                        { no: 1, item: "살치살 (초이스 냉장)", qty: "150 kg", w: "1 kg", p: "32,500원", unit: "32,500원/kg", sum: "4,875,000원" },
                        { no: 2, item: "차돌박이 (세절팩)", qty: "100 kg", w: "1 kg", p: "20,000원", unit: "20,000원/kg", sum: "2,000,000원" },
                        { no: 3, item: "채끝등심 (곡물비육)", qty: "100 kg", w: "1 kg", p: "28,500원", unit: "28,500원/kg", sum: "2,850,000원" },
                      ].map((r) => (
                        <tr key={r.no} className="hover:bg-zinc-800/40">
                          <td className="py-2 px-2.5 text-center text-zinc-500 border-r border-zinc-800">
                            {r.no}
                          </td>
                          <td className="py-2 px-3 font-sans font-bold text-white border-r border-zinc-800">
                            {r.item}
                          </td>
                          <td className="py-2 px-3 text-right text-sky-300 border-r border-zinc-800">
                            {r.qty}
                          </td>
                          <td className="py-2 px-3 text-right text-white bg-blue-950/15 border-r border-zinc-800">
                            {r.w}
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-300 bg-blue-950/15 border-r border-zinc-800">
                            {r.p}
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-400 bg-emerald-950/15 border-r border-zinc-800">
                            {r.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-black text-white bg-emerald-950/10">
                            {r.sum}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#252a33] border-t border-zinc-700 font-black">
                        <td colSpan={2} className="py-2.5 px-3 text-zinc-200 border-r border-zinc-700">
                          합계 (SUM) · 3/3종 취급 (100%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-sky-300 border-r border-zinc-700">
                          350 kg
                        </td>
                        <td colSpan={3} className="py-2.5 px-3 text-right text-zinc-400 border-r border-zinc-700">
                          월 예상 수주 총액 (고정단가 3개월)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-400 text-sm">
                          9,725,000원
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                    <Gavel className="w-3.5 h-3.5" />
                    발송 즉시 구매자 알림(🔔)과 실시간 입찰 대기 화면에 자동 연동
                  </span>
                  <span className="px-3 py-1 rounded-lg bg-emerald-500 text-zinc-950 font-black">
                    입찰서 발송 (-1,000원)
                  </span>
                </div>
              </div>
            )}

            {/* ---------- STEP 03: 원클릭 견적 비교 & 원가 절감 매트릭스 화면 ---------- */}
            {activeIndex === 2 && (
              <div className="p-5 sm:p-7 bg-gradient-to-br from-slate-50 to-indigo-50/40 space-y-4 animate-in fade-in duration-200">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-black text-indigo-600 uppercase tracking-wider">
                      <Sparkles className="w-3 h-3" /> OPTIMAL QUOTE MATRIX
                    </span>
                    <h4 className="text-base sm:text-lg font-black text-slate-900">
                      도착한 공급사 견적 한눈에 비교 &amp; 최적 조합 확정
                    </h4>
                  </div>
                  <div className="px-4 py-2 rounded-2xl bg-emerald-600 text-white shadow-sm text-right">
                    <span className="text-[10px] font-bold text-emerald-100 block">
                      기존 거래처 대비 월 예상 절감액
                    </span>
                    <span className="text-base sm:text-lg font-black font-mono tabular-nums flex items-center gap-1">
                      <TrendingDown className="w-4 h-4 text-emerald-200" />
                      -1,185,000원 (10.9% ↓)
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
                  <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                    <thead>
                      <tr className="bg-slate-100/90 text-[11px] text-slate-600 border-b border-slate-200">
                        <th className="py-2.5 px-3 font-black text-slate-900">요청 품목 (월)</th>
                        <th className="py-2.5 px-3 text-right text-slate-400">기존 매입가</th>
                        <th className="py-2.5 px-3 text-right font-black text-emerald-700 bg-emerald-50/70">
                          순라정육 (3개월 고정)
                        </th>
                        <th className="py-2.5 px-3 text-right font-bold text-slate-700">
                          A축산 도매
                        </th>
                        <th className="py-2.5 px-3 text-right font-bold text-slate-700">
                          B미트 직송
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {[
                        {
                          item: "살치살",
                          qty: "150kg",
                          prev: "35,500원",
                          c1: "32,500원",
                          c2: "33,800원",
                          c3: "34,200원",
                          best: 1,
                        },
                        {
                          item: "차돌박이",
                          qty: "100kg",
                          prev: "23,200원",
                          c1: "20,000원",
                          c2: "20,900원",
                          c3: "19,800원",
                          best: 3,
                        },
                        {
                          item: "채끝등심",
                          qty: "100kg",
                          prev: "32,400원",
                          c1: "28,500원",
                          c2: "29,900원",
                          c3: "30,500원",
                          best: 1,
                        },
                      ].map((row) => (
                        <tr key={row.item}>
                          <td className="py-2.5 px-3 font-sans">
                            <span className="font-black text-slate-900">{row.item}</span>
                            <span className="text-[10px] text-slate-400 ml-1">{row.qty}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-400 line-through">
                            {row.prev}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right ${
                              row.best === 1
                                ? "bg-emerald-50 text-emerald-700 font-black"
                                : "text-slate-700"
                            }`}
                          >
                            {row.best === 1 && (
                              <span className="inline-block mr-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-sans font-black">
                                최저가
                              </span>
                            )}
                            {row.c1}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700">{row.c2}</td>
                          <td
                            className={`py-2.5 px-3 text-right ${
                              row.best === 3
                                ? "bg-emerald-50 text-emerald-700 font-black"
                                : "text-slate-700"
                            }`}
                          >
                            {row.best === 3 && (
                              <span className="inline-block mr-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-sans font-black">
                                최저가
                              </span>
                            )}
                            {row.c3}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-semibold flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-600" />
                    품목별 교차 선택 · 1사 일괄 선정 원클릭 시뮬레이션 지원
                  </span>
                  <span className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-[11px]">
                    연간 약 1,422만원 절감 확정 →
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 우측 화살표 */}
        <button
          type="button"
          onClick={handleNext}
          aria-label="다음 단계 화면 보기"
          className="hidden sm:flex w-12 h-12 rounded-full bg-white border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50 shadow-lg items-center justify-center text-slate-700 hover:text-blue-700 shrink-0 transition cursor-pointer"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* =========================================================================
          하단 단계 빠른 이동 버튼 (좌우 화살표와 함께 01 · 02 · 03 즉시 전환)
         ========================================================================= */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
        {STEPS.map((step, idx) => {
          const isActive = activeIndex === idx;
          const activeBtn =
            step.accent === "blue"
              ? "bg-blue-600 text-white border-blue-600 shadow-sm"
              : step.accent === "emerald"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                : "bg-indigo-600 text-white border-indigo-600 shadow-sm";

          return (
            <button
              key={step.num}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`px-3.5 py-2 rounded-full border text-xs font-black transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? activeBtn
                  : "bg-white text-slate-500 border-slate-200 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <span className="font-mono">{step.num}</span>
              <span>{step.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
