"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import { useRole, DEMO_USERS, DemoUser } from "@/contexts/RoleContext";
import { formatPrice, formatNumber } from "@/lib/utils";
import { getUnifiedRfqById, submitUnifiedBid } from "@/lib/unified-rfq-store";
import {
  BID_MILEAGE_COST,
  chargeSupplierMileage,
  deductMileageForBid,
  fetchMileageBalance,
  getCachedMileageBalance,
} from "@/lib/mileage-store";
import {
  KakaoNotifyResult,
  notifyBuyerOnSellerBid,
} from "@/lib/kakao-notify-client";
import { KakaoNotifyStatusBanner } from "@/components/common/KakaoNotifyStatusBanner";
import {
  ArrowLeft,
  Check,
  Download,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Calendar,
  CreditCard,
  Clock,
  Lock,
  TrendingUp,
  Coins,
  FileSpreadsheet,
  PlusCircle,
} from "lucide-react";

const SUPPLIER_DEMO_USERS: DemoUser[] = DEMO_USERS.filter(
  (u) => u.role === "SUPPLIER"
);

interface BidRowState {
  rfq_item_id: string;
  standard_item_id: string;
  item_name: string;
  category: string;
  spec: string;
  base_unit: string;
  monthly_qty: number;
  current_unit_price: number | null;
  handled: boolean;
  package_weight: string;
  package_price: string;
}

