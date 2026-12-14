"use client";

import React, { Suspense, useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getUnifiedRfqById, getUnifiedRfqs, UnifiedRfq } from "@/lib/unified-rfq-store";
import {
  ArrowLeft,
  Loader2,
  Gavel,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Scale,
  Package,
  Truck,
  CreditCard,
} from "lucide-react";

interface LiveBidView {
  id: string;
  supplierName: string;
  moqAmount: number;
  priceLockType: string;
  estimatedMonthlyTotal: number;
  createdAt: string;
  itemQuotes: Array<{
    itemName: string;
    unitPrice: number;
    monthlyQty: number;
    baseUnit: string;
  }>;
}

function LiveBidStatusContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id") || "";
  const supabase = useMemo(() => createClient(), []);

  const [rfq, setRfq] = useState<UnifiedRfq | null>(null);
  const [bids, setBids] = useState<LiveBidView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const loadLiveStatus = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        const allLocal = getUnifiedRfqs();
        const targetId = requestedId || allLocal[0]?.id || "d0000000-0000-0000-0000-000000000001";

        let resolvedRfq: UnifiedRfq | null =
          allLocal.find((r) => r.id === targetId) || getUnifiedRfqById(targetId);

        const mergedBids: LiveBidView[] = [];
        const seenBidIds = new Set<string>();

        // 1. Supabase 실시간 공고 + 입찰 조회
        try {
          if (/^[0-9a-f-]{36}$/i.test(targetId)) {
            const { data: dbRfq } = await supabase
              .from("rfqs")
              .select("*, profiles(company_name, address), rfq_items(*, standard_items(*))")
              .eq("id", targetId)
              .single();

            if (dbRfq) {
              resolvedRfq = {
                id: dbRfq.id,
                restaurant_id: dbRfq.restaurant_id,
                title: dbRfq.title,
                region: dbRfq.region,
                contract_months: dbRfq.contract_months || 3,
                delivery_days: dbRfq.delivery_days || [],
                payment_terms: dbRfq.payment_terms || "협의",
                deadline: dbRfq.deadline,
                status: dbRfq.status || "OPEN",
                created_at: dbRfq.created_at,
                quote_accept_period: dbRfq.quote_accept_period,
                min_valid_period: dbRfq.min_valid_period,
                delivery_time_slot: dbRfq.delivery_time_slot,
                origin_preference: dbRfq.origin_preference,
                processing_type: dbRfq.processing_type,
                sample_requested: dbRfq.sample_requested,
                special_note: dbRfq.special_note,
                profiles: {
                  company_name: dbRfq.profiles?.company_name || "구매자 매장",
                  address: dbRfq.profiles?.address || dbRfq.region,
                },
                rfq_items: (dbRfq.rfq_items || []).map((it: any) => ({
                  id: it.id,
                  rfq_id: it.rfq_id,
                  standard_item_id: it.standard_item_id,
                  monthly_qty: Number(it.monthly_qty) || 1,
                  current_unit_price: it.current_unit_price,
                  standard_items: {
                    item_name: it.item_name || it.standard_items?.item_name || "식자재",
                    base_unit: it.base_unit || it.standard_items?.base_unit || "kg",
                    category: it.category || it.standard_items?.category || "육류",
                    spec: it.spec || it.standard_items?.spec || "",
                  },
                })),
                bids: [],
              };
            }

            const { data: dbBids } = await supabase
              .from("bids")
              .select(
                "id, moq_amount, price_lock_type, created_at, profiles(company_name), bid_items(package_price, package_weight, rfq_item_id, rfq_items(monthly_qty, item_name, base_unit, standard_items(item_name, base_unit)))"
              )
              .eq("rfq_id", targetId)
              .order("created_at", { ascending: false });

            for (const b of (dbBids || []) as any[]) {
              seenBidIds.add(b.id);
              let total = 0;
              const itemQuotes = (b.bid_items || []).map((bi: any) => {
                const unitPrice = Math.round(
                  (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1)
                );
                const qty = Number(bi.rfq_items?.monthly_qty) || 1;
                total += unitPrice * qty;
                return {
                  itemName:
                    bi.rfq_items?.item_name ||
                    bi.rfq_items?.standard_items?.item_name ||
                    "품목",
                  unitPrice,
                  monthlyQty: qty,
                  baseUnit:
                    bi.rfq_items?.base_unit ||
                    bi.rfq_items?.standard_items?.base_unit ||
                    "kg",
                };
              });

              mergedBids.push({
                id: b.id,
                supplierName: b.profiles?.company_name || "공급사",
                moqAmount: Number(b.moq_amount) || 0,
                priceLockType: b.price_lock_type || "FIXED",
                estimatedMonthlyTotal: Math.round(total),
                createdAt: b.created_at,
                itemQuotes,
              });
            }
          }
        } catch {
          // 오프라인 시 로컬 통합 스토어 사용
        }

        // 2. 로컬 통합 스토어 입찰 병합
        const localMatch = allLocal.find((r) => r.id === targetId);
        if (localMatch) {
          if (!resolvedRfq) resolvedRfq = localMatch;
          for (const lb of localMatch.bids || []) {
            if (seenBidIds.has(lb.id)) continue;
            seenBidIds.add(lb.id);
            let total = 0;
            const itemQuotes = (lb.bid_items || []).map((bi) => {
              const rItem = localMatch.rfq_items.find((ri) => ri.id === bi.rfq_item_id);
              const unitPrice = Math.round(
                (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1)
              );
              const qty = rItem?.monthly_qty || 1;
              total += unitPrice * qty;
              return {
                itemName: rItem?.standard_items?.item_name || "식자재",
                unitPrice,
                monthlyQty: qty,
                baseUnit: rItem?.standard_items?.base_unit || "kg",
              };
            });

            mergedBids.push({
              id: lb.id,
              supplierName: lb.profiles?.company_name || "공급사",
              moqAmount: Number(lb.moq_amount) || 0,
              priceLockType: lb.price_lock_type || "FIXED",
              estimatedMonthlyTotal: Math.round(total),
              createdAt: lb.created_at,
              itemQuotes,
            });
          }
        }

        setRfq(resolvedRfq);
        setBids(mergedBids);
        setLastUpdated(
          new Date().toLocaleTimeString("ko-KR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [requestedId, supabase]
  );

  useEffect(() => {
    void loadLiveStatus(false);
    const timer = setInterval(() => void loadLiveStatus(true), 5000);
    const onUpdated = () => void loadLiveStatus(true);
    window.addEventListener("selfbuyer:rfq_updated", onUpdated);
    return () => {
      clearInterval(timer);
      window.removeEventListener("selfbuyer:rfq_updated", onUpdated);
    };
  }, [loadLiveStatus]);

  const daysLeft = rfq?.deadline
    ? Math.ceil((new Date(rfq.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : 7;
  const isReceiving = daysLeft >= 0;

  return (
    <div className="min-h-[82vh] bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/rfq"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>내 구매요청서 목록으로</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadLiveStatus(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-xs font-bold text-slate-700 cursor-pointer transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${refreshing ? "animate-spin" : ""}`} />
            <span>실시간 새로고침 {lastUpdated && `(${lastUpdated})`}</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-14 text-center space-y-3 shadow-sm">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              실시간 입찰 현황을 불러오는 중입니다...
            </p>
          </div>
        ) : !rfq ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
            <p className="text-base font-black text-slate-900">
              진행 중인 구매요청서를 찾지 못했습니다.
            </p>
            <Link
              href="/rfq/new"
              className="inline-flex px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
            >
              새 구매요청서 작성하기
            </Link>
          </div>
        ) : (
          <>
            {/* 상단 견적 접수중 상태 헤더 */}
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-3xl p-6 sm:p-7 text-white shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                  </span>
                  {isReceiving
                    ? `견적 접수중 (${daysLeft > 0 ? `마감 D-${daysLeft}` : "오늘 마감"})`
                    : "견적 접수 마감"}
                </span>
                <span className="text-xs font-bold text-blue-200">
                  도착 입찰 <strong className="text-white text-sm">{bids.length}건</strong>
                </span>
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  {rfq.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-blue-400" />
                    {rfq.region}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    견적 유효기간: {rfq.quote_accept_period || `${Math.max(1, daysLeft)}일 이내 마감`}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                    최소 단가유지: {rfq.min_valid_period || `${rfq.contract_months}개월`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/10 text-[11px]">
                <div className="bg-white/5 rounded-xl px-3 py-2 flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="truncate">
                    배송: {rfq.delivery_days?.join("·") || "협의"} ({rfq.delivery_time_slot || "시간 협의"})
                  </span>
                </div>
                <div className="bg-white/5 rounded-xl px-3 py-2 flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">결제: {rfq.payment_terms}</span>
                </div>
                <div className="bg-white/5 rounded-xl px-3 py-2 flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">요청 품목: {rfq.rfq_items.length}개</span>
                </div>
              </div>
            </div>

            {/* 메인 영역: 입찰 대기 로딩 화면 OR 도착한 실시간 입찰 내역 */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-black text-slate-900">
                    실시간 공급사 입찰 현황
                  </h2>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  5초마다 자동 갱신 중
                </span>
              </div>

              {bids.length === 0 ? (
                <div className="p-10 sm:p-14 text-center space-y-5">
                  <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                    <span className="absolute inset-0 rounded-full bg-blue-100 animate-ping opacity-60" />
                    <div className="relative w-16 h-16 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg">
                      <Loader2 className="w-8 h-8 animate-spin" />
                    </div>
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-black">
                      🟢 견적 접수중 · 입찰 대기 화면
                    </span>
                    <h3 className="text-lg font-black text-slate-900">
                      등록된 공급사의 입찰 견적을 기다리고 있습니다
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed break-keep">
                      순라정육 등 가입된 공급사가 구매요청서를 확인하고 견적 단가를 입력하면,
                      이 화면에 입찰 내역이 실시간으로 표시되고 우측 상단 종(🔔) 알림이 울립니다.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-6 space-y-4">
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        총 {bids.length}개 공급사의 입찰 견적이 도착했습니다! 아래에서 품목별 제안 단가를 확인하세요.
                      </span>
                    </div>
                    <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  </div>

                  {bids.map((bid, idx) => (
                    <div
                      key={bid.id}
                      className={`rounded-2xl border-2 p-5 space-y-4 transition ${
                        idx === 0
                          ? "border-blue-500 bg-blue-50/20 shadow-sm"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black shadow-sm">
                            <Gavel className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-black text-slate-900">
                                {bid.supplierName}
                              </h3>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                {bid.priceLockType === "FIXED" ? "고정단가 보장" : "시세연동"}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              최소주문금액(MOQ): {bid.moqAmount.toLocaleString()}원
                            </p>
                          </div>
                        </div>
                        <div className="text-left sm:text-right">
                          <span className="text-[11px] text-slate-500 block font-semibold">
                            월 예상 총 납품액
                          </span>
                          <span className="text-xl font-black text-blue-700 font-mono">
                            {bid.estimatedMonthlyTotal > 0
                              ? `${bid.estimatedMonthlyTotal.toLocaleString()}원`
                              : `MOQ ${bid.moqAmount.toLocaleString()}원`}
                          </span>
                        </div>
                      </div>

                      {bid.itemQuotes.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {bid.itemQuotes.map((iq, i) => (
                            <div
                              key={`${bid.id}-iq-${i}`}
                              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                            >
                              <div>
                                <span className="font-bold text-slate-900">{iq.itemName}</span>
                                <span className="text-[11px] text-slate-400 ml-1.5">
                                  (월 {iq.monthlyQty.toLocaleString()}
                                  {iq.baseUnit})
                                </span>
                              </div>
                              <span className="font-mono font-black text-emerald-700">
                                {iq.unitPrice.toLocaleString()}원/{iq.baseUnit}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <Link
                          href="/rfq/d0000000-0000-0000-0000-000000000001/compare"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition"
                        >
                          <Scale className="w-3.5 h-3.5" />
                          <span>전체 견적비교표로 상세 비교 →</span>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function LiveRfqStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-400">
          실시간 입찰 대기 화면 로딩 중...
        </div>
      }
    >
      <LiveBidStatusContent />
    </Suspense>
  );
}
