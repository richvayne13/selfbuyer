"use client";

import { createClient } from "@/lib/supabase/client";

export const BID_MILEAGE_COST = 1000; // 입찰 1건당 1,000원(P) 차감
export const INITIAL_SUPPLIER_MILEAGE = 10000; // 신규 판매자 기본 10,000P (10건 입찰 체험)

export type MileageTxType = "BID_DEDUCT" | "CHARGE" | "BONUS" | "REFUND";

export interface MileageLedgerItem {
  id: string;
  userId: string;
  amount: number; // 차감은 음수(-1000), 충전은 양수(+10000)
  balanceAfter: number;
  txType: MileageTxType;
  rfqId?: string;
  description: string;
  createdAt: string;
}

const BALANCE_KEY = "selfbuyer_mileage_balances_v1";
const LEDGER_KEY = "selfbuyer_mileage_ledger_v1";

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function readLocalBalances(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(BALANCE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeLocalBalance(userId: string, balance: number) {
  if (typeof window === "undefined") return;
  const map = readLocalBalances();
  map[userId] = balance;
  localStorage.setItem(BALANCE_KEY, JSON.stringify(map));
  window.dispatchEvent(new CustomEvent("selfbuyer:mileage_updated", { detail: { userId, balance } }));
}

function readLocalLedger(userId: string): MileageLedgerItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    const all: MileageLedgerItem[] = raw ? JSON.parse(raw) : [];
    return all.filter((item) => item.userId === userId);
  } catch {
    return [];
  }
}

function appendLocalLedger(entry: MileageLedgerItem) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    const all: MileageLedgerItem[] = raw ? JSON.parse(raw) : [];
    const next = [entry, ...all].slice(0, 100);
    localStorage.setItem(LEDGER_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getCachedMileageBalance(userId: string): number {
  const map = readLocalBalances();
  if (typeof map[userId] === "number") return map[userId];
  return INITIAL_SUPPLIER_MILEAGE;
}

/**
 * Supabase + 로컬 스토리지 통합 마일리지 잔액 조회
 */
export async function fetchMileageBalance(userId: string): Promise<number> {
  if (!userId) return 0;
  const localMap = readLocalBalances();
  const hasLocal = typeof localMap[userId] === "number";

  if (isUuid(userId)) {
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("profiles")
        .select("mileage_balance")
        .eq("id", userId)
        .single();

      if (data && typeof data.mileage_balance === "number") {
        writeLocalBalance(userId, data.mileage_balance);
        return data.mileage_balance;
      }
    } catch {
      // fallback to local
    }
  }

  if (hasLocal) return localMap[userId];
  writeLocalBalance(userId, INITIAL_SUPPLIER_MILEAGE);
  return INITIAL_SUPPLIER_MILEAGE;
}

/**
 * 마일리지 차감/충전 원장 내역 조회
 */
export async function fetchMileageLedger(userId: string): Promise<MileageLedgerItem[]> {
  if (!userId) return [];
  const localItems = readLocalLedger(userId);

  if (isUuid(userId)) {
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("mileage_ledger")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);

      if (Array.isArray(data) && data.length > 0) {
        const dbItems: MileageLedgerItem[] = data.map((row: any) => ({
          id: row.id,
          userId: row.user_id,
          amount: Number(row.amount) || 0,
          balanceAfter: Number(row.balance_after) || 0,
          txType: row.tx_type as MileageTxType,
          rfqId: row.rfq_id || undefined,
          description: row.description || "",
          createdAt: row.created_at,
        }));
        // DB 항목 + 아직 동기화 안 된 로컬 항목 병합
        const seen = new Set(dbItems.map((d) => d.id));
        const merged = [...dbItems, ...localItems.filter((l) => !seen.has(l.id))];
        merged.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        return merged;
      }
    } catch {
      // fallback
    }
  }

  return localItems;
}

/**
 * 판매자 입찰 제출 시 마일리지 1,000원(P) 차감 (기존 입찰 수정은 중복 차감 X)
 */
export async function deductMileageForBid(params: {
  userId: string;
  rfqId: string;
  storeName: string;
  isEdit?: boolean;
}): Promise<{
  success: boolean;
  deducted: number;
  balanceAfter: number;
  error?: string;
}> {
  const { userId, rfqId, storeName, isEdit } = params;
  const currentBalance = await fetchMileageBalance(userId);

  if (isEdit) {
    return {
      success: true,
      deducted: 0,
      balanceAfter: currentBalance,
    };
  }

  if (currentBalance < BID_MILEAGE_COST) {
    return {
      success: false,
      deducted: 0,
      balanceAfter: currentBalance,
      error: `보유 셀프캐시가 부족합니다. (필요: ${BID_MILEAGE_COST.toLocaleString()}원 / 현재 잔액: ${currentBalance.toLocaleString()}원)`,
    };
  }

  const nextBalance = currentBalance - BID_MILEAGE_COST;
  const description = `[${storeName}] 견적 입찰 1건 제출 (셀프캐시 차감)`;
  const now = new Date().toISOString();

  writeLocalBalance(userId, nextBalance);
  appendLocalLedger({
    id: `ml-${Date.now()}`,
    userId,
    amount: -BID_MILEAGE_COST,
    balanceAfter: nextBalance,
    txType: "BID_DEDUCT",
    rfqId,
    description,
    createdAt: now,
  });

  if (isUuid(userId)) {
    try {
      const supabase = createClient();
      await Promise.all([
        supabase
          .from("profiles")
          .update({ mileage_balance: nextBalance })
          .eq("id", userId),
        supabase.from("mileage_ledger").insert({
          user_id: userId,
          amount: -BID_MILEAGE_COST,
          balance_after: nextBalance,
          tx_type: "BID_DEDUCT",
          rfq_id: rfqId,
          description,
        }),
      ]);
    } catch {
      // 로컬 원장 유지
    }
  }

  return {
    success: true,
    deducted: BID_MILEAGE_COST,
    balanceAfter: nextBalance,
  };
}

/**
 * 판매자 마일리지 충전
 */
export async function chargeSupplierMileage(params: {
  userId: string;
  amount: number;
  description?: string;
}): Promise<{ success: boolean; balanceAfter: number }> {
  const { userId, amount } = params;
  const add = Math.max(1000, Math.round(amount));
  const currentBalance = await fetchMileageBalance(userId);
  const nextBalance = currentBalance + add;
  const description = params.description || `셀프캐시 ${add.toLocaleString()}원 충전`;
  const now = new Date().toISOString();

  writeLocalBalance(userId, nextBalance);
  appendLocalLedger({
    id: `ml-chg-${Date.now()}`,
    userId,
    amount: add,
    balanceAfter: nextBalance,
    txType: "CHARGE",
    description,
    createdAt: now,
  });

  if (isUuid(userId)) {
    try {
      const supabase = createClient();
      await Promise.all([
        supabase
          .from("profiles")
          .update({ mileage_balance: nextBalance })
          .eq("id", userId),
        supabase.from("mileage_ledger").insert({
          user_id: userId,
          amount: add,
          balance_after: nextBalance,
          tx_type: "CHARGE",
          description,
        }),
      ]);
    } catch {
      // 로컬 원장 유지
    }
  }

  return { success: true, balanceAfter: nextBalance };
}
