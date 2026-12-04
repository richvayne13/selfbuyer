"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRole } from "@/contexts/RoleContext";
import { createClient } from "@/lib/supabase/client";
import { getUnifiedRfqs } from "@/lib/unified-rfq-store";
import { Bell, Gavel, FileText, ChevronRight, RefreshCw, LogIn } from "lucide-react";

interface AlertItem {
  id: string;
  kind: "BID_RECEIVED" | "PR_OPEN";
  title: string;
  subtitle: string;
  href: string;
  badgeText: string;
  createdAt: string;
}

export function NavbarNotificationBell() {
  const router = useRouter();
  const { currentUser } = useRole();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLDivElement | null>(null);

  const loadAlerts = useCallback(async () => {
    // 미로그인 상태에서는 어떠한 모의/타인 알림도 절대 조회·표시하지 않음
    if (!currentUser) {
      setItems([]);
      return;
    }

    setLoading(true);
    try {
      const next: AlertItem[] = [];
      const seen = new Set<string>();
      const role = currentUser.role;

      // 1. Supabase 실시간 조회 (실제 등록된 데이터만)
      try {
        if (role === "RESTAURANT" || role === "ADMIN") {
          const { data: bids } = await supabase
            .from("bids")
            .select(
              "id, rfq_id, moq_amount, created_at, profiles(company_name), rfqs(title, restaurant_id, profiles(company_name)), bid_items(package_price, package_weight, rfq_items(monthly_qty))"
            )
            .order("created_at", { ascending: false })
            .limit(10);

          for (const b of (bids || []) as any[]) {
            // 구매자는 본인 매장의 구매요청서에 실제로 도착한 입찰만 표시
            if (
              role === "RESTAURANT" &&
              b.rfqs?.restaurant_id &&
              b.rfqs.restaurant_id !== currentUser.id &&
              b.rfqs?.profiles?.company_name !== currentUser.name
            ) {
              continue;
            }

            const supplierName = b.profiles?.company_name || "공급사";
            let monthlyEst = 0;
            for (const bi of b.bid_items || []) {
              const w = Number(bi.package_weight) || 1;
              const p = Number(bi.package_price) || 0;
              const qty = Number(bi.rfq_items?.monthly_qty) || 1;
              monthlyEst += (p / w) * qty;
            }
            const priceLabel =
              monthlyEst > 0
                ? `월 예상 ${Math.round(monthlyEst).toLocaleString()}원`
                : `MOQ ${Number(b.moq_amount || 0).toLocaleString()}원`;

            const key = `bid-${b.id}`;
            if (!seen.has(key)) {
              seen.add(key);
              next.push({
                id: key,
                kind: "BID_RECEIVED",
                title: `${supplierName}에서 ${priceLabel}으로 입찰을 넣었습니다`,
                subtitle: b.rfqs?.title || "내 구매요청서에 새 견적 도착",
                href: `/rfq/live?id=${encodeURIComponent(b.rfq_id)}`,
                badgeText: "입찰 도착",
                createdAt: b.created_at,
              });
            }
          }
        }

        if (role === "SUPPLIER" || role === "ADMIN") {
          const { data: rfqs } = await supabase
            .from("rfqs")
            .select("id, title, region, deadline, created_at, profiles(company_name)")
            .eq("status", "OPEN")
            .order("created_at", { ascending: false })
            .limit(8);

          for (const r of (rfqs || []) as any[]) {
            const dday = Math.ceil(
              (new Date(r.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
            );
            if (dday < 0) continue;
            const storeName = r.profiles?.company_name || "구매자 매장";
            const key = `rfq-${r.id}`;
            if (!seen.has(key)) {
              seen.add(key);
              next.push({
                id: key,
                kind: "PR_OPEN",
                title: `${storeName}의 구매요청서가 등록되었습니다`,
                subtitle: `${r.region || "권역 미지정"} · ${r.title}`,
                href: `/supplier/rfqs/demo/bid?id=${encodeURIComponent(r.id)}`,
                badgeText: dday > 0 ? `견적 접수중 D-${dday}` : "오늘 마감",
                createdAt: r.created_at,
              });
            }
          }
        }
      } catch {
        // Supabase 실패 시 로컬 통합 스토어 폴백
      }

      // 2. 로컬 통합 스토어(UnifiedRfq)의 실제 제출 입찰/PR 병합
      const localRfqs = getUnifiedRfqs();
      for (const rfq of localRfqs) {
        if (role === "RESTAURANT" || role === "ADMIN") {
          const isMine =
            role === "ADMIN" ||
            rfq.restaurant_id === currentUser.id ||
            rfq.profiles.company_name === currentUser.name;
          if (!isMine) continue;

          for (const bid of rfq.bids || []) {
            const key = `bid-${bid.id}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const supName = bid.profiles?.company_name || "공급사";
            let est = 0;
            for (const bi of bid.bid_items || []) {
              const rItem = rfq.rfq_items.find((ri) => ri.id === bi.rfq_item_id);
              const qty = rItem?.monthly_qty || 1;
              const unitPrice = (Number(bi.package_price) || 0) / (Number(bi.package_weight) || 1);
              est += unitPrice * qty;
            }
            const priceLabel =
              est > 0
                ? `월 예상 ${Math.round(est).toLocaleString()}원`
                : `MOQ ${(bid.moq_amount || 0).toLocaleString()}원`;
            next.push({
              id: key,
              kind: "BID_RECEIVED",
              title: `${supName}에서 ${priceLabel}으로 입찰을 넣었습니다`,
              subtitle: rfq.title,
              href: `/rfq/live?id=${encodeURIComponent(rfq.id)}`,
              badgeText: "입찰 도착",
              createdAt: bid.created_at || rfq.created_at,
            });
          }
        }

        if (role === "SUPPLIER" || role === "ADMIN") {
          const key = `rfq-${rfq.id}`;
          if (seen.has(key)) continue;
          const dday = Math.ceil(
            (new Date(rfq.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
          );
          if (dday < 0 || rfq.status !== "OPEN") continue;
          seen.add(key);
          next.push({
            id: key,
            kind: "PR_OPEN",
            title: `${rfq.profiles.company_name}의 구매요청서가 등록되었습니다`,
            subtitle: `${rfq.region} · ${rfq.rfq_items.length}개 품목`,
            href: `/supplier/rfqs/demo/bid?id=${encodeURIComponent(rfq.id)}`,
            badgeText: dday > 0 ? `견적 접수중 D-${dday}` : "오늘 마감",
            createdAt: rfq.created_at,
          });
        }
      }

      next.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setItems(next.slice(0, 10));
    } finally {
      setLoading(false);
    }
  }, [currentUser, supabase]);

  useEffect(() => {
    void loadAlerts();
    if (!currentUser) return;
    const timer = setInterval(() => void loadAlerts(), 15000);
    const onRfqUpdated = () => void loadAlerts();
    window.addEventListener("selfbuyer:rfq_updated", onRfqUpdated);
    return () => {
      clearInterval(timer);
      window.removeEventListener("selfbuyer:rfq_updated", onRfqUpdated);
    };
  }, [currentUser, loadAlerts]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const unreadCount = currentUser
    ? items.filter((it) => !readIds[it.id]).length
    : 0;

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open && currentUser) void loadAlerts();
        }}
        title="알림 확인"
        aria-label="알림 확인"
        className="relative p-2 rounded-xl border border-gray-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-gray-700 hover:text-blue-600 transition-all cursor-pointer flex items-center justify-center"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden z-50 whitespace-normal">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-black">
              <Bell className="w-3.5 h-3.5 text-amber-300" />
              <span>실시간 알림</span>
            </div>
            {currentUser && (
              <button
                type="button"
                onClick={() => void loadAlerts()}
                className="text-[10px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                <span>새로고침</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {!currentUser ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs font-bold text-slate-600">
                  로그인 후 실시간 입찰·견적 알림을 확인하실 수 있습니다.
                </p>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black transition"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>로그인하기</span>
                </Link>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                현재 도착한 새 알림이 없습니다.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setReadIds((prev) => ({ ...prev, [item.id]: true }));
                    setOpen(false);
                    router.push(item.href);
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-blue-50/70 transition flex items-start gap-2.5 cursor-pointer"
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      item.kind === "BID_RECEIVED"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-blue-100 text-blue-700"
                    }`}
                  >
                    {item.kind === "BID_RECEIVED" ? (
                      <Gavel className="w-4 h-4" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                          item.kind === "BID_RECEIVED"
                            ? "bg-emerald-600 text-white"
                            : "bg-blue-600 text-white"
                        }`}
                      >
                        {item.badgeText}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                    <p className="text-xs font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
