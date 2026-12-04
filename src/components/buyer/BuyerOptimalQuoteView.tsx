"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRole } from "@/contexts/RoleContext";
import { UnifiedRfq } from "@/lib/unified-rfq-store";
import { SelectedPurchaseItem } from "@/components/buyer/BuyerItemSelection";
import { PrRow } from "@/components/buyer/BuyerPurchaseRequest";
import {
  Award,
  ArrowLeft,
  Check,
  CheckCircle2,
  TrendingDown,
  ShieldCheck,
  Calendar,
  Truck,
  Sparkles,
  Building2,
  Layers,
  Lock,
  FileSpreadsheet,
  RotateCcw,
} from "lucide-react";

interface QuoteItemRow {
  id: string;
  category: string;
  itemName: string;
  spec: string;
  monthlyQty: number;
  unit: string;
  marketAvgPrice: number;
  supplierPrices: Record<string, number>;
}

interface QuoteSupplier {
  id: string;
  name: string;
  region: string;
  rating: string;
  validPeriodLabel: string;
  validDays: number;
  isLongTermValid: boolean;
  delivery: string;
  payment: string;
  badge: string;
}

const QUOTE_SUPPLIERS: QuoteSupplier[] = [
  {
    id: "sup-belel",
    name: "벨엘미트 (마장동)",
    region: "마장동 직송",
    rating: "4.9",
    validPeriodLabel: "3개월 단가 고정",
    validDays: 90,
    isLongTermValid: true,
    delivery: "주 3회 새벽 06:00",
    payment: "월말정산 / 안심결제",
    badge: "장기 고정 · 공식 파트너",
  },
  {
    id: "sup-hangyeol",
    name: "한결축산 F&B",
    region: "HACCP 가공장",
    rating: "4.8",
    validPeriodLabel: "6개월 단가 고정",
    validDays: 180,
    isLongTermValid: true,
    delivery: "주 3회 오전 08:00",
    payment: "월말정산 / 카드",
    badge: "최장 유효기간",
  },
  {
    id: "sup-dongyang",
    name: "동양축산 특가몰",
    region: "성동 도매센터",
    rating: "4.7",
    validPeriodLabel: "14일 단기 특가",
    validDays: 14,
    isLongTermValid: false,
    delivery: "익일 새벽 직송",
    payment: "인수 즉시 / 안심결제",
    badge: "재고 긴급 초특가",
  },
  {
    id: "sup-keimeat",
    name: "성동케이미트",
    region: "서울 전역 직배송",
    rating: "4.8",
    validPeriodLabel: "3개월 단가 고정",
    validDays: 90,
    isLongTermValid: true,
    delivery: "매일 새벽 배송",
    payment: "익월 10일 / 안심결제",
    badge: "세절·소분 지원",
  },
];

// 품목명에 맞는 현실적인 기준 시세(원/kg) 추정
function estimateBasePrice(itemName: string): number {
  const n = itemName.toLowerCase();
  if (n.includes("안심")) return 48000;
  if (n.includes("살치")) return 35000;
  if (n.includes("채끝") || n.includes("등심")) return 33000;
  if (n.includes("알목심") || n.includes("부채")) return 28000;
  if (n.includes("차돌") || n.includes("우삼겹")) return 24000;
  if (n.includes("갈비")) return 29000;
  if (n.includes("삼겹") || n.includes("항정")) return 18500;
  if (n.includes("목살") || n.includes("가브리")) return 16500;
  if (n.includes("양지") || n.includes("사태")) return 21000;
  return 26000;
}

interface BuyerOptimalQuoteViewProps {
  submittedRfq?: UnifiedRfq | null;
  draftRows?: PrRow[];
  selectedItems?: SelectedPurchaseItem[];
  onBackToSellerPreview: () => void;
  onRestartFlow?: () => void;
}

