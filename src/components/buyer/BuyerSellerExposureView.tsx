"use client";

import React from "react";
import { useRole } from "@/contexts/RoleContext";
import { BUYER_BADGE_STYLES, getEarnedBadgeStyle, getRevenueTierStyle } from "@/lib/auth-storage";
import { UnifiedRfq } from "@/lib/unified-rfq-store";
import { SelectedPurchaseItem } from "@/components/buyer/BuyerItemSelection";
import { PrRow } from "@/components/buyer/BuyerPurchaseRequest";
import {
  Eye,
  ArrowLeft,
  ArrowRight,
  MapPin,
  BadgeCheck,
  Flame,
  ShieldCheck,
  Building2,
  Clock,
  Sparkles,
  CheckCircle2,
  Send,
} from "lucide-react";

interface BuyerSellerExposureViewProps {
  submittedRfq?: UnifiedRfq | null;
  draftRows?: PrRow[];
  selectedItems?: SelectedPurchaseItem[];
  onBackToPR: () => void;
  onProceedToOptimalQuote: () => void;
}

const NEIGHBOR_STORES = [
  {
    name: "살롱순라",
    badge: "직전년도 매출 10억+",
    extraBadge: "🔥 활성화 매장",
    appeal: ["익선동 한옥 다이닝 · 와인바", "결제일 칼입금 · 영업 6년차"],
    wanted: ["살치 (초이스 냉장)", "차돌박이", "채끝등심"],
  },
];

