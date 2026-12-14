"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRole } from "@/contexts/RoleContext";
import { createClient } from "@/lib/supabase/client";
import { getUnifiedRfqs, UnifiedRfq } from "@/lib/unified-rfq-store";
import {
  BID_MILEAGE_COST,
  MileageLedgerItem,
  chargeSupplierMileage,
  fetchMileageBalance,
  fetchMileageLedger,
  getCachedMileageBalance,
} from "@/lib/mileage-store";
import { formatPrice } from "@/lib/utils";
import {
  User,
  Store,
  Truck,
  ShieldCheck,
  LogOut,
  FileText,
  Gavel,
  FileCheck2,
  Plus,
  ChevronRight,
  RefreshCw,
  MapPin,
  Phone,
  Mail,
  Building2,
  MessageSquare,
  Users,
  Coins,
  PlusCircle,
} from "lucide-react";

interface LiveBidSummary {
  id: string;
  rfqId: string;
  rfqTitle: string;
  buyerName: string;
  supplierName: string;
  monthlyTotal: number;
  moqAmount: number;
  createdAt: string;
}

interface ContractSummary {
  id: string;
  supplierName: string;
  startDate: string;
  endDate: string;
  itemCount: number;
}

export default function MyPage() {
  const router = useRouter();
  const { currentUser, logout } = useRole();
  const supabase = useMemo(() => createClient(), []);

  const [rfqs, setRfqs] = useState<UnifiedRfq[]>([]);
  const [bids, setBids] = useState<LiveBidSummary[]>([]);
  const [contracts, setContracts] = useState<ContractSummary[]>([]);
  const [mileageBalance, setMileageBalance] = useState<number>(0);
  const [mileageLedger, setMileageLedger] = useState<MileageLedgerItem[]>([]);
  const [charging, setCharging] = useState(false);
  const [chargeNotice, setChargeNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMyData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const localRfqs = getUnifiedRfqs();
      const rfqMap = new Map<string, UnifiedRfq>();
      localRfqs.forEach((r) => rfqMap.set(r.id, r));

      const bidList: LiveBidSummary[] = [];
      const seenBidIds = new Set<string>();
      const contractList: ContractSummary[] = [];

      // 1. Supabase 실데이터 조회
      try {
        const [{ data: dbRfqs }, { data: dbBids }, { data: dbContracts }] = await Promise.all([
          supabase
            .from("rfqs")
            .select(
              "*, profiles(company_name, address), rfq_items(id, standard_item_id, item_name, category, base_unit, monthly_qty, standard_items(item_name, base_unit, category))"
            )
            .order("created_at", { ascending: false })
            .limit(20),
          supabase
            .from("bids")
            .select(
              "id, rfq_id, supplier_id, moq_amount, created_at, profiles(company_name), rfqs(title, profiles(company_name)), bid_items(package_price, package_weight, rfq_items(monthly_qty))"
            )
            .order("created_at", { ascending: false })
            .limit(20),
          supabase
            .from("contracts")
            .select("id, start_date, end_date, contract_items, profiles(company_name)")
            .order("created_at", { ascending: false })
            .limit(10),
        ]);

        for (const r of (dbRfqs || []) as any[]) {
          if (!rfqMap.has(r.id)) {
            rfqMap.set(r.id, {
              id: r.id,
              restaurant_id: r.restaurant_id,
              title: r.title,
              region: r.region || "",
              contract_months: r.contract_months || 3,
              delivery_days: r.delivery_days || [],
              payment_terms: r.payment_terms || "상관없음",
              deadline: r.deadline,
              status: r.status || "OPEN",
              created_at: r.created_at,
              quote_accept_period: r.quote_accept_period,
              min_valid_period: r.min_valid_period,
              profiles: {
                company_name: r.profiles?.company_name || "구매자 매장",
                address: r.profiles?.address || r.region,
              },
              rfq_items: (r.rfq_items || []).map((it: any) => ({
                id: it.id,
                rfq_id: r.id,
                standard_item_id: it.standard_item_id || it.id,
                monthly_qty: Number(it.monthly_qty) || 0,
                current_unit_price: null,
                standard_items: {
                  item_name: it.item_name || it.standard_items?.item_name || "식자재",
                  base_unit: it.base_unit || it.standard_items?.base_unit || "kg",
                  category: it.category || it.standard_items?.category || "육류",
                },
              })),
              bids: [],
            });
          }
        }

        for (const b of (dbBids || []) as any[]) {
          if (seenBidIds.has(b.id)) continue;
          seenBidIds.add(b.id);
          let total = 0;
          for (const bi of b.bid_items || []) {
            const unit = (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1);
            total += unit * (Number(bi.rfq_items?.monthly_qty) || 1);
          }
          bidList.push({
            id: b.id,
            rfqId: b.rfq_id,
            rfqTitle: b.rfqs?.title || "구매요청서",
            buyerName: b.rfqs?.profiles?.company_name || "구매자 매장",
            supplierName: b.profiles?.company_name || "공급사",
            monthlyTotal: Math.round(total),
            moqAmount: Number(b.moq_amount) || 0,
            createdAt: b.created_at,
          });
        }

        for (const c of (dbContracts || []) as any[]) {
          contractList.push({
            id: c.id,
            supplierName: c.profiles?.company_name || "계약 공급사",
            startDate: c.start_date || "-",
            endDate: c.end_date || "-",
            itemCount: Array.isArray(c.contract_items) ? c.contract_items.length : 0,
          });
        }
      } catch {
        // 오프라인 시 로컬 통합 스토어 사용
      }

      // 2. 로컬 통합 스토어 입찰 병합
      for (const r of localRfqs) {
        for (const lb of r.bids || []) {
          if (seenBidIds.has(lb.id)) continue;
          seenBidIds.add(lb.id);
          let total = 0;
          for (const bi of lb.bid_items || []) {
            const rItem = r.rfq_items.find((ri) => ri.id === bi.rfq_item_id);
            const unit = (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1);
            total += unit * (rItem?.monthly_qty || 1);
          }
          bidList.push({
            id: lb.id,
            rfqId: r.id,
            rfqTitle: r.title,
            buyerName: r.profiles.company_name,
            supplierName: lb.profiles?.company_name || "공급사",
            monthlyTotal: Math.round(total),
            moqAmount: Number(lb.moq_amount) || 0,
            createdAt: lb.created_at,
          });
        }
      }

      const mergedRfqs = Array.from(rfqMap.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      bidList.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      setRfqs(mergedRfqs);
      setBids(bidList);
      setContracts(contractList);

      if (currentUser.role === "SUPPLIER") {
        setMileageBalance(getCachedMileageBalance(currentUser.id));
        const [bal, ledger] = await Promise.all([
          fetchMileageBalance(currentUser.id),
          fetchMileageLedger(currentUser.id),
        ]);
        setMileageBalance(bal);
        setMileageLedger(ledger);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, supabase]);

  useEffect(() => {
    void loadMyData();
    const onMileageUpdated = () => {
      if (currentUser?.role === "SUPPLIER") {
        void Promise.all([
          fetchMileageBalance(currentUser.id),
          fetchMileageLedger(currentUser.id),
        ]).then(([bal, ledger]) => {
          setMileageBalance(bal);
          setMileageLedger(ledger);
        });
      }
    };
    window.addEventListener("selfbuyer:mileage_updated", onMileageUpdated);
    return () => window.removeEventListener("selfbuyer:mileage_updated", onMileageUpdated);
  }, [currentUser, loadMyData]);

  const handleChargeMileage = async (amount: number) => {
    if (!currentUser || charging) return;
    setCharging(true);
    setChargeNotice(null);
    try {
      const res = await chargeSupplierMileage({
        userId: currentUser.id,
        amount,
      });
      setMileageBalance(res.balanceAfter);
      const ledger = await fetchMileageLedger(currentUser.id);
      setMileageLedger(ledger);
      setChargeNotice(`셀프캐시 ${amount.toLocaleString()}원 충전 완료 (잔액 ${res.balanceAfter.toLocaleString()}원)`);
    } finally {
      setCharging(false);
    }
  };

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  if (!currentUser) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4 bg-slate-50">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 max-w-sm w-full text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto text-blue-600">
            <User className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black text-slate-900">로그인이 필요합니다</h2>
          <p className="text-xs text-slate-500">
            로그인 후 내 정보와 진행 중인 견적·입찰 현황을 확인하세요.
          </p>
          <div className="pt-1 space-y-2">
            <Link
              href="/login"
              className="w-full block py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs transition"
            >
              로그인
            </Link>
            <Link
              href="/buyer"
              className="w-full block py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition"
            >
              회원가입
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const roleLabel =
    currentUser.role === "RESTAURANT"
      ? "구매자"
      : currentUser.role === "SUPPLIER"
      ? "판매자"
      : "관리자";

  const openRfqs = rfqs.filter((r) => r.status === "OPEN");

  return (
    <div className="min-h-[82vh] bg-slate-50/70 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* 1. 내 계정 핵심 정보 */}
        <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  currentUser.role === "RESTAURANT"
                    ? "bg-blue-600 text-white"
                    : currentUser.role === "SUPPLIER"
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-900 text-white"
                }`}
              >
                {currentUser.role === "RESTAURANT" && <Store className="w-6 h-6" />}
                {currentUser.role === "SUPPLIER" && <Truck className="w-6 h-6" />}
                {currentUser.role === "ADMIN" && <ShieldCheck className="w-6 h-6" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black text-slate-900">{currentUser.name}</h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-100 text-slate-700">
                    {roleLabel}
                  </span>
                </div>
                {currentUser.representative && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    대표자: {currentUser.representative}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadMyData()}
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer transition"
                title="새로고침"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-blue-600" : ""}`} />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-xs font-bold text-rose-600 flex items-center gap-1.5 cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>로그아웃</span>
              </button>
            </div>
          </div>

          {/* 핵심 정보 4칸 그리드 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 space-y-0.5">
              <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                <Mail className="w-3 h-3" /> 이메일
              </span>
              <p className="font-bold text-slate-800 truncate">{currentUser.email}</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 space-y-0.5">
              <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                <Phone className="w-3 h-3" /> 연락처
              </span>
              <p className="font-bold text-slate-800">{currentUser.phone || "미등록"}</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 space-y-0.5">
              <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                <Building2 className="w-3 h-3" /> 사업자번호
              </span>
              <p className="font-bold text-slate-800 font-mono">
                {currentUser.businessNumber || "미등록"}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 space-y-0.5">
              <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                <MapPin className="w-3 h-3" /> 주소 · 권역
              </span>
              <p className="font-bold text-slate-800 truncate">
                {currentUser.address || currentUser.regions?.join(", ") || "미등록"}
              </p>
            </div>
          </div>
        </section>

        {/* 2. 역할별 핵심 요약 KPI (3칸) */}
        {currentUser.role === "RESTAURANT" && (
          <>
            <section className="grid grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-1">
                <span className="text-[11px] font-bold text-slate-500">진행 중 요청서</span>
                <p className="text-2xl font-black text-blue-600">{openRfqs.length}건</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-1">
                <span className="text-[11px] font-bold text-slate-500">도착한 입찰</span>
                <p className="text-2xl font-black text-emerald-600">{bids.length}건</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-1">
                <span className="text-[11px] font-bold text-slate-500">체결 계약</span>
                <p className="text-2xl font-black text-slate-900">{contracts.length}건</p>
              </div>
            </section>

            {/* 진행 중인 구매요청서 */}
            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>내 구매요청서</span>
                </h2>
                <Link
                  href="/buyer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>새 요청서</span>
                </Link>
              </div>

              {rfqs.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  등록된 구매요청서가 없습니다.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {rfqs.map((r) => {
                    const daysLeft = Math.ceil(
                      (new Date(r.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                    );
                    const totalQty = (r.rfq_items || []).reduce(
                      (acc, it) => acc + (Number(it.monthly_qty) || 0),
                      0
                    );
                    const unit = r.rfq_items?.[0]?.standard_items?.base_unit || "kg";
                    const relatedBids = bids.filter((b) => b.rfqId === r.id);

                    return (
                      <Link
                        key={r.id}
                        href={`/rfq/live?id=${encodeURIComponent(r.id)}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 hover:bg-blue-50/40 transition"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                daysLeft >= 0
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {daysLeft > 0
                                ? `견적 접수중 D-${daysLeft}`
                                : daysLeft === 0
                                ? "오늘 마감"
                                : "접수 마감"}
                            </span>
                            <span className="text-[11px] font-bold text-blue-600">
                              입찰 {relatedBids.length}건
                            </span>
                          </div>
                          <p className="text-sm font-black text-slate-900 truncate">{r.title}</p>
                          <p className="text-xs text-slate-500">
                            {r.rfq_items.length}개 품목 · 월 총 {totalQty.toLocaleString()}
                            {unit} · {r.payment_terms}
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-1 text-xs font-black text-blue-600 shrink-0">
                          <span>입찰 현황</span>
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 도착한 입찰 견적 */}
            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-emerald-600" />
                  <span>도착한 입찰 내역</span>
                </h2>
              </div>

              {bids.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  아직 도착한 공급사 입찰이 없습니다.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {bids.map((b) => (
                    <Link
                      key={b.id}
                      href={`/rfq/live?id=${encodeURIComponent(b.rfqId)}`}
                      className="flex items-center justify-between gap-3 px-6 py-4 hover:bg-emerald-50/40 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900">{b.supplierName}</p>
                        <p className="text-xs text-slate-500 truncate">{b.rfqTitle}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-emerald-700 font-mono">
                          {b.monthlyTotal > 0
                            ? `월 ${formatPrice(b.monthlyTotal)}`
                            : `MOQ ${formatPrice(b.moqAmount)}`}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          MOQ {b.moqAmount.toLocaleString()}원
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* 계약 및 정산 */}
            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-indigo-600" />
                  <span>계약 · 단가 관리</span>
                </h2>
              </div>
              {contracts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  체결된 계약이 없습니다. 입찰 견적을 비교하고 거래처를 확정해 보세요.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {contracts.map((c) => (
                    <Link
                      key={c.id}
                      href={`/contracts/${c.id}/audit`}
                      className="flex items-center justify-between px-6 py-4 hover:bg-slate-50 transition"
                    >
                      <div>
                        <p className="text-sm font-black text-slate-900">{c.supplierName}</p>
                        <p className="text-xs text-slate-500">
                          {c.startDate} ~ {c.endDate} · {c.itemCount}개 품목
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* 판매자(유통사) 핵심 마이페이지 */}
        {currentUser.role === "SUPPLIER" && (
          <>
            {/* 핵심 요약 3칸: 보유 셀프캐시 · 제출한 입찰 · 접수 중 공고 */}
            <section className="grid grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border-2 border-amber-300 p-4 text-center space-y-1 shadow-xs">
                <span className="text-[11px] font-bold text-amber-700 flex items-center justify-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-500" />
                  보유 셀프캐시
                </span>
                <p className="text-xl sm:text-2xl font-black text-amber-600 font-mono tabular-nums">
                  {mileageBalance.toLocaleString()}원
                </p>
                <span className="text-[10px] text-slate-400 block">
                  입찰 {Math.floor(mileageBalance / BID_MILEAGE_COST)}건 가능
                </span>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-1">
                <span className="text-[11px] font-bold text-slate-500">제출한 입찰</span>
                <p className="text-xl sm:text-2xl font-black text-emerald-600">{bids.length}건</p>
                <span className="text-[10px] text-slate-400 block">건당 1,000원 차감</span>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-1">
                <span className="text-[11px] font-bold text-slate-500">접수 중 공고</span>
                <p className="text-xl sm:text-2xl font-black text-blue-600">{openRfqs.length}건</p>
                <span className="text-[10px] text-slate-400 block">실시간 오픈</span>
              </div>
            </section>

            {/* 셀프캐시 관리 (충전 + 차감/충전 내역) */}
            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Coins className="w-4 h-4 text-amber-500" />
                    <span>셀프캐시 관리 (입찰 1건당 {BID_MILEAGE_COST.toLocaleString()}원 차감)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    신규 입찰 제출 시 셀프캐시 1,000원이 자동 차감되며, 기존 입찰 수정은 무료입니다.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[10000, 30000, 50000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={charging}
                      onClick={() => void handleChargeMileage(amt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[11px] font-black transition cursor-pointer disabled:opacity-50"
                    >
                      <PlusCircle className="w-3 h-3 text-amber-600" />
                      <span>+{amt / 10000}만원</span>
                    </button>
                  ))}
                </div>
              </div>

              {chargeNotice && (
                <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-100 text-xs font-bold text-emerald-700">
                  ✓ {chargeNotice}
                </div>
              )}

              {mileageLedger.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  아직 셀프캐시 변동 내역이 없습니다. (기본 지급 10,000원 보유 중)
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {mileageLedger.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 px-6 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{tx.description}</p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(tx.createdAt).toLocaleString("ko-KR")}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <p
                          className={`font-black ${
                            tx.amount < 0 ? "text-rose-600" : "text-emerald-600"
                          }`}
                        >
                          {tx.amount > 0 ? "+" : ""}
                          {tx.amount.toLocaleString()}원
                        </p>
                        <p className="text-[11px] text-slate-400">
                          잔액 {tx.balanceAfter.toLocaleString()}원
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-emerald-600" />
                  <span>내 입찰 제출 내역</span>
                </h2>
                <Link
                  href="/supplier/rfqs"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition"
                >
                  <span>입찰 공고 보기</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {bids.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  아직 제출한 입찰이 없습니다. 접수 중인 공고에 견적을 제안해 보세요.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {bids.map((b) => (
                    <Link
                      key={b.id}
                      href={`/supplier/rfqs/demo/bid?id=${encodeURIComponent(b.rfqId)}`}
                      className="flex items-center justify-between gap-3 px-6 py-4 hover:bg-emerald-50/40 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900">{b.buyerName}</p>
                        <p className="text-xs text-slate-500 truncate">{b.rfqTitle}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-emerald-700 font-mono">
                          {b.monthlyTotal > 0
                            ? `월 ${formatPrice(b.monthlyTotal)}`
                            : `MOQ ${formatPrice(b.moqAmount)}`}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {b.createdAt.split("T")[0]}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* 관리자 핵심 마이페이지 */}
        {currentUser.role === "ADMIN" && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Link
              href="/admin/members"
              className="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-5 space-y-2 shadow-xs transition"
            >
              <Users className="w-6 h-6 text-blue-600" />
              <h3 className="text-sm font-black text-slate-900">회원 백데이터</h3>
              <p className="text-xs text-slate-500">가입 구매자 · 판매자 조회 및 엑셀 내보내기</p>
            </Link>
            <Link
              href="/admin/rfqs"
              className="bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 p-5 space-y-2 shadow-xs transition"
            >
              <FileText className="w-6 h-6 text-emerald-600" />
              <h3 className="text-sm font-black text-slate-900">구매요청서 관제</h3>
              <p className="text-xs text-slate-500">진행 중 공고 {openRfqs.length}건 · 입찰 {bids.length}건</p>
            </Link>
            <Link
              href="/admin/inquiries"
              className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 p-5 space-y-2 shadow-xs transition"
            >
              <MessageSquare className="w-6 h-6 text-indigo-600" />
              <h3 className="text-sm font-black text-slate-900">1:1 고객 문의</h3>
              <p className="text-xs text-slate-500">실시간 문의 확인 및 답변 발송</p>
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
