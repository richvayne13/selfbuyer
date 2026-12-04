"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRole } from "@/contexts/RoleContext";
import { createClient } from "@/lib/supabase/client";
import { createUnifiedRfq, getUnifiedRfqById, UnifiedRfq } from "@/lib/unified-rfq-store";
import { SelectedPurchaseItem } from "@/components/buyer/BuyerItemSelection";
import {
  KakaoNotifyResult,
  notifySellerOnBuyerPr,
} from "@/lib/kakao-notify-client";
import { KakaoNotifyStatusBanner } from "@/components/common/KakaoNotifyStatusBanner";
import {
  FileText,
  ArrowLeft,
  Plus,
  Trash2,
  Calendar,
  ShieldCheck,
  Clock,
  Truck,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Send,
  Info,
  CreditCard,
  Scissors,
  Globe,
  FileSpreadsheet,
  Briefcase,
  Loader2,
  Gavel,
  Check,
} from "lucide-react";

export interface PrRow {
  id: string;
  category: string;
  itemName: string;
  brand: string;
  customBrand?: string;
  grade: string;
  customGrade?: string;
  storageType: string;
  monthlyQty: string;
  unit: "kg" | "박스" | "팩";
}

const BRAND_OPTIONS = [
  "상관없음",
  "엑셀(EXCEL)",
  "IBP",
  "스위프트(Swift)",
  "TEYS",
  "AMH",
  "도드람(한돈)",
  "선진포크",
  "직접 입력",
];

const GRADE_OPTIONS = [
  "상관없음",
  "프라임(Prime)",
  "초이스(Choice)",
  "셀렉트(Select)",
  "S등급",
  "GF(곡물비육)",
  "1++ / 1+등급",
  "1등급",
  "직접 입력",
];

const STORAGE_OPTIONS = ["상관없음", "냉장 (Chilled)", "냉동 (Frozen)"];

const QUOTE_ACCEPT_MIN_DAYS = 1;
const QUOTE_ACCEPT_MAX_DAYS = 30;
const QUOTE_ACCEPT_MARKS = [1, 3, 7, 14, 21, 30];

const MIN_VALID_STEPS = [
  { label: "1주", fullLabel: "최소 1주 이상 단가 유지", months: 1 },
  { label: "2주", fullLabel: "최소 2주 이상 단가 유지", months: 1 },
  { label: "3주", fullLabel: "최소 3주 이상 단가 유지", months: 1 },
  { label: "1개월", fullLabel: "최소 1개월 이상 단가 유지", months: 1 },
  { label: "2개월", fullLabel: "최소 2개월 이상 단가 유지", months: 2 },
  { label: "3개월(추천)", fullLabel: "최소 3개월 이상 단가 유지 (추천)", months: 3 },
  { label: "4개월", fullLabel: "최소 4개월 이상 단가 유지", months: 4 },
  { label: "5개월", fullLabel: "최소 5개월 이상 단가 유지", months: 5 },
  { label: "6개월", fullLabel: "최소 6개월 이상 단가 유지", months: 6 },
  { label: "9개월", fullLabel: "최소 9개월 이상 단가 유지", months: 9 },
  { label: "1년", fullLabel: "최소 1년(12개월) 이상 단가 유지", months: 12 },
];
const MIN_VALID_MARK_INDICES = [0, 1, 2, 3, 5, 8, 10];

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
const DELIVERY_TIME_OPTIONS = [
  "상관없음",
  "새벽 배송 (00:00 ~ 06:00)",
  "이른 아침 (06:00 ~ 09:00)",
  "오전 (09:00 ~ 12:00)",
  "점심 시간대 (12:00 ~ 14:00)",
  "오후 브레이크타임 (14:00 ~ 17:00)",
  "저녁 시간대 (17:00 ~ 20:00)",
  "야간 · 마감 후 (20:00 ~ 24:00)",
  "배송 시간 협의 가능",
];
const PAYMENT_TERM_OPTIONS = [
  "상관없음",
  "셀프바이어 안심결제 (초기 3회)",
  "월말 정산 (후불)",
  "익월 10일 정산",
  "인수 즉시 결제 (카드/계좌이체)",
];
const ORIGIN_PREF_OPTIONS = [
  "상관없음",
  "국내산(한우/한돈) 우선",
  "미국산 선호",
  "호주산 선호",
];
const PROCESSING_TYPE_OPTIONS = [
  "상관없음",
  "원육(박스) 그대로 납품",
  "매장 규격 세절·손질 희망",
  "진공 소분 포장 (1~2kg)",
];
const SAMPLE_REQUEST_OPTIONS = [
  "상관없음",
  "샘플 선요청 (테스트 희망)",
  "샘플 불필요",
] as const;

interface BuyerPurchaseRequestProps {
  selectedItems: SelectedPurchaseItem[];
  draftRows?: PrRow[];
  onDraftRowsChange?: (rows: PrRow[]) => void;
  onRfqSubmitted?: (rfq: UnifiedRfq) => void;
  onBackToItems: () => void;
  onGoToDashboard?: () => void;
  onProceedToSellerPreview?: (rfq: UnifiedRfq) => void;
}

