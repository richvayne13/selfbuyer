"use client";

import React, { useState, useEffect, useMemo, Suspense, Fragment } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import { useRole, DEMO_USERS } from "@/contexts/RoleContext";
import { isRegionMatched } from "@/lib/regions";
import { getUnifiedRfqs } from "@/lib/unified-rfq-store";
import { formatNumber, formatPrice } from "@/lib/utils";
import {
  Search,
  RefreshCw,
  Download,
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  CheckCircle2,
  BadgeCheck,
  FileSpreadsheet,
  Truck,
  Users,
} from "lucide-react";

type FilterTab = "all" | "matched" | "unbid" | "bidded";
type SortKey = "deadline" | "qty" | "bids" | "created";

interface NormalizedRow {
  id: string;
  title: string;
  storeName: string;
  region: string;
  deadline: string;
  daysLeft: number;
  createdAt: string;
  paymentTerms: string;
  contractMonths: number;
  minValidPeriod: string;
  deliveryDaysText: string;
  deliveryTimeSlot: string;
  processingType: string;
  sampleRequested: boolean | null;
  totalQty: number;
  baseUnit: string;
  items: Array<{
    id: string;
    name: string;
    brand: string;
    grade: string;
    storageType: string;
    qty: number;
    unit: string;
  }>;
  bidCount: number;
  myBid: {
    id: string;
    moqAmount: number;
    monthlyEst: number;
    itemCount: number;
  } | null;
}