export default function SupplierBidPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawId =
    searchParams.get("id") || (typeof params?.id === "string" ? params.id : "");
  const rfqId = rawId || "d0000000-0000-0000-0000-000000000001";
  const router = useRouter();
  const { currentUser } = useRole();
  const supabase = useMemo(() => createClient(), []);

  const activeSupplier = useMemo(() => {
    if (currentUser?.role === "SUPPLIER") return currentUser;
    return SUPPLIER_DEMO_USERS[0] || DEMO_USERS[0];
  }, [currentUser]);

  const [rfq, setRfq] = useState<any>(null);
  const [existingBidId, setExistingBidId] = useState<string | null>(null);
  const [moqAmount, setMoqAmount] = useState<number>(150000);
  const [priceLockType, setPriceLockType] = useState<"FIXED" | "INDEXED">("FIXED");
  const [rows, setRows] = useState<BidRowState[]>([]);

  const [mileageBalance, setMileageBalance] = useState<number>(() =>
    getCachedMileageBalance(activeSupplier.id)
  );
  const [chargingQuick, setChargingQuick] = useState(false);
  const [deductedNotice, setDeductedNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bidSubmittedSuccess, setBidSubmittedSuccess] = useState(false);
  const [kakaoSending, setKakaoSending] = useState(false);
  const [kakaoResult, setKakaoResult] = useState<KakaoNotifyResult | null>(null);
  const [lastBidKakaoPayload, setLastBidKakaoPayload] = useState<{
    supplierName: string;
    buyerStoreName?: string;
    location: string;
    priceText: string;
    rfqId: string;
  } | null>(null);

  // 보유 마일리지 실시간 동기화
  useEffect(() => {
    void fetchMileageBalance(activeSupplier.id).then((bal) => setMileageBalance(bal));
    const onUpdated = () => {
      void fetchMileageBalance(activeSupplier.id).then((bal) => setMileageBalance(bal));
    };
    window.addEventListener("selfbuyer:mileage_updated", onUpdated);
    return () => window.removeEventListener("selfbuyer:mileage_updated", onUpdated);
  }, [activeSupplier.id]);

  const handleQuickCharge = async (amount = 10000) => {
    if (chargingQuick) return;
    setChargingQuick(true);
    try {
      const res = await chargeSupplierMileage({
        userId: activeSupplier.id,
        amount,
      });
      setMileageBalance(res.balanceAfter);
      setErrorMsg(null);
    } finally {
      setChargingQuick(false);
    }
  };

  const sendBuyerBidKakaoAlert = async (payload: {
    supplierName: string;
    buyerStoreName?: string;
    location: string;
    priceText: string;
    rfqId: string;
  }) => {
    setLastBidKakaoPayload(payload);
    setKakaoSending(true);
    setKakaoResult(null);
    const result = await notifyBuyerOnSellerBid(payload);
    setKakaoResult(result);
    setKakaoSending(false);
  };

  // RFQ 및 기존 투찰 내역 로드
  useEffect(() => {
    async function loadBidContext() {
      if (!rfqId) return;
      try {
        setLoading(true);
        setErrorMsg(null);

        let rfqData: any = null;
        let existingBid: any = null;

        try {
          const [rfqRes, bidRes] = await Promise.all([
            supabase
              .from("rfqs")
              .select("*, profiles(company_name, address), rfq_items(*, standard_items(*))")
              .eq("id", rfqId)
              .single(),
            supabase
              .from("bids")
              .select("*, bid_items(*)")
              .eq("rfq_id", rfqId)
              .eq("supplier_id", activeSupplier.id)
              .maybeSingle(),
          ]);

          if (rfqRes.data) rfqData = rfqRes.data;
          if (bidRes.data) existingBid = bidRes.data;
        } catch {
          // fallback
        }

        if (!rfqData) {
          rfqData = getUnifiedRfqById(rfqId);
          if (rfqData) {
            existingBid = (rfqData.bids || []).find(
              (b: any) => b.supplier_id === activeSupplier.id
            );
          }
        }

        if (!rfqData) {
          throw new Error("견적 요청서를 찾을 수 없습니다.");
        }
        setRfq(rfqData);

        const existingBidItemsByRfqItem: Record<string, any> = {};
        if (existingBid) {
          setExistingBidId(existingBid.id);
          setMoqAmount(Number(existingBid.moq_amount) || 150000);
          setPriceLockType(
            existingBid.price_lock_type === "INDEXED" ? "INDEXED" : "FIXED"
          );
          (existingBid.bid_items || []).forEach((bi: any) => {
            existingBidItemsByRfqItem[bi.rfq_item_id] = bi;
          });
        } else {
          setExistingBidId(null);
          setMoqAmount(150000);
          setPriceLockType("FIXED");
        }

        const initialRows: BidRowState[] = (rfqData.rfq_items || []).map(
          (item: any) => {
            const std = item.standard_items;
            const prevBidItem = existingBidItemsByRfqItem[item.id];
            return {
              rfq_item_id: item.id,
              standard_item_id: item.standard_item_id,
              item_name: std?.item_name || "품목",
              category: std?.category || "육류",
              spec:
                std?.spec ||
                [item.brand, item.grade, item.storage_type]
                  .filter((v) => v && v !== "상관없음")
                  .join(" / ") ||
                "상관없음",
              base_unit: std?.base_unit || "kg",
              monthly_qty: Number(item.monthly_qty) || 0,
              current_unit_price:
                item.current_unit_price !== null ? Number(item.current_unit_price) : null,
              handled: existingBid ? Boolean(prevBidItem) : true,
              package_weight: prevBidItem ? String(prevBidItem.package_weight) : "1",
              package_price: prevBidItem ? String(prevBidItem.package_price) : "",
            };
          }
        );

        setRows(initialRows);
      } catch (err: any) {
        setErrorMsg(err?.message || "견적 요청서 정보를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    }

    void loadBidContext();
  }, [rfqId, activeSupplier.id, supabase]);

  const updateRow = (
    rfqItemId: string,
    patch: Partial<Pick<BidRowState, "handled" | "package_weight" | "package_price">>
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rfq_item_id !== rfqItemId) return row;
        const updated = { ...row, ...patch };
        if (
          (patch.package_weight !== undefined && patch.package_weight !== "") ||
          (patch.package_price !== undefined && patch.package_price !== "")
        ) {
          updated.handled = true;
        }
        return updated;
      })
    );
  };

  // 엑셀 합계 집계
  const summary = useMemo(() => {
    let handledCount = 0;
    let validCount = 0;
    let totalMonthlyQty = 0;
    let estimatedMonthlyTotal = 0;

    rows.forEach((row) => {
      if (!row.handled) return;
      handledCount += 1;
      totalMonthlyQty += row.monthly_qty;
      const w = Number(row.package_weight);
      const p = Number(row.package_price);
      if (Number.isFinite(w) && w > 0 && Number.isFinite(p) && p > 0) {
        validCount += 1;
        estimatedMonthlyTotal += (p / w) * row.monthly_qty;
      }
    });

    const deliveryFreqPerWeek = Array.isArray(rfq?.delivery_days)
      ? Math.max(1, rfq.delivery_days.length)
      : 2;
    const perDeliveryEstimate = estimatedMonthlyTotal / (deliveryFreqPerWeek * 4);
    const coveragePct =
      rows.length > 0 ? Math.round((handledCount / rows.length) * 100) : 0;

    return {
      handledCount,
      validCount,
      totalMonthlyQty,
      estimatedMonthlyTotal,
      perDeliveryEstimate,
      moqSatisfied: perDeliveryEstimate >= moqAmount,
      coveragePct,
    };
  }, [rows, rfq, moqAmount]);

  const requiredMileage = existingBidId ? 0 : BID_MILEAGE_COST;
  const hasEnoughMileage = mileageBalance >= requiredMileage;

  // 작성 중인 엑셀 견적 시트 다운로드
  const handleExportSheet = () => {
    const data = rows.map((r, idx) => {
      const w = Number(r.package_weight);
      const p = Number(r.package_price);
      const unitPrice = r.handled && w > 0 && p > 0 ? Math.round(p / w) : 0;
      return {
        번호: idx + 1,
        취급여부: r.handled ? "O" : "X",
        품목명: r.item_name,
        규격: r.spec,
        월소요량: `${r.monthly_qty}${r.base_unit}`,
        포장단위: r.package_weight || "-",
        포장공급가: p || 0,
        환산단가: unitPrice,
        월예상공급액: Math.round(unitPrice * r.monthly_qty),
      };
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "입찰견적서");
    const storeName = rfq?.profiles?.company_name || "구매자";
    XLSX.writeFile(wb, `입찰견적서_${storeName}_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  // 입찰 버튼 클릭 시 사전 검증 후 재확인 팝업 표시
  const handleRequestSubmitConfirm = () => {
    setErrorMsg(null);
    const handledRows = rows.filter((r) => r.handled);
    if (handledRows.length === 0) {
      setErrorMsg("최소 1개 이상의 품목을 체크하고 포장단위와 공급가를 입력해 주세요.");
      return;
    }

    for (const row of handledRows) {
      const w = Number(row.package_weight);
      const p = Number(row.package_price);
      if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(p) || p <= 0) {
        setErrorMsg(
          `"${row.item_name}" 품목의 포장단위(0보다 큰 숫자)와 포장공급가(원)를 입력해 주세요.`
        );
        return;
      }
    }

    if (!hasEnoughMileage) {
      setErrorMsg(
        `보유 셀프캐시가 부족합니다. (필요: ${requiredMileage.toLocaleString()}원 / 보유: ${mileageBalance.toLocaleString()}원)`
      );
      return;
    }

    setShowConfirmModal(true);
  };

  // 입찰 제출 (신규 입찰 시 셀프캐시 1,000원 차감 -> Supabase + 통합 스토어 + 알림톡)
  const handleSubmitBid = async () => {
    setShowConfirmModal(false);
    const handledRows = rows.filter((r) => r.handled);
    if (handledRows.length === 0) {
      setErrorMsg("최소 1개 이상의 품목을 체크하고 포장단위와 공급가를 입력해 주세요.");
      return;
    }

    for (const row of handledRows) {
      const w = Number(row.package_weight);
      const p = Number(row.package_price);
      if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(p) || p <= 0) {
        setErrorMsg(
          `"${row.item_name}" 품목의 포장단위(0보다 큰 숫자)와 포장공급가(원)를 입력해 주세요.`
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);

      const buyerStoreName = rfq?.profiles?.company_name || rfq?.title || "구매자 매장";

      // 1. 마일리지 1,000원 차감 (기존 입찰 수정 시 0원)
      const mileageRes = await deductMileageForBid({
        userId: activeSupplier.id,
        rfqId,
        storeName: buyerStoreName,
        isEdit: Boolean(existingBidId),
      });

      if (!mileageRes.success) {
        setErrorMsg(mileageRes.error || "보유 셀프캐시가 부족합니다.");
        return;
      }
      setMileageBalance(mileageRes.balanceAfter);
      setDeductedNotice(
        mileageRes.deducted > 0
          ? `입찰 수수료 셀프캐시 ${mileageRes.deducted.toLocaleString()}원 차감 완료 (남은 셀프캐시: ${mileageRes.balanceAfter.toLocaleString()}원)`
          : `기존 입찰 수정 완료 (추가 셀프캐시 차감 없음 · 잔액 ${mileageRes.balanceAfter.toLocaleString()}원)`
      );

      // 2. 통합 스토어 저장 + 실시간 이벤트 발행
      submitUnifiedBid(
        rfqId,
        {
          id: activeSupplier.id,
          name: currentUser?.name || activeSupplier.name,
          businessNumber: (currentUser as any)?.businessNumber || "201-86-54321",
          phone: (currentUser as any)?.phone || "010-2222-3333",
          description: currentUser?.description || "식자재 유통 전문",
        },
        {
          moq_amount: Math.max(0, Number(moqAmount) || 0),
          price_lock_type: priceLockType,
          items: handledRows.map((row) => ({
            rfq_item_id: row.rfq_item_id,
            package_weight: Number(row.package_weight),
            package_price: Number(row.package_price),
          })),
        }
      );

      // 3. Supabase bids + bid_items 저장
      try {
        const { data: savedBid, error: bidError } = await supabase
          .from("bids")
          .upsert(
            {
              rfq_id: rfqId,
              supplier_id: activeSupplier.id,
              moq_amount: Math.max(0, Number(moqAmount) || 0),
              price_lock_type: priceLockType,
              status: "SUBMITTED",
            },
            { onConflict: "rfq_id,supplier_id" }
          )
          .select()
          .single();

        if (!bidError && savedBid) {
          setExistingBidId(savedBid.id);
          await supabase.from("bid_items").delete().eq("bid_id", savedBid.id);
          await supabase.from("bid_items").insert(
            handledRows.map((row) => ({
              bid_id: savedBid.id,
              rfq_item_id: row.rfq_item_id,
              package_weight: Number(row.package_weight),
              package_price: Number(row.package_price),
            }))
          );
        }
      } catch {
        // 통합 스토어 폴백 유지
      }

      // 4. 구매자 알림톡 발송
      const supplierDisplayName = currentUser?.name || activeSupplier.name;
      const locationText = rfq?.region || rfq?.profiles?.address || "위치 미지정";
      const monthlyEstPrice = Math.round(summary.estimatedMonthlyTotal);
      const priceSummary = `월 예상 ${formatPrice(monthlyEstPrice)} (${handledRows.length}종 · MOQ ${formatPrice(moqAmount)})`;

      setBidSubmittedSuccess(true);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      await sendBuyerBidKakaoAlert({
        supplierName: supplierDisplayName,
        buyerStoreName,
        location: locationText,
        priceText: priceSummary,
        rfqId,
      });
    } catch (err: any) {
      setErrorMsg(`입찰서 제출 실패: ${err?.message || "오류가 발생했습니다."}`);
    } finally {
      setSubmitting(false);
    }
  };

  const ddayNum = rfq
    ? Math.ceil(
        (new Date(rfq.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      )
    : null;

  return (
    <div className="min-h-screen bg-[#14171c] text-zinc-100 py-5 px-3 sm:px-6">
      <div className="max-w-[1380px] mx-auto space-y-4">
        {/* 상단 네비 + 보유 마일리지 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/supplier"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-emerald-400 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>판매자 홈으로</span>
            </Link>
            <span className="text-zinc-700">|</span>
            <Link
              href="/supplier/rfqs"
              className="text-xs font-bold text-zinc-400 hover:text-white transition"
            >
              전체 공고 시트 보기
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs">
              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-zinc-300 font-semibold">보유 셀프캐시</span>
              <strong className="font-mono tabular-nums text-amber-300 font-black">
                {mileageBalance.toLocaleString()}원
              </strong>
              <span className="text-[10px] text-zinc-400 hidden sm:inline">
                (입찰 {Math.floor(mileageBalance / BID_MILEAGE_COST)}건 가능)
              </span>
            </div>
            <button
              type="button"
              disabled={chargingQuick}
              onClick={() => void handleQuickCharge(10000)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black transition cursor-pointer disabled:opacity-50"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>+1만원 충전</span>
            </button>
          </div>
        </div>

        {/* 제출 완료 배너 */}
        {bidSubmittedSuccess && (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-black text-emerald-300 text-sm">
                    견적 입찰서가 구매자에게 발송되었습니다!
                  </p>
                  {deductedNotice && (
                    <p className="text-amber-300 font-bold">{deductedNotice}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => router.push("/supplier")}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
                >
                  판매자 홈으로
                </button>
                <Link
                  href="/mypage"
                  className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-bold"
                >
                  셀프캐시 내역 확인
                </Link>
              </div>
            </div>

            <KakaoNotifyStatusBanner
              loading={kakaoSending}
              result={kakaoResult}
              onRetry={
                lastBidKakaoPayload
                  ? () => void sendBuyerBidKakaoAlert(lastBidKakaoPayload)
                  : undefined
              }
            />
          </div>
        )}

        {/* 에러 배너 */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="font-bold">{errorMsg}</span>
            </div>
            {!hasEnoughMileage && (
              <button
                type="button"
                onClick={() => void handleQuickCharge(10000)}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black cursor-pointer"
              >
                지금 +10,000원 충전하기
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="bg-[#1c2026] rounded-2xl border border-zinc-800 p-14 text-center text-sm text-zinc-400">
            엑셀 입찰 시트를 불러오는 중...
          </div>
        ) : !rfq ? (
          <div className="bg-[#1c2026] rounded-2xl border border-zinc-800 p-12 text-center space-y-3">
            <p className="text-sm font-bold text-zinc-300">
              해당 견적 요청서를 찾을 수 없습니다.
            </p>
            <Link
              href="/supplier"
              className="inline-flex px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              판매자 홈으로 돌아가기
            </Link>
          </div>
        ) : (
          <>
            {/* 1. 엑셀 시트 상단 발주처 메타 바 (고밀도 1박스) */}
            <div className="bg-[#1c2026] border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-800 pb-3.5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-black">
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {activeSupplier.name} · 엑셀 입찰 시트
                    </span>
                    {existingBidId && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold">
                        기존 입찰 수정 (추가 차감 0원)
                      </span>
                    )}
                    {ddayNum !== null && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px] font-black font-mono">
                        {ddayNum < 0 ? "마감" : `견적 접수중 D-${ddayNum}`}
                      </span>
                    )}
                  </div>
                  <h1 className="text-lg sm:text-xl font-black text-white">
                    {rfq.profiles?.company_name || "구매자 매장"} — {rfq.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-300">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#14171c] border border-zinc-800">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                    {rfq.region}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#14171c] border border-zinc-800">
                    <Calendar className="w-3.5 h-3.5 text-sky-400" />
                    유지: {rfq.min_valid_period || `${rfq.contract_months}개월`}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#14171c] border border-zinc-800">
                    <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                    결제: {rfq.payment_terms}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#14171c] border border-zinc-800">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    마감: {new Date(rfq.deadline).toLocaleDateString("ko-KR")}
                  </span>
                </div>
              </div>

              {/* 1줄 인라인 기본 입찰 조건 (MOQ + 단가유형 + 엑셀 다운로드) */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  {/* MOQ */}
                  <div className="flex items-center gap-2 bg-[#14171c] border border-zinc-800 rounded-xl px-3 py-1.5">
                    <span className="text-[11px] font-bold text-zinc-400">1회 MOQ</span>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      value={moqAmount}
                      onChange={(e) => setMoqAmount(Math.max(0, Number(e.target.value)))}
                      className="w-24 bg-transparent text-right font-mono tabular-nums font-black text-white focus:outline-none"
                    />
                    <span className="text-[11px] text-zinc-500">원</span>
                    <div className="hidden sm:flex items-center gap-1 pl-2 border-l border-zinc-800">
                      {[100000, 150000, 200000, 300000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setMoqAmount(preset)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                            moqAmount === preset
                              ? "bg-emerald-500 text-zinc-950"
                              : "bg-zinc-800 text-zinc-400 hover:text-white"
                          }`}
                        >
                          {preset / 10000}만
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 단가 보장 유형 */}
                  <div className="inline-flex rounded-xl bg-[#14171c] border border-zinc-800 p-1">
                    <button
                      type="button"
                      onClick={() => setPriceLockType("FIXED")}
                      className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition cursor-pointer ${
                        priceLockType === "FIXED"
                          ? "bg-emerald-500 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      <span>고정단가형</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPriceLockType("INDEXED")}
                      className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition cursor-pointer ${
                        priceLockType === "INDEXED"
                          ? "bg-amber-400 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <TrendingUp className="w-3 h-3" />
                      <span>시세연동형 (+10% 상한)</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportSheet}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-emerald-300 text-xs font-bold transition cursor-pointer self-start xl:self-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>견적 시트 엑셀(.xlsx) 저장</span>
                </button>
              </div>
            </div>

            {/* 2. 고밀도 엑셀 단가 입력 워크시트 */}
            <div className="bg-[#1c2026] border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#252a33] text-zinc-300 border-b border-zinc-700 text-[11px] font-extrabold whitespace-nowrap">
                      <th className="py-2.5 px-2.5 text-center border-r border-zinc-700/70 w-10">
                        #
                      </th>
                      <th className="py-2.5 px-2.5 text-center border-r border-zinc-700/70 w-12">
                        취급
                      </th>
                      <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                        요청 품목 / 규격
                      </th>
                      <th className="py-2.5 px-3 text-right border-r border-zinc-700/70">
                        월 소요량
                      </th>
                      <th className="py-2.5 px-3 text-right border-r border-zinc-700/70 bg-blue-950/25 text-blue-300 w-32">
                        포장단위 (입력)
                      </th>
                      <th className="py-2.5 px-3 text-right border-r border-zinc-700/70 bg-blue-950/25 text-blue-300 w-40">
                        포장공급가 (원 · 입력)
                      </th>
                      <th className="py-2.5 px-3 text-right border-r border-zinc-700/70 bg-emerald-950/30 text-emerald-300">
                        환산 단가 (=가격/단위)
                      </th>
                      <th className="py-2.5 px-3 text-right bg-emerald-950/20 text-emerald-200">
                        월 예상 공급액 (=단가×수량)
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-zinc-800">
                    {rows.map((row, idx) => {
                      const weightNum = Number(row.package_weight);
                      const priceNum = Number(row.package_price);
                      const normalizedUnit =
                        row.handled &&
                        Number.isFinite(weightNum) &&
                        weightNum > 0 &&
                        Number.isFinite(priceNum) &&
                        priceNum > 0
                          ? Math.round((priceNum / weightNum) * 100) / 100
                          : null;
                      const monthlySubtotal =
                        normalizedUnit !== null ? normalizedUnit * row.monthly_qty : null;

                      return (
                        <tr
                          key={row.rfq_item_id}
                          className={`transition-colors ${
                            !row.handled
                              ? "bg-[#14171c] opacity-45"
                              : idx % 2 === 0
                              ? "bg-[#1c2026] hover:bg-zinc-800/40"
                              : "bg-[#181b21] hover:bg-zinc-800/40"
                          }`}
                        >
                          {/* 행 번호 */}
                          <td className="py-2 px-2.5 text-center font-mono text-zinc-500 border-r border-zinc-800">
                            {idx + 1}
                          </td>

                          {/* 취급 체크 */}
                          <td className="py-2 px-2.5 text-center border-r border-zinc-800">
                            <input
                              type="checkbox"
                              checked={row.handled}
                              onChange={(e) =>
                                updateRow(row.rfq_item_id, { handled: e.target.checked })
                              }
                              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                            />
                          </td>

                          {/* 품목 / 규격 */}
                          <td className="py-2 px-3 border-r border-zinc-800">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-white">{row.item_name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 font-semibold">
                                {row.category}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">{row.spec}</div>
                          </td>

                          {/* 월 소요량 */}
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-sky-300 border-r border-zinc-800 whitespace-nowrap">
                            {formatNumber(row.monthly_qty)}{" "}
                            <span className="text-zinc-400 font-sans text-[10px]">
                              {row.base_unit}
                            </span>
                          </td>

                          {/* 포장단위 셀 */}
                          <td className="p-1.5 border-r border-zinc-800 bg-blue-950/10">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="0.1"
                                step="0.1"
                                disabled={!row.handled}
                                placeholder="1"
                                value={row.package_weight}
                                onChange={(e) =>
                                  updateRow(row.rfq_item_id, {
                                    package_weight: e.target.value,
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded bg-[#14171c] border border-zinc-700 focus:border-emerald-400 text-right font-mono tabular-nums font-bold text-white focus:outline-none disabled:opacity-40"
                              />
                              <span className="text-[10px] text-zinc-400 shrink-0 pr-1">
                                {row.base_unit}
                              </span>
                            </div>
                          </td>

                          {/* 포장공급가 셀 */}
                          <td className="p-1.5 border-r border-zinc-800 bg-blue-950/10">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                step="100"
                                disabled={!row.handled}
                                placeholder="단가 입력"
                                value={row.package_price}
                                onChange={(e) =>
                                  updateRow(row.rfq_item_id, {
                                    package_price: e.target.value,
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded bg-[#14171c] border border-zinc-700 focus:border-emerald-400 text-right font-mono tabular-nums font-black text-emerald-300 placeholder:text-zinc-600 focus:outline-none disabled:opacity-40"
                              />
                              <span className="text-[10px] text-zinc-400 shrink-0 pr-1">원</span>
                            </div>
                          </td>

                          {/* 기준단위 환산 단가 (수식 셀) */}
                          <td className="py-2 px-3 text-right font-mono tabular-nums border-r border-zinc-800 bg-emerald-950/15 whitespace-nowrap">
                            {normalizedUnit !== null ? (
                              <span className="font-black text-emerald-400">
                                {formatPrice(normalizedUnit)}
                                <span className="text-[10px] text-zinc-400 font-sans">
                                  /{row.base_unit}
                                </span>
                              </span>
                            ) : (
                              <span className="text-zinc-600 font-sans">
                                {row.handled ? "입력 대기" : "미취급"}
                              </span>
                            )}
                          </td>

                          {/* 월 예상 공급액 (수식 셀) */}
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-black text-white bg-emerald-950/10 whitespace-nowrap">
                            {monthlySubtotal !== null
                              ? formatPrice(Math.round(monthlySubtotal))
                              : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {/* 하단 엑셀 SUM 합계 행 */}
                  <tfoot>
                    <tr className="bg-[#252a33] border-t-2 border-zinc-700 font-black text-xs">
                      <td colSpan={3} className="py-3 px-3 text-zinc-200 border-r border-zinc-700">
                        합계 (SUM) · 취급 {summary.handledCount}/{rows.length}종 ({summary.coveragePct}%)
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-sky-300 border-r border-zinc-700">
                        {formatNumber(summary.totalMonthlyQty)} {rows[0]?.base_unit || "kg"}
                      </td>
                      <td
                        colSpan={2}
                        className="py-3 px-3 text-right text-[11px] text-zinc-400 border-r border-zinc-700"
                      >
                        회당 예상 {formatPrice(Math.round(summary.perDeliveryEstimate))}{" "}
                        <span
                          className={
                            summary.moqSatisfied ? "text-emerald-400" : "text-amber-400"
                          }
                        >
                          ({summary.moqSatisfied ? "MOQ 충족" : "MOQ 미만"})
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right text-zinc-400 border-r border-zinc-700">
                        월 예상 수주 총액
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-base text-emerald-400">
                        {formatPrice(Math.round(summary.estimatedMonthlyTotal))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* 하단 마일리지 차감 안내 & 입찰 제출 바 */}
              <div className="px-5 py-4 bg-[#14171c] border-t border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30">
                    <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                    {existingBidId ? (
                      <span className="text-zinc-200 font-bold">
                        기존 입찰 수정은 <strong className="text-emerald-400">0원 (무료)</strong>
                      </span>
                    ) : (
                      <span className="text-zinc-200 font-bold">
                        입찰 1건당 셀프캐시{" "}
                        <strong className="text-amber-300">
                          {BID_MILEAGE_COST.toLocaleString()}원
                        </strong>{" "}
                        차감 · 제출 후 예상 잔액:{" "}
                        <strong
                          className={`font-mono ${
                            hasEnoughMileage ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {(mileageBalance - BID_MILEAGE_COST).toLocaleString()}원
                        </strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 self-end lg:self-auto">
                  <Link
                    href="/supplier"
                    className="px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs"
                  >
                    취소
                  </Link>
                  <button
                    type="button"
                    onClick={handleRequestSubmitConfirm}
                    disabled={submitting || summary.handledCount === 0 || !hasEnoughMileage}
                    className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-zinc-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {submitting
                        ? "입찰 제출 중..."
                        : existingBidId
                        ? "견적 수정 재발송 (0원)"
                        : !hasEnoughMileage
                        ? "셀프캐시 부족 (1,000원 필요)"
                        : `입찰서 발송 (-셀프캐시 ${BID_MILEAGE_COST.toLocaleString()}원)`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* 셀프캐시 1,000원 차감 입찰 최종 재확인 팝업 모달 */}
        {showConfirmModal && rfq && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-[#1c2026] border border-zinc-700 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
                  <Coins className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">
                    정말 입찰하시겠습니까?
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                    {existingBidId
                      ? "기존 제출한 입찰 금액을 수정하여 구매자에게 다시 발송합니다."
                      : `입찰서 발송 시 보유하신 셀프캐시 ${BID_MILEAGE_COST.toLocaleString()}원이 즉시 차감됩니다.`}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#14171c] border border-zinc-800 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">발주 매장</span>
                  <span className="font-extrabold text-white">
                    {rfq.profiles?.company_name || "구매자 매장"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">취급 품목</span>
                  <span className="font-bold text-zinc-200">
                    {summary.handledCount} / {rows.length}종
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">월 예상 수주 총액</span>
                  <span className="font-mono font-black text-emerald-400">
                    {formatPrice(Math.round(summary.estimatedMonthlyTotal))}
                  </span>
                </div>
                <div className="pt-2.5 mt-2 border-t border-zinc-800 flex items-center justify-between">
                  <span className="text-amber-300 font-bold">차감 셀프캐시</span>
                  <span className="font-mono font-black text-amber-300 text-sm">
                    {existingBidId ? "0원 (수정 무료)" : `-${BID_MILEAGE_COST.toLocaleString()}원`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">잔액 변동</span>
                  <span className="font-mono font-bold text-zinc-200">
                    {mileageBalance.toLocaleString()}원 →{" "}
                    <strong className="text-emerald-400">
                      {(mileageBalance - requiredMileage).toLocaleString()}원
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  className="flex-1 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitBid()}
                  className="flex-[1.5] py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black shadow-lg shadow-emerald-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  {existingBidId
                    ? "네, 수정 견적 발송하기"
                    : `네, ${BID_MILEAGE_COST.toLocaleString()}원 차감하고 입찰하기`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