export function BuyerPurchaseRequest({
  selectedItems,
  draftRows,
  onDraftRowsChange,
  onRfqSubmitted,
  onBackToItems,
  onGoToDashboard,
  onProceedToSellerPreview,
}: BuyerPurchaseRequestProps) {
  const { currentUser } = useRole();

  const todayFormatted = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}.${m}.${day}`;
  }, []);

  // 문서 헤더 상호명 (로그인한 구매자 상호명 자동 반영, 미로그인 시 회의 예시 '제이앤디')
  const [companyName, setCompanyName] = useState(
    currentUser?.role === "RESTAURANT" ? currentUser.name : "제이앤디"
  );

  // 선택된 품목 + 기존 작성 중이던 draftRows 병합 (1~5단계 전 구간 kg 단가/수량 100% 일관성 유지)
  const initialRows: PrRow[] = useMemo(() => {
    if (draftRows && draftRows.length > 0 && selectedItems.length === 0) {
      return draftRows;
    }

    const source =
      selectedItems.length > 0
        ? selectedItems
        : [
            {
              category: "육류",
              itemName: "살치",
              defaultBrand: "상관없음",
              defaultGrade: "상관없음",
            },
            {
              category: "육류",
              itemName: "차돌박이",
              defaultBrand: "상관없음",
              defaultGrade: "상관없음",
            },
            {
              category: "육류",
              itemName: "채끝",
              defaultBrand: "상관없음",
              defaultGrade: "상관없음",
            },
          ];

    return source.map((item, idx) => {
      const existing = draftRows?.find(
        (d) => d.itemName.trim() === item.itemName.trim()
      );
      if (existing) return existing;
      return {
        id: `pr-row-${idx}-${item.itemName}`,
        category: item.category || "육류",
        itemName: item.itemName,
        brand: "상관없음",
        grade: "상관없음",
        storageType: "상관없음",
        monthlyQty: "100",
        unit: "kg",
      };
    });
  }, [selectedItems, draftRows]);

  const [rows, setRowsState] = useState<PrRow[]>(initialRows);

  // rows 변경 시 상위 1~5단계 단일 상태(prDraftRows)에 즉시 동기화하여 단계 이동 시 kg 불일치 원천 차단
  const setRows = (updater: PrRow[] | ((prev: PrRow[]) => PrRow[])) => {
    setRowsState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      onDraftRowsChange?.(next);
      return next;
    });
  };

  // 최초 마운트 시 상위 draftRows가 비어있으면 초기 rows 동기화
  useEffect(() => {
    if (!draftRows || draftRows.length === 0) {
      onDraftRowsChange?.(rows);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 핵심 필수 옵션 2종 (슬라이더 기반 설정)
  const supabase = useMemo(() => createClient(), []);
  const [quoteAcceptDays, setQuoteAcceptDays] = useState<number>(7);
  const [minValidIndex, setMinValidIndex] = useState<number>(5); // 기본 3개월(추천)

  const currentMinValid = MIN_VALID_STEPS[minValidIndex] || MIN_VALID_STEPS[5];

  const quoteAcceptPeriod = useMemo(
    () => `${quoteAcceptDays}일 이내 마감${quoteAcceptDays === 7 ? " (추천)" : ""}`,
    [quoteAcceptDays]
  );

  const minValidPeriod = currentMinValid.fullLabel;

  const quoteAcceptPercent = useMemo(
    () =>
      ((quoteAcceptDays - QUOTE_ACCEPT_MIN_DAYS) /
        (QUOTE_ACCEPT_MAX_DAYS - QUOTE_ACCEPT_MIN_DAYS)) *
      100,
    [quoteAcceptDays]
  );

  const minValidPercent = useMemo(
    () => (minValidIndex / (MIN_VALID_STEPS.length - 1)) * 100,
    [minValidIndex]
  );

  // 추가 거래 조건 4종 (전부 토글 버튼 UI, 최초 진입 시 모두 '상관없음' 기본값)
  const [selectedDeliveryDays, setSelectedDeliveryDays] = useState<string[]>([]);
  const [deliveryTimeSlot, setDeliveryTimeSlot] = useState(DELIVERY_TIME_OPTIONS[0]);
  const [paymentTerms, setPaymentTerms] = useState(PAYMENT_TERM_OPTIONS[0]);
  const [originPreference, setOriginPreference] = useState(ORIGIN_PREF_OPTIONS[0]);
  const [processingType, setProcessingType] = useState(PROCESSING_TYPE_OPTIONS[0]);
  const [sampleOption, setSampleOption] = useState<(typeof SAMPLE_REQUEST_OPTIONS)[number]>(
    SAMPLE_REQUEST_OPTIONS[0]
  );
  const sampleRequested = sampleOption === "샘플 선요청 (테스트 희망)";
  const [specialNote, setSpecialNote] = useState("");

  const toggleDeliveryDay = (day: string) => {
    setSelectedDeliveryDays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      return WEEKDAYS.filter((w) => w === day || prev.includes(w));
    });
  };

  // 발송 완료 후 실시간 입찰 도착 대기(로딩) 상태
  const [liveBids, setLiveBids] = useState<
    Array<{ id: string; supplierName: string; priceLabel: string; moqLabel: string; createdAt: string }>
  >([]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRfq, setSubmittedRfq] = useState<UnifiedRfq | null>(null);
  const [kakaoSending, setKakaoSending] = useState(false);
  const [kakaoResult, setKakaoResult] = useState<KakaoNotifyResult | null>(null);
  const [lastKakaoPayload, setLastKakaoPayload] = useState<{
    storeName: string;
    location: string;
    priceText: string;
    rfqId: string;
  } | null>(null);

  const sendSellerPrKakaoAlert = async (payload: {
    storeName: string;
    location: string;
    priceText: string;
    rfqId: string;
  }) => {
    setLastKakaoPayload(payload);
    setKakaoSending(true);
    setKakaoResult(null);
    const result = await notifySellerOnBuyerPr(payload);
    setKakaoResult(result);
    setKakaoSending(false);
  };

  const updateRow = (id: string, patch: Partial<PrRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addEmptyRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `pr-row-${Date.now()}`,
        category: "육류",
        itemName: "",
        brand: "상관없음",
        grade: "상관없음",
        storageType: "상관없음",
        monthlyQty: "",
        unit: "kg",
      },
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // 발송된 구매요청서에 도착하는 실시간 입찰 내역 자동 조회 (로딩 화면 실시간 업데이트)
  useEffect(() => {
    if (!submittedRfq?.id) return;
    const fetchIncomingBids = async () => {
      const merged: Array<{
        id: string;
        supplierName: string;
        priceLabel: string;
        moqLabel: string;
        createdAt: string;
      }> = [];
      const seen = new Set<string>();

      try {
        const { data } = await supabase
          .from("bids")
          .select(
            "id, moq_amount, created_at, profiles(company_name), bid_items(package_price, package_weight, rfq_items(monthly_qty))"
          )
          .eq("rfq_id", submittedRfq.id)
          .order("created_at", { ascending: false });

        for (const b of (data || []) as any[]) {
          seen.add(b.id);
          let est = 0;
          for (const bi of b.bid_items || []) {
            const w = Number(bi.package_weight) || 1;
            const p = Number(bi.package_price) || 0;
            const qty = Number(bi.rfq_items?.monthly_qty) || 1;
            est += (p / w) * qty;
          }
          merged.push({
            id: b.id,
            supplierName: b.profiles?.company_name || "순라정육",
            priceLabel:
              est > 0
                ? `월 예상 ${Math.round(est).toLocaleString()}원`
                : `MOQ ${Number(b.moq_amount || 0).toLocaleString()}원`,
            moqLabel: `MOQ ${Number(b.moq_amount || 0).toLocaleString()}원`,
            createdAt: b.created_at,
          });
        }
      } catch {
        // fallback to unified store
      }

      const localRfq = getUnifiedRfqById(submittedRfq.id);
      for (const lb of localRfq?.bids || []) {
        if (seen.has(lb.id)) continue;
        seen.add(lb.id);
        let est = 0;
        for (const bi of lb.bid_items || []) {
          const rItem = localRfq?.rfq_items.find((ri) => ri.id === bi.rfq_item_id);
          const unitPrice = (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1);
          est += unitPrice * (rItem?.monthly_qty || 1);
        }
        merged.push({
          id: lb.id,
          supplierName: lb.profiles?.company_name || "공급사",
          priceLabel:
            est > 0
              ? `월 예상 ${Math.round(est).toLocaleString()}원`
              : `MOQ ${(lb.moq_amount || 0).toLocaleString()}원`,
          moqLabel: `MOQ ${(lb.moq_amount || 0).toLocaleString()}원`,
          createdAt: lb.created_at,
        });
      }

      setLiveBids(merged);
    };

    void fetchIncomingBids();
    const timer = setInterval(() => void fetchIncomingBids(), 5000);
    return () => clearInterval(timer);
  }, [submittedRfq?.id, supabase]);

  const handleSubmitPR = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!companyName.trim()) {
      setErrorMsg("상호명을 입력해 주세요.");
      return;
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.category.trim() || !r.itemName.trim()) {
        setErrorMsg(`${i + 1}번째 행의 필수 항목(카테고리, 품목)을 입력해 주세요.`);
        return;
      }
      const qtyNum = Number(r.monthlyQty);
      if (!qtyNum || qtyNum <= 0) {
        setErrorMsg(`"${r.itemName}"의 필수 항목(월 평균 사용량)을 1 이상 입력해 주세요.`);
        return;
      }
    }

    const deadlineDate = new Date();
    deadlineDate.setDate(deadlineDate.getDate() + quoteAcceptDays);
    const regionValue = currentUser?.regions?.[0] || "서울특별시 종로구";
    const restaurantId =
      currentUser?.role === "RESTAURANT" &&
      /^[0-9a-f-]{36}$/i.test(currentUser.id)
        ? currentUser.id
        : "b0000000-0000-0000-0000-000000000001";

    const finalDeliveryDays =
      selectedDeliveryDays.length > 0 ? selectedDeliveryDays : ["상관없음"];

    // 1. Supabase public.rfqs 실시간 저장 (가입한 모든 셀러 화면에 즉시 노출!)
    let dbRfqId: string | null = null;
    try {
      const { data: insertedRfq } = await supabase
        .from("rfqs")
        .insert({
          restaurant_id: restaurantId,
          title: `${companyName.trim()}의 구매요청서 (PR · ${rows.length}개 품목)`,
          region: regionValue,
          contract_months: currentMinValid.months,
          delivery_days: finalDeliveryDays,
          payment_terms: paymentTerms,
          deadline: deadlineDate.toISOString(),
          status: "OPEN",
          quote_accept_period: quoteAcceptPeriod,
          min_valid_period: minValidPeriod,
          delivery_time_slot: deliveryTimeSlot,
          origin_preference: originPreference,
          processing_type: processingType,
          sample_requested: sampleRequested,
          special_note: specialNote.trim() || null,
        })
        .select("id")
        .single();

      if (insertedRfq?.id) {
        dbRfqId = insertedRfq.id;
      }
    } catch {
      // 오프라인/권한 실패 시 로컬 통합 스토어 폴백 유지
    }

    const created = createUnifiedRfq(
      {
        id: dbRfqId || undefined,
        restaurant_id: restaurantId,
        title: `${companyName.trim()}의 구매요청서 (PR · ${rows.length}개 품목)`,
        region: regionValue,
        contract_months: currentMinValid.months,
        delivery_days: finalDeliveryDays,
        payment_terms: paymentTerms,
        deadline: deadlineDate.toISOString(),
        quote_accept_period: quoteAcceptPeriod,
        min_valid_period: minValidPeriod,
        delivery_time_slot: deliveryTimeSlot,
        origin_preference: originPreference,
        processing_type: processingType,
        sample_requested: sampleRequested,
        special_note: specialNote.trim() || undefined,
      },
      {
        company_name: companyName.trim(),
        address: currentUser?.address || regionValue,
        business_number: currentUser?.businessNumber || "-",
        representative: currentUser?.representative || `${companyName.trim()} 대표`,
        phone: currentUser?.phone || "-",
      },
      rows.map((r, idx) => {
        const finalBrand =
          r.brand === "직접 입력" ? r.customBrand?.trim() || "상관없음" : r.brand;
        const finalGrade =
          r.grade === "직접 입력" ? r.customGrade?.trim() || "상관없음" : r.grade;
        return {
          standard_item_id: `pr-std-${idx}-${r.itemName}`,
          item_name: r.itemName.trim(),
          category: r.category.trim(),
          brand: finalBrand,
          grade: finalGrade,
          storage_type: r.storageType,
          spec: `브랜드: ${finalBrand} / 등급: ${finalGrade} / 보관: ${r.storageType}`,
          base_unit: r.unit,
          monthly_qty: Number(r.monthlyQty),
          current_unit_price: null,
        };
      })
    );

    const finalRfq = dbRfqId ? { ...created, id: dbRfqId } : created;
    setSubmittedRfq(finalRfq);
    onRfqSubmitted?.(finalRfq);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("selfbuyer:rfq_updated", { detail: finalRfq }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // 구매자가 구매요청서를 넣으면 판매자용 카카오톡 알림 발송 ('판매하러가기')
    const totalQty = rows.reduce((sum, r) => sum + (Number(r.monthlyQty) || 0), 0);
    const unitLabel = rows[0]?.unit || "kg";
    const priceSummary = currentUser?.monthlySpend
      ? `월 식자재 ${currentUser.monthlySpend} (${rows.length}종 · ${totalQty.toLocaleString()}${unitLabel})`
      : `${rows.length}개 품목 · 월 ${totalQty.toLocaleString()}${unitLabel} 견적요청`;
    const locationSummary =
      currentUser?.address || currentUser?.regions?.[0] || "서울특별시 종로구";

    void sendSellerPrKakaoAlert({
      storeName: companyName.trim(),
      location: locationSummary,
      priceText: priceSummary,
      rfqId: finalRfq.id,
    });
  };

  // ==================== PR 발송 완료 화면 ====================
  if (submittedRfq) {
    return (
      <div className="min-h-[75vh] bg-slate-50 py-12 px-4">
        <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-slate-900 p-8 text-white text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9 text-emerald-300" />
            </div>
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-[11px] font-extrabold">
              PURCHASE REQUEST (PR) 접수 완료
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              {submittedRfq.profiles.company_name}의 구매요청서가 발송되었습니다!
            </h2>
            <p className="text-sm text-blue-100 max-w-xl mx-auto break-keep">
              사장님이 직접 거래처를 찾거나 영업 미팅을 잡으실 필요 없이,
              권역 내 검증된 공급사(Supplier)들이 우측 <strong>[견적 단가]</strong>를 채워 역제안합니다.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {/* 실시간 견적 접수중 상태 + 도착 입찰 로딩/리스트 패널 */}
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
                  </span>
                  <span className="text-xs font-black text-emerald-900">
                    🟢 견적 접수중 ({submittedRfq.quote_accept_period || `${quoteAcceptDays}일 이내 마감`})
                  </span>
                </div>
                <span className="text-[11px] font-bold text-emerald-700">
                  도착 입찰 {liveBids.length}건
                </span>
              </div>

              {liveBids.length === 0 ? (
                <div className="p-4 rounded-xl bg-white border border-emerald-200/80 flex items-center gap-3 text-xs text-slate-600">
                  <Loader2 className="w-5 h-5 text-blue-600 animate-spin shrink-0" />
                  <div>
                    <p className="font-extrabold text-slate-900">
                      등록된 공급사(순라정육 등)의 입찰 견적을 실시간으로 기다리는 중...
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      판매자가 입찰 가격을 제출하면 이곳과 우측 상단 종(🔔) 알림에 즉시 표시됩니다.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {liveBids.map((bid) => (
                    <div
                      key={bid.id}
                      className="p-3.5 rounded-xl bg-white border border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Gavel className="w-4 h-4" />
                        </div>
                        <div className="text-xs">
                          <span className="font-black text-slate-900 block">
                            {bid.supplierName} · {bid.priceLabel}
                          </span>
                          <span className="text-[11px] text-slate-500">{bid.moqLabel}</span>
                        </div>
                      </div>
                      <Link
                        href={`/rfq/live?id=${encodeURIComponent(submittedRfq.id)}`}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black text-center transition"
                      >
                        실시간 입찰 현황 보기 →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 판매자용 카카오톡 알림 실제 전송 결과 (실패 시 원인 그대로 표시) */}
            <KakaoNotifyStatusBanner
              loading={kakaoSending}
              result={kakaoResult}
              onRetry={
                lastKakaoPayload
                  ? () => void sendSellerPrKakaoAlert(lastKakaoPayload)
                  : undefined
              }
            />

            {/* 접수된 PR 문서 요약 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs">
                <span className="font-black text-slate-900 text-sm">{submittedRfq.title}</span>
                <span className="font-mono text-slate-500">접수일: {todayFormatted}</span>
              </div>

              <div className="divide-y divide-slate-200/80 text-xs">
                {submittedRfq.rfq_items.map((it) => (
                  <div
                    key={it.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-black text-[10px]">
                        {it.standard_items.category}
                      </span>
                      <span className="font-black text-slate-900 text-sm">
                        {it.standard_items.item_name}
                      </span>
                      <span className="text-slate-500">
                        ({it.brand || "상관없음"} · {it.grade || "상관없음"} ·{" "}
                        {it.storage_type || "상관없음"})
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-black text-slate-900">
                        월 {it.monthly_qty.toLocaleString()}
                        {it.standard_items.base_unit}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                        공급사 견적 대기중
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block">견적 허용 기간</span>
                  <strong className="text-slate-800">{submittedRfq.quote_accept_period}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block">최소 유효 기간</span>
                  <strong className="text-blue-700">{submittedRfq.min_valid_period}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block">배송 주기 · 시간대</span>
                  <strong className="text-slate-800">
                    {submittedRfq.delivery_days.join("·")} / {submittedRfq.delivery_time_slot}
                  </strong>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block">결제 조건 · 가공/샘플</span>
                  <strong className="text-slate-800">
                    {submittedRfq.payment_terms} ·{" "}
                    {submittedRfq.sample_requested ? "샘플 요청" : "샘플 생략"}
                  </strong>
                </div>
              </div>
            </div>

            {/* 다음 이동 버튼 */}
            <div className="space-y-3">
              {onProceedToSellerPreview && (
                <button
                  type="button"
                  onClick={() => onProceedToSellerPreview(submittedRfq)}
                  className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <span>화면 4 · 셀러들에게 노출되는 내 매장 현황 보기 →</span>
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Link
                  href="/admin"
                  className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                >
                  <FileSpreadsheet className="w-4 h-4 text-blue-300" />
                  <span>관리자 관제 피드 확인</span>
                </Link>
                <Link
                  href="/supplier/rfqs"
                  className="py-3 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-black text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Briefcase className="w-4 h-4 text-emerald-600" />
                  <span>공급사 견적 공고함 보기</span>
                </Link>
                {onGoToDashboard ? (
                  <button
                    type="button"
                    onClick={onGoToDashboard}
                    className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer transition"
                  >
                    기존 바구니·대시보드 보기
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubmittedRfq(null)}
                    className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer transition"
                  >
                    새 구매요청서 작성
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 메인 구매요청서 (PR) 작성 화면 ====================
  return (
    <div className="min-h-[80vh] bg-slate-50/70 pb-20">
      {/* 상단 타이틀 헤더 */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold">
              <FileText className="w-3.5 h-3.5" />
              <span>구매자(SELFBUYER) 화면 3 · 구매요청서 (PR · Purchase Request)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
              구매요청서(PR) 최종 작성 및 조건 설정
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              <strong className="text-slate-900">카테고리 · 품목 · 월 평균 사용량</strong>만 필수
              기재하시면 됩니다. 브랜드·등급·보관형태는 모르면 <strong>상관없음</strong>으로 두셔도
              공급사가 최적 단가를 제안합니다.
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToItems}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>화면 2 (품목 다시 선택)</span>
          </button>
        </div>
      </section>

      <form onSubmit={handleSubmitPR} className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* =========================================================================
            문서 캔버스: 좌측 [구매요청서 PR 박스] + 우측 [공급사 견적 단가 기입란]
           ========================================================================= */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* LEFT 9~10 cols: 구매자 작성 구매요청서(PR) 공식 문서 박스 */}
          <div className="xl:col-span-9 bg-white rounded-3xl border-2 border-slate-800 shadow-md overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-8 space-y-6">
              {/* 문서 상단 타이틀 + 우측 상호명/날짜 메타 */}
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b-2 border-slate-100">
                <div className="space-y-1">
                  <span className="text-[11px] font-extrabold text-blue-600 uppercase tracking-widest">
                    SELFBUYER PURCHASE REQUEST (PR)
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
                    <span className="text-blue-600">{companyName.trim() || "매장"}</span>의
                    구매요청서
                  </h2>
                </div>

                {/* 화이트보드 우측 상단: 상호명 / 날짜 */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 min-w-[240px] space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-extrabold text-slate-500 shrink-0">상호명</span>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="매장 상호명"
                      className="text-right font-black text-slate-900 bg-white border border-slate-200 rounded-lg px-2.5 py-1 w-36 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-extrabold text-slate-500 shrink-0">날짜</span>
                    <span className="font-mono font-black text-slate-900 px-2.5 py-0.5">
                      {todayFormatted}
                    </span>
                  </div>
                </div>
              </div>

              {/* 필수(Bold) vs 선택(Light) 안내 범례 */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1 font-black text-slate-900">
                    <span className="w-2 h-2 rounded-full bg-slate-900" />
                    굵은 항목(카테고리 · 품목 · 월 평균 사용량): 필수 기재
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-400">
                    <span className="w-2 h-2 rounded-full bg-slate-300" />
                    연한 항목(브랜드 · 등급 · 보관형태): 선택 (상관없음 가능)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={addEmptyRow}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-extrabold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>품목 행 추가</span>
                </button>
              </div>

              {/* PR 품목 테이블 */}
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/80 text-xs">
                      <th className="py-3 px-2.5 font-black text-slate-950 w-24">
                        카테고리 <span className="text-rose-500">*</span>
                      </th>
                      <th className="py-3 px-2.5 font-black text-slate-950 min-w-[125px]">
                        품목 <span className="text-rose-500">*</span>
                      </th>
                      <th className="py-3 px-2.5 font-medium text-slate-400 min-w-[125px]">
                        브랜드 <span className="text-[10px]">(선택)</span>
                      </th>
                      <th className="py-3 px-2.5 font-medium text-slate-400 min-w-[125px]">
                        등급 <span className="text-[10px]">(선택)</span>
                      </th>
                      <th className="py-3 px-2.5 font-medium text-slate-400 min-w-[115px]">
                        보관형태 <span className="text-[10px]">(선택)</span>
                      </th>
                      <th className="py-3 px-2.5 font-black text-slate-950 min-w-[135px]">
                        월 평균 사용량 <span className="text-rose-500">*</span>
                      </th>
                      <th className="py-3 px-2 w-10 text-center"></th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-xs">
                    {rows.map((row) => (
                      <tr key={row.id} className="hover:bg-blue-50/30 transition-colors">
                        {/* 카테고리 (필수 Bold) */}
                        <td className="py-3 px-2.5">
                          <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-900 font-black">
                            {row.category}
                          </span>
                        </td>

                        {/* 품목 (필수 Bold) */}
                        <td className="py-3 px-2.5">
                          <input
                            type="text"
                            required
                            value={row.itemName}
                            onChange={(e) => updateRow(row.id, { itemName: e.target.value })}
                            placeholder="품목명 입력"
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-black text-slate-950 focus:outline-none focus:border-blue-500"
                          />
                        </td>

                        {/* 브랜드 (선택 드롭다운 / 직접입력) */}
                        <td className="py-3 px-2.5 space-y-1">
                          <select
                            value={row.brand}
                            onChange={(e) => updateRow(row.id, { brand: e.target.value })}
                            className={`w-full px-2.5 py-2 rounded-xl border bg-white focus:outline-none focus:border-blue-500 ${
                              row.brand === "상관없음"
                                ? "border-slate-200 text-slate-400"
                                : "border-blue-200 text-slate-800 font-bold"
                            }`}
                          >
                            {BRAND_OPTIONS.map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                          </select>
                          {row.brand === "직접 입력" && (
                            <input
                              type="text"
                              value={row.customBrand || ""}
                              onChange={(e) => updateRow(row.id, { customBrand: e.target.value })}
                              placeholder="브랜드 직접 입력"
                              className="w-full px-2 py-1.5 rounded-lg border border-blue-300 text-[11px] focus:outline-none"
                            />
                          )}
                        </td>

                        {/* 등급 (선택 드롭다운 / 직접입력) */}
                        <td className="py-3 px-2.5 space-y-1">
                          <select
                            value={row.grade}
                            onChange={(e) => updateRow(row.id, { grade: e.target.value })}
                            className={`w-full px-2.5 py-2 rounded-xl border bg-white focus:outline-none focus:border-blue-500 ${
                              row.grade === "상관없음"
                                ? "border-slate-200 text-slate-400"
                                : "border-blue-200 text-slate-800 font-bold"
                            }`}
                          >
                            {GRADE_OPTIONS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                          {row.grade === "직접 입력" && (
                            <input
                              type="text"
                              value={row.customGrade || ""}
                              onChange={(e) => updateRow(row.id, { customGrade: e.target.value })}
                              placeholder="등급 직접 입력"
                              className="w-full px-2 py-1.5 rounded-lg border border-blue-300 text-[11px] focus:outline-none"
                            />
                          )}
                        </td>

                        {/* 보관형태 (선택 드롭다운) */}
                        <td className="py-3 px-2.5">
                          <select
                            value={row.storageType}
                            onChange={(e) => updateRow(row.id, { storageType: e.target.value })}
                            className={`w-full px-2.5 py-2 rounded-xl border bg-white focus:outline-none focus:border-blue-500 ${
                              row.storageType === "상관없음"
                                ? "border-slate-200 text-slate-400"
                                : "border-blue-200 text-slate-800 font-bold"
                            }`}
                          >
                            {STORAGE_OPTIONS.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* 월 평균 사용량 (필수 Bold · 원클릭 프리셋 + 직접 입력 + 주간 환산 자동표시) */}
                        <td className="py-3 px-2.5 space-y-1.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              required
                              value={row.monthlyQty}
                              onChange={(e) => updateRow(row.id, { monthlyQty: e.target.value })}
                              placeholder="100"
                              className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 font-mono font-black text-right text-slate-950 focus:outline-none focus:border-blue-500"
                            />
                            <select
                              value={row.unit}
                              onChange={(e) =>
                                updateRow(row.id, { unit: e.target.value as PrRow["unit"] })
                              }
                              className="px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700"
                            >
                              <option value="kg">kg</option>
                              <option value="박스">박스</option>
                              <option value="팩">팩</option>
                            </select>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {[30, 50, 100, 200, 300].map((preset) => {
                              const active = Number(row.monthlyQty) === preset;
                              return (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => updateRow(row.id, { monthlyQty: String(preset) })}
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold border transition cursor-pointer ${
                                    active
                                      ? "bg-blue-600 text-white border-blue-600"
                                      : "bg-slate-50 text-slate-500 border-slate-200 hover:border-blue-300 hover:text-blue-600"
                                  }`}
                                >
                                  {preset}
                                </button>
                              );
                            })}
                          </div>
                          {Number(row.monthlyQty) > 0 && (
                            <p className="text-[10px] text-slate-400 font-medium">
                              주 평균 약 {Math.max(1, Math.round(Number(row.monthlyQty) / 4))}
                              {row.unit}
                            </p>
                          )}
                        </td>

                        {/* 삭제 */}
                        <td className="py-3 px-2 text-center">
                          <button
                            type="button"
                            disabled={rows.length <= 1}
                            onClick={() => removeRow(row.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition cursor-pointer"
                            aria-label="행 삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ================= 문서 하단 핵심 필수 옵션 2종 (화이트보드 반영) ================= */}
            <div className="bg-slate-50 border-t-2 border-slate-200 p-6 sm:p-8 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 1. 견적 허용 기간 */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
                  <p className="text-[11px] font-bold text-rose-500 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>Supplier의 견적 제안을 언제까지 허용하실지 결정하는 기간이에요</span>
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-black text-slate-950 flex items-center gap-1.5 shrink-0">
                      <Clock className="w-4 h-4 text-blue-600" />
                      <span>견적 허용 기간</span>
                    </label>
                    <span className="px-3 py-1 rounded-xl bg-blue-600 text-white font-black text-xs tabular-nums shadow-xs">
                      {quoteAcceptDays}일 이내 마감
                    </span>
                  </div>
                  <div className="pt-1 space-y-2">
                    <input
                      type="range"
                      min={QUOTE_ACCEPT_MIN_DAYS}
                      max={QUOTE_ACCEPT_MAX_DAYS}
                      step={1}
                      value={quoteAcceptDays}
                      onChange={(e) => setQuoteAcceptDays(Number(e.target.value))}
                      aria-label="견적 허용 기간 (일 단위)"
                      className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-blue-600"
                      style={{
                        background: `linear-gradient(to right, #2563eb 0%, #2563eb ${quoteAcceptPercent}%, #cbd5e1 ${quoteAcceptPercent}%, #cbd5e1 100%)`,
                      }}
                    />
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 tabular-nums px-0.5">
                      {QUOTE_ACCEPT_MARKS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setQuoteAcceptDays(d)}
                          className={`cursor-pointer transition hover:text-blue-600 ${
                            quoteAcceptDays === d ? "text-blue-600 font-black" : ""
                          }`}
                        >
                          {d === 7 ? "7일(추천)" : `${d}일`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 2. 최소 유효 기간 (슬라이더) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-2xs">
                  <p className="text-[11px] font-bold text-rose-500 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>받게 될 견적의 단가가 유효한 최소 기간을 의미해요 (단가 분쟁 방지)</span>
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-black text-slate-950 flex items-center gap-1.5 shrink-0">
                      <Calendar className="w-4 h-4 text-indigo-600" />
                      <span>최소 유효 기간</span>
                    </label>
                    <span className="px-3 py-1 rounded-xl bg-indigo-600 text-white font-black text-xs tabular-nums shadow-xs">
                      최소 {currentMinValid.label}
                    </span>
                  </div>
                  <div className="pt-1 space-y-2">
                    <input
                      type="range"
                      min={0}
                      max={MIN_VALID_STEPS.length - 1}
                      step={1}
                      value={minValidIndex}
                      onChange={(e) => setMinValidIndex(Number(e.target.value))}
                      aria-label="최소 유효 기간 (1주~1년)"
                      className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-indigo-600"
                      style={{
                        background: `linear-gradient(to right, #4f46e5 0%, #4f46e5 ${minValidPercent}%, #cbd5e1 ${minValidPercent}%, #cbd5e1 100%)`,
                      }}
                    />
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 tabular-nums px-0.5">
                      {MIN_VALID_MARK_INDICES.map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setMinValidIndex(idx)}
                          className={`cursor-pointer transition hover:text-indigo-600 ${
                            minValidIndex === idx ? "text-indigo-600 font-black" : ""
                          }`}
                        >
                          {MIN_VALID_STEPS[idx].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 3 cols: 공급사(Seller)가 채워 넣게 될 [견적 단가] 공란 영역 (화이트보드 우측 영역 반영) */}
          <div className="xl:col-span-3 bg-slate-900 text-white rounded-3xl border-2 border-dashed border-slate-700 p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="space-y-1.5 border-b border-slate-800 pb-4">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black">
                  SUPPLIER 제안 영역
                </span>
                <h3 className="text-lg font-black text-white">견적 단가 (공급사 기입란)</h3>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  구매요청서(PR)를 발송하면 유통사(Seller)들이 각 품목 우측에{" "}
                  <strong className="text-emerald-300">견적 단가</strong>를 채워 역제안합니다.
                </p>
              </div>

              {/* 각 PR 행과 1:1 매칭되는 공급사 견적 단가 슬롯 */}
              <div className="space-y-3">
                {rows.map((row, idx) => (
                  <div
                    key={`price-slot-${row.id}`}
                    className="p-3.5 rounded-2xl bg-slate-800/80 border border-dashed border-slate-600 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-200 truncate">
                        {idx + 1}. {row.itemName || "품목 미입력"}
                      </span>
                      <span className="font-mono text-blue-300 font-bold shrink-0">
                        {row.monthlyQty || "0"}
                        {row.unit}
                      </span>
                    </div>
                    <div className="py-2 px-3 rounded-xl bg-slate-950/70 border border-slate-700 text-center text-xs font-extrabold text-emerald-400/80">
                      견적 단가 (원/{row.unit}) · 셀러 입력 예정
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-blue-950/70 border border-blue-800/70 text-[11px] text-blue-200 space-y-1">
              <p className="font-extrabold text-white">💡 자영업자 탐색 ZERO</p>
              <p className="leading-relaxed">
                사장님이 업체를 일일이 찾지 않아도, 이 구매요청서 1장으로 여러 도매상의 견적 단가를 한 번에 받아 비교합니다.
              </p>
            </div>
          </div>
        </div>

        {/* =========================================================================
            AI 추천 추가 실무 옵션 섹션 (회의록: "더 설정할 게 있을지 AI한테 물어보자" 반영)
           ========================================================================= */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-600 mb-1">
                <Sparkles className="w-4 h-4" />
                <span>정확한 단가 산출을 위한 추천 거래 조건 (선택)</span>
              </div>
              <h3 className="text-lg font-black text-slate-900">
                추가 거래 조건 옵션 (배송 · 결제 · 가공/샘플 · 원산지)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                도매상이 정확한 납품 단가를 계산하려면 배송 횟수·결제 방식·세절 여부가 중요합니다. 미리 체크해두면 불필요한 전화 문의가 줄어듭니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* 1. 희망 배송 주기(상관없음 + 월~일 토글 버튼) & 시간대 */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="font-black text-slate-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-blue-600" />
                  <span>희망 배송 요일 &amp; 시간대</span>
                </label>
                <span className="text-[11px] font-extrabold text-blue-600">
                  {selectedDeliveryDays.length === 0
                    ? "상관없음"
                    : `주 ${selectedDeliveryDays.length}회 (${selectedDeliveryDays.join("·")})`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedDeliveryDays([])}
                  className={`px-3 py-2.5 rounded-xl font-black text-xs border transition-all cursor-pointer shrink-0 ${
                    selectedDeliveryDays.length === 0
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-300"
                      : "bg-white text-slate-500 border-slate-200 hover:border-blue-300 hover:text-blue-600"
                  }`}
                >
                  상관없음
                </button>
                <div className="grid grid-cols-7 gap-1 flex-1">
                  {WEEKDAYS.map((day) => {
                    const active = selectedDeliveryDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDeliveryDay(day)}
                        className={`py-2.5 rounded-xl font-black text-xs border transition-all cursor-pointer ${
                          active
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-300"
                            : "bg-white text-slate-500 border-slate-200 hover:border-blue-300 hover:text-blue-600"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="pt-1 space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 block">
                  희망 배송 시간대 선택
                </label>
                <select
                  value={deliveryTimeSlot}
                  onChange={(e) => setDeliveryTimeSlot(e.target.value)}
                  className={`w-full px-3 py-2.5 rounded-xl border text-xs font-extrabold transition focus:outline-none focus:border-blue-500 cursor-pointer ${
                    deliveryTimeSlot === "상관없음"
                      ? "bg-white border-slate-200 text-slate-600"
                      : "bg-blue-50 border-blue-400 text-blue-800 ring-1 ring-blue-200"
                  }`}
                >
                  {DELIVERY_TIME_OPTIONS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 2. 희망 결제 조건 (토글 버튼) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <label className="font-black text-slate-900 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span>희망 결제 조건</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PAYMENT_TERM_OPTIONS.map((term) => {
                  const active = paymentTerms === term;
                  return (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setPaymentTerms(term)}
                      className={`px-3 py-2.5 rounded-xl text-left text-[11px] font-extrabold border transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                        active
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-200"
                          : "bg-white text-slate-600 border-slate-200 hover:border-emerald-300"
                      }`}
                    >
                      <span>{term}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-500 leading-snug">
                안심결제 또는 즉시 결제를 선택하면 공급사 특가 제안 확률이 높아집니다.
              </p>
            </div>

            {/* 3. 원산지 선호 조건 (토글 버튼) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <label className="font-black text-slate-900 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-indigo-600" />
                <span>원산지 선호 조건</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ORIGIN_PREF_OPTIONS.map((opt) => {
                  const active = originPreference === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setOriginPreference(opt)}
                      className={`px-3 py-2.5 rounded-xl text-left text-[11px] font-extrabold border transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                        active
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200"
                          : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                      }`}
                    >
                      <span>{opt}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. 가공·세절 & 샘플 요청 (토글 버튼) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <label className="font-black text-slate-900 flex items-center gap-1.5">
                <Scissors className="w-4 h-4 text-amber-600" />
                <span>가공·세절 &amp; 샘플 요청</span>
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                {PROCESSING_TYPE_OPTIONS.map((proc) => {
                  const active = processingType === proc;
                  return (
                    <button
                      key={proc}
                      type="button"
                      onClick={() => setProcessingType(proc)}
                      className={`px-3 py-2 rounded-xl text-left text-[11px] font-extrabold border transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                        active
                          ? "bg-amber-500 text-white border-amber-600 shadow-sm ring-2 ring-amber-200"
                          : "bg-white text-slate-600 border-slate-200 hover:border-amber-300"
                      }`}
                    >
                      <span>{proc}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="pt-1 space-y-1.5">
                <span className="text-[11px] font-extrabold text-slate-600 block">
                  계약 전 샘플 육류(테스트) 요청
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {SAMPLE_REQUEST_OPTIONS.map((opt) => {
                    const active = sampleOption === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSampleOption(opt)}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer text-center ${
                          active
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-200"
                            : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                        }`}
                      >
                        {opt === "샘플 선요청 (테스트 희망)" ? "샘플 선요청" : opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 기타 요청사항 메모 */}
          <div className="space-y-1.5 text-xs">
            <label className="font-extrabold text-slate-700 block">
              공급사에게 전달할 추가 요청사항 (선택)
            </label>
            <textarea
              rows={2}
              value={specialNote}
              onChange={(e) => setSpecialNote(e.target.value)}
              placeholder="예: 지방 손질(로스율) 균일한 원육 선호합니다. 1박스 단위 긴급 추가 발주 가능 여부도 견적에 함께 적어주세요."
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
        </section>

        {/* 최종 발송 버튼 */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-2.5 text-xs text-slate-600">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
            <span>
              제출된 구매요청서(PR)는 <strong>관리자 관제 센터</strong>와{" "}
              <strong>권역 내 검증 공급사</strong>에 즉시 연동되어 견적 제안이 시작됩니다.
            </span>
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-base shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
          >
            <Send className="w-5 h-5" />
            <span>구매요청서(PR) 최종 발송하기</span>
          </button>
        </div>
      </form>
    </div>
  );
}