function SupplierRfqsContent() {
  const searchParams = useSearchParams();
  const submittedRfqId = searchParams.get("submitted");
  const { currentUser } = useRole();
  const supabase = useMemo(() => createClient(), []);

  const activeSupplier = useMemo(() => {
    if (currentUser?.role === "SUPPLIER") return currentUser;
    return DEMO_USERS.find((u) => u.role === "SUPPLIER") || DEMO_USERS[0];
  }, [currentUser]);

  const [supplierProfile, setSupplierProfile] = useState<any>(null);
  const [rows, setRows] = useState<NormalizedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("deadline");
  const [sortAsc, setSortAsc] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const loadData = async () => {
    try {
      setLoading(true);
      const unifiedList = getUnifiedRfqs();
      let supabaseRfqs: any[] = [];
      let allDbBids: any[] = [];

      try {
        const [profileRes, rfqRes, bidsRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("*")
            .eq("id", activeSupplier.id)
            .single(),
          supabase
            .from("rfqs")
            .select(
              "*, profiles(company_name, address), rfq_items(id, monthly_qty, standard_items(item_name, base_unit, category, spec))"
            )
            .eq("status", "OPEN")
            .order("deadline", { ascending: true }),
          supabase
            .from("bids")
            .select(
              "id, rfq_id, supplier_id, moq_amount, bid_items(package_price, package_weight, rfq_items(monthly_qty))"
            ),
        ]);

        if (profileRes.data) setSupplierProfile(profileRes.data);
        supabaseRfqs = rfqRes.data || [];
        allDbBids = bidsRes.data || [];
      } catch {
        // 오프라인 시 로컬 통합 스토어 사용
      }

      // 공고 병합 (ID 기준)
      const combinedMap = new Map<string, any>();
      unifiedList.forEach((r) => {
        if (r.status === "OPEN") combinedMap.set(r.id, r);
      });
      supabaseRfqs.forEach((r) => {
        const prev = combinedMap.get(r.id);
        combinedMap.set(r.id, prev ? { ...prev, ...r } : r);
      });

      // 공고별 입찰 집계 (DB + 로컬)
      const bidsByRfq = new Map<string, any[]>();
      for (const b of allDbBids) {
        const arr = bidsByRfq.get(b.rfq_id) || [];
        arr.push({ ...b, _source: "db" });
        bidsByRfq.set(b.rfq_id, arr);
      }

      const normalized: NormalizedRow[] = Array.from(combinedMap.values()).map((r: any) => {
        const rawItems = r.rfq_items || [];
        const items = rawItems.map((it: any) => ({
          id: it.id,
          name: it.standard_items?.item_name || "식자재",
          brand: it.brand || "상관없음",
          grade: it.grade || "상관없음",
          storageType: it.storage_type || "상관없음",
          qty: Number(it.monthly_qty) || 0,
          unit: it.standard_items?.base_unit || "kg",
        }));

        const totalQty = items.reduce((sum: number, it: any) => sum + it.qty, 0);
        const baseUnit = items[0]?.unit || "kg";
        const daysLeft = Math.ceil(
          (new Date(r.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );

        // 입찰 수 & 내 입찰 계산
        const dbBidsForRfq = bidsByRfq.get(r.id) || [];
        const localBidsForRfq = r.bids || [];
        const seenSupplierIds = new Set<string>();
        let myBid: NormalizedRow["myBid"] = null;

        for (const b of dbBidsForRfq) {
          seenSupplierIds.add(b.supplier_id);
          if (b.supplier_id === activeSupplier.id) {
            let est = 0;
            for (const bi of b.bid_items || []) {
              const unit = (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1);
              est += unit * (Number(bi.rfq_items?.monthly_qty) || 1);
            }
            myBid = {
              id: b.id,
              moqAmount: Number(b.moq_amount) || 0,
              monthlyEst: Math.round(est),
              itemCount: (b.bid_items || []).length,
            };
          }
        }

        for (const lb of localBidsForRfq) {
          seenSupplierIds.add(lb.supplier_id);
          if (!myBid && lb.supplier_id === activeSupplier.id) {
            let est = 0;
            for (const bi of lb.bid_items || []) {
              const matchedItem = items.find((it: any) => it.id === bi.rfq_item_id);
              const unit = (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1);
              est += unit * (matchedItem?.qty || 1);
            }
            myBid = {
              id: lb.id,
              moqAmount: Number(lb.moq_amount) || 0,
              monthlyEst: Math.round(est),
              itemCount: (lb.bid_items || []).length,
            };
          }
        }

        const deliveryDaysArr: string[] = Array.isArray(r.delivery_days) ? r.delivery_days : [];
        const deliveryDaysText =
          deliveryDaysArr.length === 0 || deliveryDaysArr.includes("상관없음")
            ? "상관없음"
            : `${deliveryDaysArr.join("·")} (주${deliveryDaysArr.length}회)`;

        return {
          id: r.id,
          title: r.title || "구매요청서",
          storeName: r.profiles?.company_name || "구매자 매장",
          region: r.region || r.profiles?.address || "권역 미지정",
          deadline: r.deadline,
          daysLeft,
          createdAt: r.created_at || new Date().toISOString(),
          paymentTerms: r.payment_terms || "상관없음",
          contractMonths: Number(r.contract_months) || 3,
          minValidPeriod: r.min_valid_period || `${Number(r.contract_months) || 3}개월`,
          deliveryDaysText,
          deliveryTimeSlot: r.delivery_time_slot || "상관없음",
          processingType: r.processing_type || "상관없음",
          sampleRequested:
            typeof r.sample_requested === "boolean" ? r.sample_requested : null,
          totalQty,
          baseUnit,
          items,
          bidCount: seenSupplierIds.size,
          myBid,
        };
      });

      setRows(normalized);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const handleSync = () => void loadData();
    if (typeof window !== "undefined") {
      window.addEventListener("selfbuyer:rfq_updated", handleSync);
      window.addEventListener("storage", handleSync);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("selfbuyer:rfq_updated", handleSync);
        window.removeEventListener("storage", handleSync);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSupplier.id]);

  const deliveryRegions: string[] = useMemo(() => {
    if (Array.isArray(supplierProfile?.delivery_regions)) {
      return supplierProfile.delivery_regions;
    }
    return activeSupplier?.regions || [];
  }, [supplierProfile, activeSupplier]);

  // 필터 + 검색 + 정렬
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (filterTab === "matched" && deliveryRegions.length > 0) {
        if (!isRegionMatched(deliveryRegions, row.region)) return false;
      } else if (filterTab === "unbid") {
        if (row.myBid) return false;
      } else if (filterTab === "bidded") {
        if (!row.myBid) return false;
      }

      if (q) {
        const hay = [
          row.storeName,
          row.region,
          row.title,
          row.paymentTerms,
          ...row.items.map((it) => `${it.name} ${it.brand} ${it.grade}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === "deadline") {
        diff = a.daysLeft - b.daysLeft;
      } else if (sortKey === "qty") {
        diff = a.totalQty - b.totalQty;
      } else if (sortKey === "bids") {
        diff = a.bidCount - b.bidCount;
      } else {
        diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return sortAsc ? diff : -diff;
    });

    return sorted;
  }, [rows, filterTab, deliveryRegions, searchQuery, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === "deadline" || key === "bids");
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // 실제 엑셀(.xlsx) 내보내기
  const handleExportExcel = () => {
    const sheetData = filteredRows.map((row, idx) => ({
      번호: idx + 1,
      상태:
        row.daysLeft < 0
          ? "접수 마감"
          : row.daysLeft === 0
          ? "오늘 마감"
          : `견적 접수중 (D-${row.daysLeft})`,
      발주매장: row.storeName,
      배송권역: row.region,
      요청품목: row.items.map((it) => `${it.name}(${it.qty}${it.unit})`).join(", "),
      품목수: row.items.length,
      월총물량: `${row.totalQty}${row.baseUnit}`,
      희망배송요일: row.deliveryDaysText,
      희망배송시간: row.deliveryTimeSlot,
      결제조건: row.paymentTerms,
      최소단가유지: row.minValidPeriod,
      가공조건: row.processingType,
      샘플요청: row.sampleRequested === true ? "희망" : "상관없음",
      입찰참여업체수: `${row.bidCount}곳`,
      내입찰상태: row.myBid
        ? row.myBid.monthlyEst > 0
          ? `제출완료 (월 ${row.myBid.monthlyEst.toLocaleString()}원)`
          : `제출완료 (MOQ ${row.myBid.moqAmount.toLocaleString()}원)`
        : "미투찰",
      마감일: new Date(row.deadline).toLocaleDateString("ko-KR"),
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "오픈견적공고");
    const today = new Date().toISOString().split("T")[0];
    XLSX.writeFile(wb, `셀프바이어_오픈견적공고_${today}.xlsx`);
  };

  const totalOpenCount = rows.length;
  const unbidCount = rows.filter((r) => !r.myBid).length;
  const biddedCount = rows.filter((r) => Boolean(r.myBid)).length;
  const totalMonthlyKg = filteredRows.reduce((acc, r) => acc + r.totalQty, 0);

  return (
    <div className="min-h-screen bg-[#14171c] text-zinc-100 py-5 px-3 sm:px-6">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* 1. 컴팩트 상단 헤더 & KPI 요약 바 */}
        <div className="bg-[#1c2026] border border-zinc-800 rounded-2xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  오픈 견적 요청 시트
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                  <Truck className="w-3 h-3" />
                  {supplierProfile?.company_name || activeSupplier.name}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-zinc-400">
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" />
                  신뢰도 {supplierProfile?.trust_score ?? 100}점
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                행을 클릭하면 품목별 상세 스펙(브랜드·등급·보관·월 kg)이 바로 펼쳐집니다.
              </p>
            </div>
          </div>

          {/* 4개 핵심 숫자 KPI */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-[#14171c] border border-zinc-800 rounded-xl px-3.5 py-2">
              <span className="text-[10px] text-zinc-400 block">전체 접수중</span>
              <span className="text-base font-black text-white font-mono tabular-nums">
                {totalOpenCount}건
              </span>
            </div>
            <div className="bg-[#14171c] border border-zinc-800 rounded-xl px-3.5 py-2">
              <span className="text-[10px] text-amber-400 block">미투찰 공고</span>
              <span className="text-base font-black text-amber-300 font-mono tabular-nums">
                {unbidCount}건
              </span>
            </div>
            <div className="bg-[#14171c] border border-zinc-800 rounded-xl px-3.5 py-2">
              <span className="text-[10px] text-emerald-400 block">내 투찰 완료</span>
              <span className="text-base font-black text-emerald-400 font-mono tabular-nums">
                {biddedCount}건
              </span>
            </div>
            <div className="bg-[#14171c] border border-zinc-800 rounded-xl px-3.5 py-2">
              <span className="text-[10px] text-sky-400 block">조회 월 총 물량</span>
              <span className="text-base font-black text-sky-300 font-mono tabular-nums">
                {formatNumber(totalMonthlyKg)}kg
              </span>
            </div>
          </div>
        </div>

        {/* 제출 완료 안내 (방금 입찰하고 돌아온 경우) */}
        {submittedRfqId && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-600/50 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>입찰 제출 완료!</strong> 구매자 화면과 실시간 알림에 즉시 반영되었습니다.
            </span>
          </div>
        )}

        {/* 2. 엑셀 툴바 (필터 탭 + 실시간 검색 + 정렬 + XLSX 다운로드) */}
        <div className="bg-[#1c2026] border border-zinc-800 rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* 좌측 탭 필터 */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: "all", label: `전체 (${totalOpenCount})` },
                { id: "matched", label: "내 배송권역" },
                { id: "unbid", label: `미투찰 (${unbidCount})` },
                { id: "bidded", label: `투찰완료 (${biddedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  filterTab === tab.id
                    ? "bg-emerald-500 text-zinc-950 shadow-xs"
                    : "bg-[#14171c] text-zinc-400 border border-zinc-800 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 우측 검색 + 엑셀 내보내기 + 새로고침 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="매장명 · 권역 · 품목 검색..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#14171c] border border-zinc-700 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRows.length === 0}
              className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>엑셀(.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => void loadData()}
              className="px-2.5 py-1.5 rounded-lg bg-[#14171c] hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
              title="새로고침"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-emerald-400" : ""}`} />
              <span className="hidden sm:inline">새로고침</span>
            </button>
          </div>
        </div>

        {/* 3. 고밀도 엑셀 스프레드시트 그리드 */}
        <div className="bg-[#1c2026] border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-[#252a33] text-zinc-300 border-b border-zinc-700 text-[11px] font-extrabold">
                  <th className="py-2.5 px-2.5 text-center border-r border-zinc-700/70 w-10">
                    #
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                    <button
                      type="button"
                      onClick={() => toggleSort("deadline")}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>상태 / 마감</span>
                      <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                    발주 매장 · 배송 권역
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                    요청 품목 (클릭 시 상세)
                  </th>
                  <th className="py-2.5 px-3 text-right border-r border-zinc-700/70">
                    <button
                      type="button"
                      onClick={() => toggleSort("qty")}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>월 총 물량</span>
                      <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                    배송 요일 · 시간
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                    결제 · 단가유지
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-zinc-700/70">
                    가공 · 샘플
                  </th>
                  <th className="py-2.5 px-3 text-center border-r border-zinc-700/70">
                    <button
                      type="button"
                      onClick={() => toggleSort("bids")}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>입찰 경쟁</span>
                      <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right border-r border-zinc-700/70">
                    내 입찰 현황
                  </th>
                  <th className="py-2.5 px-3 text-center w-24">작업</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-800/90">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="py-14 text-center text-zinc-400">
                      견적 공고 시트를 불러오는 중...
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-14 text-center text-zinc-500">
                      조건에 일치하는 오픈 견적 공고가 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => {
                    const isExpanded = Boolean(expandedIds[row.id]);
                    const firstItem = row.items[0]?.name || "품목 미등록";
                    const extraCount = Math.max(0, row.items.length - 1);

                    return (
                      <Fragment key={row.id}>
                        <tr
                          onClick={() => toggleExpand(row.id)}
                          className={`transition-colors cursor-pointer ${
                            submittedRfqId === row.id
                              ? "bg-emerald-950/35"
                              : isExpanded
                              ? "bg-zinc-800/70"
                              : idx % 2 === 0
                              ? "bg-[#1c2026] hover:bg-zinc-800/50"
                              : "bg-[#181b21] hover:bg-zinc-800/50"
                          }`}
                        >
                          {/* # */}
                          <td className="py-2.5 px-2.5 text-center font-mono text-zinc-500 border-r border-zinc-800/80">
                            {idx + 1}
                          </td>

                          {/* 상태 / 마감 */}
                          <td className="py-2.5 px-3 border-r border-zinc-800/80">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-black text-[11px] font-mono tabular-nums ${
                                  row.daysLeft < 0
                                    ? "bg-zinc-800 text-zinc-400"
                                    : row.daysLeft <= 2
                                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                                    : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    row.daysLeft < 0
                                      ? "bg-zinc-500"
                                      : row.daysLeft <= 2
                                      ? "bg-rose-400 animate-pulse"
                                      : "bg-emerald-400 animate-pulse"
                                  }`}
                                />
                                {row.daysLeft < 0
                                  ? "마감"
                                  : row.daysLeft === 0
                                  ? "D-Day"
                                  : `D-${row.daysLeft}`}
                              </span>
                              <span className="text-[10px] text-zinc-400">
                                {row.daysLeft < 0 ? "종료" : "접수중"}
                              </span>
                            </div>
                          </td>

                          {/* 발주 매장 · 권역 */}
                          <td className="py-2.5 px-3 border-r border-zinc-800/80">
                            <div className="font-extrabold text-white">{row.storeName}</div>
                            <div className="text-[11px] text-zinc-400 max-w-[200px] truncate">
                              {row.region}
                            </div>
                          </td>

                          {/* 요청 품목 요약 */}
                          <td className="py-2.5 px-3 border-r border-zinc-800/80">
                            <div className="flex items-center gap-1.5 text-zinc-200 font-bold">
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              )}
                              <span className="max-w-[180px] truncate">{firstItem}</span>
                              {extraCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-emerald-300 text-[10px] font-extrabold">
                                  외 {extraCount}종
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 월 총 물량 */}
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black text-sky-300 border-r border-zinc-800/80">
                            {formatNumber(row.totalQty)}
                            <span className="text-[10px] text-zinc-400 font-sans ml-0.5">
                              {row.baseUnit}
                            </span>
                          </td>

                          {/* 배송 요일 · 시간 */}
                          <td className="py-2.5 px-3 border-r border-zinc-800/80">
                            <div className="text-zinc-200 font-semibold">{row.deliveryDaysText}</div>
                            <div className="text-[10px] text-zinc-500">{row.deliveryTimeSlot}</div>
                          </td>

                          {/* 결제 · 단가유지 */}
                          <td className="py-2.5 px-3 border-r border-zinc-800/80">
                            <div className="text-zinc-200 font-semibold">{row.paymentTerms}</div>
                            <div className="text-[10px] text-zinc-500">{row.minValidPeriod}</div>
                          </td>

                          {/* 가공 · 샘플 */}
                          <td className="py-2.5 px-3 border-r border-zinc-800/80">
                            <div className="text-zinc-300 max-w-[130px] truncate">
                              {row.processingType}
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              샘플: {row.sampleRequested === true ? "선요청" : "상관없음"}
                            </div>
                          </td>

                          {/* 입찰 경쟁 수 */}
                          <td className="py-2.5 px-3 text-center border-r border-zinc-800/80">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold font-mono tabular-nums ${
                                row.bidCount === 0
                                  ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                  : "bg-zinc-800 text-zinc-200 border border-zinc-700"
                              }`}
                            >
                              <Users className="w-3 h-3" />
                              {row.bidCount}곳
                            </span>
                          </td>

                          {/* 내 입찰 현황 */}
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-zinc-800/80">
                            {row.myBid ? (
                              <div>
                                <span className="text-emerald-400 font-black block">
                                  {row.myBid.monthlyEst > 0
                                    ? formatPrice(row.myBid.monthlyEst)
                                    : `MOQ ${formatPrice(row.myBid.moqAmount)}`}
                                </span>
                                <span className="text-[10px] text-zinc-400 font-sans">
                                  제출완료 ({row.myBid.itemCount}/{row.items.length})
                                </span>
                              </div>
                            ) : (
                              <span className="text-zinc-500 font-sans font-semibold">미투찰</span>
                            )}
                          </td>

                          {/* 액션 버튼 */}
                          <td
                            className="py-2 px-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Link
                              href={`/supplier/rfqs/demo/bid?id=${encodeURIComponent(row.id)}`}
                              className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-[11px] font-black transition ${
                                row.myBid
                                  ? "bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border border-emerald-500/40"
                                  : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-xs"
                              }`}
                            >
                              {row.myBid ? "금액 수정" : "입찰하기"}
                            </Link>
                          </td>
                        </tr>

                        {/* 행 클릭 시 펼쳐지는 품목별 엑셀 하위 시트 */}
                        {isExpanded && (
                          <tr className="bg-[#12151a]">
                            <td colSpan={11} className="px-6 py-3 border-b border-zinc-800">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-black text-emerald-400">
                                    └ [{row.storeName}] 세부 요청 품목 ({row.items.length}종) · 마감일{" "}
                                    {new Date(row.deadline).toLocaleDateString("ko-KR")}
                                  </span>
                                  <Link
                                    href={`/supplier/rfqs/demo/bid?id=${encodeURIComponent(row.id)}`}
                                    className="text-emerald-300 hover:underline font-bold"
                                  >
                                    품목별 단가 입력 화면으로 이동 →
                                  </Link>
                                </div>

                                <div className="overflow-x-auto rounded-lg border border-zinc-800">
                                  <table className="w-full border-collapse text-[11px]">
                                    <thead>
                                      <tr className="bg-[#1d222b] text-zinc-400 border-b border-zinc-800">
                                        <th className="py-1.5 px-3 text-left border-r border-zinc-800">
                                          품목명
                                        </th>
                                        <th className="py-1.5 px-3 text-left border-r border-zinc-800">
                                          브랜드
                                        </th>
                                        <th className="py-1.5 px-3 text-left border-r border-zinc-800">
                                          등급
                                        </th>
                                        <th className="py-1.5 px-3 text-left border-r border-zinc-800">
                                          보관형태
                                        </th>
                                        <th className="py-1.5 px-3 text-right">월 평균 사용량</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-800/70">
                                      {row.items.map((it) => (
                                        <tr key={it.id} className="bg-[#161920]">
                                          <td className="py-1.5 px-3 font-bold text-white border-r border-zinc-800">
                                            {it.name}
                                          </td>
                                          <td className="py-1.5 px-3 text-zinc-300 border-r border-zinc-800">
                                            {it.brand}
                                          </td>
                                          <td className="py-1.5 px-3 text-zinc-300 border-r border-zinc-800">
                                            {it.grade}
                                          </td>
                                          <td className="py-1.5 px-3 text-zinc-300 border-r border-zinc-800">
                                            {it.storageType}
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums font-black text-emerald-400">
                                            {formatNumber(it.qty)} {it.unit}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SupplierRfqsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#14171c] flex items-center justify-center text-sm text-zinc-400">
          오픈 견적 요청 시트를 불러오는 중...
        </div>
      }
    >
      <SupplierRfqsContent />
    </Suspense>
  );
}