export function BuyerOptimalQuoteView({
  submittedRfq,
  draftRows = [],
  selectedItems = [],
  onBackToSellerPreview,
  onRestartFlow,
}: BuyerOptimalQuoteViewProps) {
  const { currentUser } = useRole();

  const storeName =
    submittedRfq?.profiles?.company_name ||
    (currentUser?.role === "RESTAURANT" ? currentUser.name : "제이앤디");

  // PR 품목 기반 도착 견적 매트릭스 생성 (3~4단계와 kg/단위/스펙 100% 일치 보장)
  const quoteRows: QuoteItemRow[] = useMemo(() => {
    const rawItems = submittedRfq?.rfq_items?.length
      ? submittedRfq.rfq_items.map((it) => ({
          id: it.id,
          category: it.standard_items.category || "육류",
          itemName: it.standard_items.item_name,
          spec:
            [it.brand, it.grade, it.storage_type]
              .filter((v) => v && v !== "상관없음")
              .join(" / ") || "상관없음",
          monthlyQty: Number(it.monthly_qty) || 1,
          unit: it.standard_items.base_unit || "kg",
        }))
      : draftRows.length > 0
        ? draftRows.map((row) => {
            const finalBrand =
              row.brand === "직접 입력" ? row.customBrand?.trim() || "상관없음" : row.brand;
            const finalGrade =
              row.grade === "직접 입력" ? row.customGrade?.trim() || "상관없음" : row.grade;
            return {
              id: row.id,
              category: row.category || "육류",
              itemName: row.itemName,
              spec:
                [finalBrand, finalGrade, row.storageType]
                  .filter((v) => v && v !== "상관없음")
                  .join(" / ") || "상관없음",
              monthlyQty: Math.max(1, Number(row.monthlyQty) || 100),
              unit: row.unit || "kg",
            };
          })
        : selectedItems.length > 0
          ? selectedItems.map((it, idx) => ({
              id: `sel-${idx}-${it.itemName}`,
              category: it.category || "육류",
              itemName: it.itemName,
              spec: "상관없음",
              monthlyQty: 100,
              unit: "kg",
            }))
          : [
              {
                id: "default-1",
                category: "육류",
                itemName: "살치",
                spec: "상관없음",
                monthlyQty: 100,
                unit: "kg",
              },
              {
                id: "default-2",
                category: "육류",
                itemName: "차돌박이",
                spec: "상관없음",
                monthlyQty: 100,
                unit: "kg",
              },
              {
                id: "default-3",
                category: "육류",
                itemName: "채끝",
                spec: "상관없음",
                monthlyQty: 100,
                unit: "kg",
              },
            ];

    // 각 품목별로 공급사마다 현실적인 단가 편차 부여 (최저가 조합이 자연스럽게 형성되도록)
    const multipliersByRow = [
      { "sup-belel": 0.90, "sup-hangyeol": 0.93, "sup-dongyang": 0.87, "sup-keimeat": 0.92 },
      { "sup-belel": 0.91, "sup-hangyeol": 0.88, "sup-dongyang": 0.90, "sup-keimeat": 0.86 },
      { "sup-belel": 0.88, "sup-hangyeol": 0.91, "sup-dongyang": 0.85, "sup-keimeat": 0.89 },
    ];

    return rawItems.map((item, idx) => {
      const marketAvg = estimateBasePrice(item.itemName);
      const mult = multipliersByRow[idx % multipliersByRow.length];
      const round100 = (v: number) => Math.round(v / 100) * 100;
      return {
        ...item,
        marketAvgPrice: marketAvg,
        supplierPrices: {
          "sup-belel": round100(marketAvg * mult["sup-belel"]),
          "sup-hangyeol": round100(marketAvg * mult["sup-hangyeol"]),
          "sup-dongyang": round100(marketAvg * mult["sup-dongyang"]),
          "sup-keimeat": round100(marketAvg * mult["sup-keimeat"]),
        },
      };
    });
  }, [submittedRfq, draftRows, selectedItems]);

  // 품목별 선택된 공급사 맵 (중복/교차 선택 가능!)
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [strategy, setStrategy] = useState<"optimal" | "longterm" | "single" | "custom">("optimal");
  const [confirmedContract, setConfirmedContract] = useState(false);

  // 전략별 자동 계산 함수
  const applyStrategy = (mode: "optimal" | "longterm" | "single") => {
    setStrategy(mode);
    const next: Record<string, string> = {};

    if (mode === "optimal") {
      // 각 품목별 전체 최저가
      quoteRows.forEach((row) => {
        let bestId = QUOTE_SUPPLIERS[0].id;
        let bestPrice = Infinity;
        QUOTE_SUPPLIERS.forEach((sup) => {
          const p = row.supplierPrices[sup.id];
          if (p < bestPrice) {
            bestPrice = p;
            bestId = sup.id;
          }
        });
        next[row.id] = bestId;
      });
    } else if (mode === "longterm") {
      // 유효기간 3개월 이상(isLongTermValid)인 업체 중 품목별 최저가
      const longTermSuppliers = QUOTE_SUPPLIERS.filter((s) => s.isLongTermValid);
      quoteRows.forEach((row) => {
        let bestId = longTermSuppliers[0].id;
        let bestPrice = Infinity;
        longTermSuppliers.forEach((sup) => {
          const p = row.supplierPrices[sup.id];
          if (p < bestPrice) {
            bestPrice = p;
            bestId = sup.id;
          }
        });
        next[row.id] = bestId;
      });
    } else {
      // 1개사 몰아주기 총액 최저가
      let bestSupId = QUOTE_SUPPLIERS[0].id;
      let bestTotal = Infinity;
      QUOTE_SUPPLIERS.forEach((sup) => {
        const total = quoteRows.reduce(
          (acc, row) => acc + row.supplierPrices[sup.id] * row.monthlyQty,
          0
        );
        if (total < bestTotal) {
          bestTotal = total;
          bestSupId = sup.id;
        }
      });
      quoteRows.forEach((row) => {
        next[row.id] = bestSupId;
      });
    }
    setSelection(next);
  };

  useEffect(() => {
    applyStrategy("optimal");
  }, [quoteRows]);

  const handleSelectCell = (rowId: string, supplierId: string) => {
    setStrategy("custom");
    setSelection((prev) => ({ ...prev, [rowId]: supplierId }));
  };

  // 실시간 집계
  const summary = useMemo(() => {
    let marketTotal = 0;
    let selectedTotal = 0;
    const bySupplier = new Map<string, { supplier: QuoteSupplier; items: string[]; subtotal: number }>();

    quoteRows.forEach((row) => {
      marketTotal += row.marketAvgPrice * row.monthlyQty;
      const supId = selection[row.id] || QUOTE_SUPPLIERS[0].id;
      const unitPrice = row.supplierPrices[supId] || row.marketAvgPrice;
      const subtotal = unitPrice * row.monthlyQty;
      selectedTotal += subtotal;

      const supObj = QUOTE_SUPPLIERS.find((s) => s.id === supId) || QUOTE_SUPPLIERS[0];
      const existing = bySupplier.get(supId);
      if (existing) {
        existing.items.push(row.itemName);
        existing.subtotal += subtotal;
      } else {
        bySupplier.set(supId, {
          supplier: supObj,
          items: [row.itemName],
          subtotal,
        });
      }
    });

    const monthlySaving = Math.max(0, marketTotal - selectedTotal);
    const savingPct = marketTotal > 0 ? ((monthlySaving / marketTotal) * 100).toFixed(1) : "0.0";

    return {
      marketTotal,
      selectedTotal,
      monthlySaving,
      savingPct,
      selectedSuppliers: Array.from(bySupplier.values()),
    };
  }, [quoteRows, selection]);

  // ==================== 거래처 최종 확정 완료 화면 ====================
  if (confirmedContract) {
    return (
      <div className="min-h-[75vh] bg-slate-50 py-12 px-4">
        <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-700 p-8 text-white text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9 text-emerald-200" />
            </div>
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-[11px] font-extrabold">
              거래처 확정 (PO 체결 완료)
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              {storeName}의 최적 거래처가 확정되었습니다!
            </h2>
            <p className="text-sm text-blue-100">
              월 예상 절감액{" "}
              <strong className="text-amber-300 text-base">
                {summary.monthlySaving.toLocaleString()}원 (-{summary.savingPct}%)
              </strong>{" "}
              조건으로 선택하신 {summary.selectedSuppliers.length}개 공급사에 확정 알림이 발송되었습니다.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                최종 확정 거래처 및 배정 품목
              </h3>
              {summary.selectedSuppliers.map(({ supplier, items, subtotal }) => (
                <div
                  key={supplier.id}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-slate-950 text-base">{supplier.name}</span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                          supplier.isLongTermValid
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {supplier.validPeriodLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      확정 품목: <strong className="text-slate-900">{items.join(", ")}</strong> ·{" "}
                      {supplier.delivery} · {supplier.payment}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-slate-400 block">월 예상 발주액</span>
                    <span className="text-lg font-black text-blue-600 tabular-nums">
                      {subtotal.toLocaleString()}원
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <Link
                href="/admin"
                className="py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>관리자 관제 센터 확인</span>
              </Link>
              <button
                type="button"
                onClick={() => setConfirmedContract(false)}
                className="py-3.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer transition"
              >
                최적 견적표 다시 조정
              </button>
              {onRestartFlow && (
                <button
                  type="button"
                  onClick={onRestartFlow}
                  className="py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>화면 1부터 다시 체험</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 메인 화면 5: 심플 최적 견적 정리 & 거래처 확정 ====================
  return (
    <div className="min-h-[80vh] bg-slate-50/70 pb-24">
      {/* 상단 헤더 */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold">
              <Award className="w-3.5 h-3.5 text-blue-600" />
              <span>구매자(SELFBUYER) 화면 5 · 도착한 견적 최적안 정리 &amp; 거래처 확정</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight break-keep">
              {storeName}에 도착한 4개 공급사 견적,{" "}
              <span className="text-blue-600">최적안으로 자동 정리</span>했습니다
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 break-keep">
              복잡한 견적서를 일일이 열어볼 필요 없이, <strong>단가와 유효기간</strong>을 한눈에
              비교하고 품목별로 원하는 공급사를 자유롭게 <strong>중복(교차) 선택</strong>해 바로
              거래처를 확정하세요.
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToSellerPreview}
            className="self-start lg:self-center inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>화면 4 (셀러 노출 현황)</span>
          </button>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {/* 1. 상단 핵심 요약 KPI 3카드 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500">시중 평균 대비 월 절감액</span>
              <div className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1 tabular-nums">
                -{summary.monthlySaving.toLocaleString()}원
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mt-1">
                <TrendingDown className="w-3.5 h-3.5" />
                평균 {summary.savingPct}% 원가 절감 (연 {(summary.monthlySaving * 12).toLocaleString()}원)
              </span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500">선택 조합 월 예상 매입 총액</span>
              <div className="text-2xl sm:text-3xl font-black text-slate-950 mt-1 tabular-nums">
                {summary.selectedTotal.toLocaleString()}원
              </div>
              <span className="text-xs text-slate-400 line-through">
                기존 예상 {summary.marketTotal.toLocaleString()}원
              </span>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-3xl border border-slate-800 p-5 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-blue-300">선택된 확정 거래처 구성</span>
            <div className="text-2xl font-black text-white mt-1">
              {summary.selectedSuppliers.length}개사{" "}
              <span className="text-sm font-bold text-emerald-400">
                ({summary.selectedSuppliers.length === 1 ? "일괄 발주" : "품목별 교차 선택"})
              </span>
            </div>
            <div className="text-[11px] text-slate-300 truncate mt-1">
              {summary.selectedSuppliers.map((s) => s.supplier.name).join(" · ")}
            </div>
          </div>
        </div>

        {/* 2. 원클릭 최적안 전환 탭 (최저가 / 장기 유효기간 우선 / 1사 일괄) */}
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyStrategy("optimal")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                strategy === "optimal"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>⚡ AI 최저가 최적안 (자동 조합)</span>
            </button>

            <button
              type="button"
              onClick={() => applyStrategy("longterm")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                strategy === "longterm"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>🔒 장기 유효기간(3개월+) 우선 최적안</span>
            </button>

            <button
              type="button"
              onClick={() => applyStrategy("single")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                strategy === "single"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>🏢 1개사 일괄 최저가</span>
            </button>
          </div>

          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-600" />
            <span>아래 표의 단가 셀을 클릭하면 품목별로 공급사를 직접 중복·교차 선택할 수 있습니다.</span>
          </span>
        </div>

        {/* 3. 심플 최적 견적 비교표 (품목 × 공급사 매트릭스 + 유효기간 명시) */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="py-4 px-5 text-xs font-black text-slate-900 w-64 border-r border-slate-200">
                    구매요청 품목 (PR)
                    <span className="block text-[10px] font-medium text-slate-400 mt-0.5">
                      카테고리 · 품목 · 규격 · 월 사용량
                    </span>
                  </th>

                  {QUOTE_SUPPLIERS.map((sup) => (
                    <th
                      key={sup.id}
                      className="py-4 px-4 border-r last:border-r-0 border-slate-200 align-top"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-black text-slate-950">{sup.name}</span>
                          <span className="text-[10px] font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                            ★ {sup.rating}
                          </span>
                        </div>

                        {/* 단가 유효기간 핵심 강조 뱃지 (회의 논의 반영) */}
                        <div className="flex items-center gap-1 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                              sup.isLongTermValid
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}
                          >
                            <Calendar className="w-2.5 h-2.5" />
                            유효: {sup.validPeriodLabel}
                          </span>
                        </div>

                        <p className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                          <Truck className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>
                            {sup.delivery} · {sup.payment}
                          </span>
                        </p>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {quoteRows.map((row) => {
                  const minPrice = Math.min(...Object.values(row.supplierPrices));
                  const chosenSupId = selection[row.id];

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/50 transition-colors">
                      {/* 품목 정보 */}
                      <td className="py-4 px-5 border-r border-slate-200 bg-white">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {row.category}
                          </span>
                          <span className="text-sm font-black text-slate-950">{row.itemName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">{row.spec}</p>
                        <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                          <span className="font-mono font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                            월 {row.monthlyQty.toLocaleString()}
                            {row.unit}
                          </span>
                          <span className="text-slate-400 line-through font-mono">
                            평균 {row.marketAvgPrice.toLocaleString()}원
                          </span>
                        </div>
                      </td>

                      {/* 공급사별 단가 셀 (클릭 시 중복/교차 선택) */}
                      {QUOTE_SUPPLIERS.map((sup) => {
                        const price = row.supplierPrices[sup.id];
                        const isLowest = price === minPrice;
                        const isChosen = chosenSupId === sup.id;
                        const rowMonthlyCost = price * row.monthlyQty;

                        return (
                          <td
                            key={sup.id}
                            onClick={() => handleSelectCell(row.id, sup.id)}
                            className={`py-4 px-4 border-r last:border-r-0 border-slate-200 cursor-pointer transition-all select-none ${
                              isChosen
                                ? "bg-blue-50/90 ring-2 ring-inset ring-blue-600"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1">
                                  {isLowest && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">
                                      최저가
                                    </span>
                                  )}
                                  {!sup.isLongTermValid && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                                      단기유효
                                    </span>
                                  )}
                                </div>

                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                    isChosen
                                      ? "bg-blue-600 text-white shadow-xs"
                                      : "border border-slate-300 bg-white"
                                  }`}
                                >
                                  {isChosen && <Check className="w-3 h-3 stroke-[3]" />}
                                </span>
                              </div>

                              <div
                                className={`text-lg font-black tabular-nums ${
                                  isChosen ? "text-blue-700" : "text-slate-900"
                                }`}
                              >
                                {price.toLocaleString()}
                                <span className="text-xs font-bold text-slate-500 ml-0.5">
                                  원/{row.unit}
                                </span>
                              </div>

                              <div className="text-[11px] font-mono text-slate-500">
                                월 {rowMonthlyCost.toLocaleString()}원
                              </div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. 하단 최종 거래처 확정 액션 바 */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-extrabold">
              <ShieldCheck className="w-4 h-4" />
              <span>최종 확정 요약 ({summary.selectedSuppliers.length}개 거래처 선택됨)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {summary.selectedSuppliers.map(({ supplier, items, subtotal }) => (
                <span
                  key={supplier.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs"
                >
                  <strong className="text-white">{supplier.name}</strong>
                  <span className="text-blue-300">({items.join(", ")})</span>
                  <span className="font-mono font-bold text-emerald-300">
                    {subtotal.toLocaleString()}원
                  </span>
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setConfirmedContract(true);
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            className="w-full lg:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-500 hover:to-emerald-400 text-white font-black text-base shadow-lg flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>선택한 거래처로 최종 확정하기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