export function BuyerSellerExposureView({
  submittedRfq,
  draftRows = [],
  selectedItems = [],
  onBackToPR,
  onProceedToOptimalQuote,
}: BuyerSellerExposureViewProps) {
  const { currentUser } = useRole();

  const isBuyerLoggedIn = currentUser?.role === "RESTAURANT";
  const myStoreName =
    submittedRfq?.profiles?.company_name ||
    (isBuyerLoggedIn ? currentUser?.name : "제이앤디");

  const myRegion =
    submittedRfq?.region ||
    (isBuyerLoggedIn && currentUser?.regions?.[0]) ||
    "종로구";

  const shortDistrict = myRegion.includes("강남")
    ? "강남구"
    : myRegion.includes("마포")
      ? "마포구"
      : myRegion.includes("성동")
        ? "성동구"
        : myRegion.includes("성남")
          ? "성남시"
          : "종로구";

  const myRevenueTier = isBuyerLoggedIn ? currentUser?.lastYearRevenueTier || "10억 ~ 15억" : "10억 ~ 15억";
  const revStyle = getRevenueTierStyle(myRevenueTier);

  const myOperatingYears = isBuyerLoggedIn ? currentUser?.operatingYears || 5 : 5;
  const myIsActiveStore = isBuyerLoggedIn ? (currentUser?.naverReviewCount || 0) >= 3000 : true;
  const mySafePayLabel = isBuyerLoggedIn
    ? (currentUser?.safePayTxCount || 0) >= 3
      ? "셀프바이어 안심결제 인증"
      : currentUser?.safePayOptIn
        ? `안심결제 진행 (${currentUser?.safePayTxCount || 0}/3회)`
        : null
    : "안심결제 진행 (0/3회)";

  // 구매요청서(PR)에 담긴 품목 리스트 (3단계 입력 kg/단위/스펙을 100% 동일하게 반영)
  const myWantedItems = submittedRfq?.rfq_items?.length
    ? submittedRfq.rfq_items.map((it) => ({
        name: it.standard_items.item_name,
        spec:
          [it.brand, it.grade, it.storage_type]
            .filter((v) => v && v !== "상관없음")
            .join(" · ") || "상관없음",
        qty: `${Number(it.monthly_qty).toLocaleString()}${it.standard_items.base_unit}`,
      }))
    : draftRows.length > 0
      ? draftRows.map((row) => {
          const finalBrand =
            row.brand === "직접 입력" ? row.customBrand?.trim() || "상관없음" : row.brand;
          const finalGrade =
            row.grade === "직접 입력" ? row.customGrade?.trim() || "상관없음" : row.grade;
          const qtyNum = Number(row.monthlyQty) || 0;
          return {
            name: row.itemName,
            spec:
              [finalBrand, finalGrade, row.storageType]
                .filter((v) => v && v !== "상관없음")
                .join(" · ") || "상관없음",
            qty: `${qtyNum.toLocaleString()}${row.unit}`,
          };
        })
      : selectedItems.length > 0
        ? selectedItems.map((it) => ({
            name: it.itemName,
            spec: "상관없음",
            qty: "100kg",
          }))
        : [
            { name: "살치", spec: "상관없음", qty: "100kg" },
            { name: "차돌박이", spec: "상관없음", qty: "100kg" },
            { name: "채끝", spec: "상관없음", qty: "100kg" },
          ];

  return (
    <div className="min-h-[80vh] bg-slate-50/70 pb-20">
      {/* 상단 설명 헤더 */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
              <Eye className="w-3.5 h-3.5 text-emerald-600" />
              <span>구매자(SELFBUYER) 화면 4 · 공급사(Seller)에게 노출되는 내 매장 현황</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight break-keep">
              사장님의 매장이 공급사(Seller)들에게{" "}
              <span className="text-blue-600">이렇게 노출</span>되고 있습니다
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed break-keep">
              <strong>화면 1(회원가입 신뢰 배지)</strong>과{" "}
              <strong>화면 3(구매요청서 희망 품목)</strong>이 공급사 탐색 화면에 실시간 반영되었습니다.
              이제 사장님은 별도로 업체를 찾아다니실 필요 없이{" "}
              <strong className="text-slate-900">정해진 기일까지 기다리시기만 하면 됩니다.</strong>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToPR}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>화면 3 (구매요청서)</span>
            </button>
            <button
              type="button"
              onClick={onProceedToOptimalQuote}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-md transition cursor-pointer"
            >
              <span>화면 5 · 도착한 최적 견적 보기</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* =========================================================================
          판매자(SUPPLIER) 첫 화면 미러 프레임 (화이트보드 이미지 구조 완벽 반영)
         ========================================================================= */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        <div className="bg-white rounded-3xl border-2 border-slate-300 shadow-xl overflow-hidden">
          {/* 브라우저 프레임 상단 바 */}
          <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="ml-2 font-black text-emerald-300">
                👔 판매자(SUPPLIER)의 첫 화면 — 실제 유통사가 보는 화면 미리보기
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold">
              실시간 노출 중 · {myStoreName}
            </span>
          </div>

          {/* 판매자 첫 화면 본문 (화이트보드 레이아웃) */}
          <div className="p-6 sm:p-10 space-y-8 bg-[#fcfcfd]">
            {/* 중앙 브랜드 헤더 */}
            <div className="text-center space-y-1">
              <div className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                selfbuyer
              </div>
              <p className="text-xs text-slate-400 font-medium">
                거래처 발굴부터, 견적 비교까지
              </p>
            </div>

            {/* 좌측 시/도 & 권역 타이틀 */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="flex items-center gap-4">
                <div className="px-4 py-2 rounded-2xl bg-slate-900 text-white font-black text-base">
                  서울
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-lg sm:text-xl font-black text-slate-950">
                    <MapPin className="w-5 h-5 text-blue-600" />
                    <span>
                      <strong className="text-blue-600">{shortDistrict}</strong>에 위치한 사장님들
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    유통사가 별도 영업 방문 없이 매장의 신뢰 배지와 구매요청서 품목을 보고 바로 견적을 보냅니다.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {shortDistrict}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">중구</span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">강남구</span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">성동구</span>
              </div>
            </div>

            {/* 섹션: 육류 업체를 찾고 있어요 */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <span>🥩 육류 업체를 찾고 있어요</span>
                  <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                    내 매장 최상단 추천 노출
                  </span>
                </h2>
              </div>

              {/* 가로 매장 카드 그리드 (1번: 내 매장 스포트라이트 + 이웃 매장들) */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* ⭐ 1번 카드: 방금 가입 & PR 작성한 '내 매장' 실시간 노출 카드 */}
                <div className="lg:col-span-2 rounded-3xl border-2 border-blue-600 bg-white p-5 shadow-lg shadow-blue-600/10 relative flex flex-col justify-between space-y-4">
                  <div className="absolute -top-3 left-5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black shadow-sm">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    <span>내 매장 · 셀러 화면 우선 노출 중</span>
                  </div>

                  <div className="pt-2 space-y-3">
                    {/* 상단 신뢰 배지 영역 (비비드 레인보우 컬러 구분) */}
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black ${revStyle.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${revStyle.dotClass}`} />
                        작년 매출 {myRevenueTier}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black ${BUYER_BADGE_STYLES.operating_years}`}
                      >
                        <Building2 className="w-2.5 h-2.5" />
                        영업 {myOperatingYears}년차
                      </span>
                      {myIsActiveStore && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black ${BUYER_BADGE_STYLES.active_store}`}
                        >
                          <Flame className="w-2.5 h-2.5" />
                          활성화 매장
                        </span>
                      )}
                      {mySafePayLabel && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black ${BUYER_BADGE_STYLES.safe_pay}`}
                        >
                          <ShieldCheck className="w-2.5 h-2.5" />
                          {mySafePayLabel}
                        </span>
                      )}
                    </div>

                    {/* 매장명 */}
                    <div>
                      <h3 className="text-xl font-black text-slate-950 flex items-center gap-1.5">
                        <span>{myStoreName}</span>
                        <BadgeCheck className="w-5 h-5 text-blue-600" />
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {myRegion} · {isBuyerLoggedIn ? currentUser?.cuisine || "육류 전문 외식매장" : "한식/고깃집·다이닝"}
                      </p>
                    </div>

                    {/* 매장 어필 정보 */}
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1 text-[11px]">
                      <span className="font-extrabold text-slate-700 block">매장 어필 정보</span>
                      <p className="text-slate-600">
                        • 견적 허용: <strong>{submittedRfq?.quote_accept_period || "7일 이내 마감"}</strong>
                      </p>
                      <p className="text-slate-600">
                        • 단가 최소 유효기간:{" "}
                        <strong className="text-blue-700">
                          {submittedRfq?.min_valid_period || "최소 3개월 이상 유지"}
                        </strong>
                      </p>
                      <p className="text-slate-600">
                        • 결제 조건: <strong>{submittedRfq?.payment_terms || "셀프바이어 안심결제(3회)"}</strong>
                      </p>
                    </div>

                    {/* 원하는 품목 (PR 연동) */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-extrabold text-slate-700 block">
                        원하는 품목 (구매요청서 PR 반영)
                      </span>
                      <div className="space-y-1.5">
                        {myWantedItems.map((it, i) => (
                          <div
                            key={`${it.name}-${i}`}
                            className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50/60 border border-blue-100 text-xs"
                          >
                            <div>
                              <span className="font-black text-slate-900">{it.name}</span>
                              {it.spec && (
                                <span className="text-[10px] text-slate-500 ml-1.5">
                                  ({it.spec})
                                </span>
                              )}
                            </div>
                            <span className="font-mono font-black text-blue-700 shrink-0">
                              월 {it.qty}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 공급사 입장 액션 버튼 표시 (시각적 이해용) */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-emerald-700 font-extrabold flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      공급사 4곳 열람 · 견적 작성 중
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[10px] inline-flex items-center gap-1">
                      <Send className="w-3 h-3 text-emerald-400" />
                      견적 보내기
                    </span>
                  </div>
                </div>

                {/* 이웃 매장 카드들 (화이트보드 살롱순라 / 퍼블릭 도원 / 더 멜란지 / 영춘옥) */}
                {NEIGHBOR_STORES.slice(0, 3).map((store) => (
                  <div
                    key={store.name}
                    className="rounded-3xl border border-slate-200 bg-white/90 p-4 flex flex-col justify-between space-y-3 opacity-85 hover:opacity-100 transition"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${getEarnedBadgeStyle(store.badge)}`}
                        >
                          {store.badge}
                        </span>
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${getEarnedBadgeStyle(store.extraBadge)}`}
                        >
                          {store.extraBadge}
                        </span>
                      </div>
                      <h4 className="text-base font-black text-slate-900">{store.name}</h4>
                      <div className="text-[11px] text-slate-500 space-y-0.5">
                        <span className="font-bold text-slate-700 block">매장 어필 정보</span>
                        {store.appeal.map((a) => (
                          <p key={a} className="truncate">
                            • {a}
                          </p>
                        ))}
                      </div>
                      <div className="pt-2 border-t border-slate-100 text-[11px] space-y-1">
                        <span className="font-bold text-slate-700 block">원하는 품목</span>
                        {store.wanted.map((w) => (
                          <p key={w} className="text-slate-600 truncate">
                            · {w}
                          </p>
                        ))}
                      </div>
                    </div>

                    <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span>{shortDistrict} 노출 중</span>
                      <span className="font-bold text-slate-600">견적 진행중</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 하단 핵심 안내 & 화면 5 이동 CTA */}
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>사장님은 이제 기다리시기만 하면 됩니다!</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black">
              여러 공급사로부터 도착한 견적, 최종적으로 어떻게 정리되어 보일까요?
            </h3>
            <p className="text-xs sm:text-sm text-slate-300">
              복잡한 견적서들을 하나하나 비교할 필요 없이, 셀프바이어가{" "}
              <strong className="text-white">최적 견적안 1표</strong>로 자동 정리해 드립니다.
            </p>
          </div>

          <button
            type="button"
            onClick={onProceedToOptimalQuote}
            className="w-full md:w-auto px-7 py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
          >
            <span>화면 5 · 도착한 최적 견적안 확인 &amp; 거래처 확정</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
