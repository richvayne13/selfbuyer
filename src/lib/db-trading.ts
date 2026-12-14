"use client";

import { createClient } from "@/lib/supabase/client";
import {
  UnifiedBid,
  UnifiedBidItem,
  UnifiedRfq,
  UnifiedRfqItem,
  createUnifiedRfq,
  submitUnifiedBid,
  syncDbRfqsToCache,
} from "@/lib/unified-rfq-store";

export function isUuid(value?: string | null): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

export const DEMO_BUYER_PROFILE_ID = "b0000000-0000-0000-0000-000000000001";
export const DEMO_SUPPLIER_PROFILE_ID = "c0000000-0000-0000-0000-000000000001";

/**
 * 거래 테이블(rfqs, bids, supplier_catalogs)의 FK(profiles.id)를 보장합니다.
 */
export async function resolveTradingProfileId(
  user: {
    id?: string;
    name?: string;
    role?: string;
    businessNumber?: string;
    address?: string;
  } | null,
  expectedRole: "RESTAURANT" | "SUPPLIER"
): Promise<string> {
  const fallbackId =
    expectedRole === "SUPPLIER" ? DEMO_SUPPLIER_PROFILE_ID : DEMO_BUYER_PROFILE_ID;
  if (!user?.id || !isUuid(user.id)) {
    return fallbackId;
  }

  try {
    const supabase = createClient();
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (existing?.id) return existing.id;

    // auth.users에는 있으나 profiles 행이 누락된 경우 자동 생성 시도
    const { data: inserted, error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          role: expectedRole,
          company_name: user.name || (expectedRole === "SUPPLIER" ? "공급사" : "구매자 매장"),
          business_number: user.businessNumber || null,
          address: user.address || null,
        },
        { onConflict: "id" }
      )
      .select("id")
      .maybeSingle();

    if (!error && inserted?.id) {
      return inserted.id;
    }
  } catch {
    // fallback below
  }

  return fallbackId;
}

export function normalizeRfqItemFromDb(it: any, rfqId: string): UnifiedRfqItem {
  const std = it.standard_items;
  const itemName = it.item_name || std?.item_name || "식자재";
  const baseUnit = it.base_unit || std?.base_unit || "kg";
  const category = it.category || std?.category || "육류";
  const spec =
    it.spec ||
    std?.spec ||
    [it.brand, it.grade, it.storage_type]
      .filter((v) => v && v !== "상관없음")
      .join(" / ") ||
    "상관없음";

  return {
    id: it.id,
    rfq_id: it.rfq_id || rfqId,
    standard_item_id: it.standard_item_id || it.id,
    monthly_qty: Number(it.monthly_qty) || 0,
    current_unit_price:
      it.current_unit_price !== null && it.current_unit_price !== undefined
        ? Number(it.current_unit_price)
        : null,
    brand: it.brand || "상관없음",
    grade: it.grade || "상관없음",
    storage_type: it.storage_type || "상관없음",
    standard_items: {
      item_name: itemName,
      base_unit: baseUnit,
      category,
      spec,
    },
  };
}

export function normalizeRfqFromDb(r: any): UnifiedRfq {
  const rfqItems: UnifiedRfqItem[] = (r.rfq_items || []).map((it: any) =>
    normalizeRfqItemFromDb(it, r.id)
  );

  const bids: UnifiedBid[] = (r.bids || []).map((b: any) => ({
    id: b.id,
    rfq_id: b.rfq_id || r.id,
    supplier_id: b.supplier_id,
    status: b.status || "SUBMITTED",
    moq_amount: Number(b.moq_amount) || 0,
    price_lock_type: b.price_lock_type === "INDEXED" ? "INDEXED" : "FIXED",
    created_at: b.created_at || new Date().toISOString(),
    profiles: {
      company_name: b.profiles?.company_name || "공급사",
      address: b.profiles?.address || "",
      business_number: b.profiles?.business_number || "",
      rating: b.profiles?.trust_score ? Number(b.profiles.trust_score) : undefined,
    },
    bid_items: (b.bid_items || []).map((bi: any): UnifiedBidItem => ({
      id: bi.id,
      bid_id: bi.bid_id || b.id,
      rfq_item_id: bi.rfq_item_id,
      package_weight: Number(bi.package_weight) || 1,
      package_price: Number(bi.package_price) || 0,
    })),
  }));

  const fallbackCompany =
    r.profiles?.company_name ||
    (typeof r.title === "string" && r.title.includes("의 구매요청서")
      ? r.title.split("의 구매요청서")[0]
      : "구매자 매장");

  return {
    id: r.id,
    restaurant_id: r.restaurant_id,
    title: r.title,
    region: r.region || "",
    contract_months: Number(r.contract_months) || 3,
    delivery_days: Array.isArray(r.delivery_days) ? r.delivery_days : [],
    payment_terms: r.payment_terms || "상관없음",
    deadline: r.deadline,
    status: (r.status || "OPEN") as "OPEN" | "CLOSED" | "CONTRACTED",
    created_at: r.created_at,
    quote_accept_period: r.quote_accept_period || undefined,
    min_valid_period: r.min_valid_period || undefined,
    delivery_time_slot: r.delivery_time_slot || undefined,
    origin_preference: r.origin_preference || undefined,
    processing_type: r.processing_type || undefined,
    sample_requested: Boolean(r.sample_requested),
    special_note: r.special_note || undefined,
    profiles: {
      company_name: fallbackCompany,
      address: r.profiles?.address || r.region || "",
      business_number: r.profiles?.business_number || "",
    },
    rfq_items: rfqItems,
    bids,
    contracts: Array.isArray(r.contracts) ? r.contracts : [],
  };
}

function matchStandardItemId(
  itemName: string,
  stdItems: Array<{ id: string; item_name: string }>
): string | null {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");
  const target = norm(itemName);
  if (!target) return null;

  const exact = stdItems.find((s) => norm(s.item_name) === target);
  if (exact) return exact.id;

  const partial = stdItems.find(
    (s) => norm(s.item_name).includes(target) || target.includes(norm(s.item_name))
  );
  return partial ? partial.id : null;
}

/**
 * 구매요청서(rfqs) + 요청 품목(rfq_items)을 Supabase DB에 원자적으로 저장합니다.
 */
export async function saveRfqToDatabase(params: {
  user: {
    id?: string;
    name?: string;
    role?: string;
    businessNumber?: string;
    address?: string;
    phone?: string;
    representative?: string;
  } | null;
  rfqInput: {
    title: string;
    region: string;
    contract_months: number;
    delivery_days: string[];
    payment_terms: string;
    deadline: string;
    quote_accept_period?: string;
    min_valid_period?: string;
    delivery_time_slot?: string;
    origin_preference?: string;
    processing_type?: string;
    sample_requested?: boolean;
    special_note?: string;
  };
  restaurantProfile: {
    company_name: string;
    address?: string;
    business_number?: string;
    representative?: string;
    phone?: string;
  };
  items: Array<{
    standard_item_id?: string;
    item_name: string;
    category?: string;
    spec?: string;
    base_unit?: string;
    brand?: string;
    grade?: string;
    storage_type?: string;
    monthly_qty: number;
    current_unit_price: number | null;
  }>;
}): Promise<{ rfq: UnifiedRfq; savedToDb: boolean; dbError?: string }> {
  const supabase = createClient();
  const restaurantUuid = await resolveTradingProfileId(params.user, "RESTAURANT");

  try {
    // 1. 표준 품목 목록 조회 (자동 매칭용)
    const { data: stdList } = await supabase
      .from("standard_items")
      .select("id, item_name");
    const stdItems = (stdList || []) as Array<{ id: string; item_name: string }>;

    // 2. rfqs 테이블 INSERT
    const { data: insertedRfq, error: rfqErr } = await supabase
      .from("rfqs")
      .insert({
        restaurant_id: restaurantUuid,
        title: params.rfqInput.title,
        region: params.rfqInput.region,
        contract_months: Math.min(12, Math.max(1, params.rfqInput.contract_months || 3)),
        delivery_days: params.rfqInput.delivery_days,
        payment_terms: params.rfqInput.payment_terms || "상관없음",
        deadline: params.rfqInput.deadline,
        status: "OPEN",
        quote_accept_period: params.rfqInput.quote_accept_period || null,
        min_valid_period: params.rfqInput.min_valid_period || null,
        delivery_time_slot: params.rfqInput.delivery_time_slot || null,
        origin_preference: params.rfqInput.origin_preference || null,
        processing_type: params.rfqInput.processing_type || null,
        sample_requested: Boolean(params.rfqInput.sample_requested),
        special_note: params.rfqInput.special_note || null,
      })
      .select("*")
      .single();

    if (rfqErr || !insertedRfq) {
      throw new Error(rfqErr?.message || "rfqs 저장 실패");
    }

    // 3. rfq_items 테이블 INSERT (실제 품목 전부 DB 저장)
    const itemPayloads = params.items.map((it) => {
      const resolvedStdId = isUuid(it.standard_item_id)
        ? it.standard_item_id!
        : matchStandardItemId(it.item_name, stdItems);
      const specText =
        it.spec ||
        [it.brand, it.grade, it.storage_type]
          .filter((v) => v && v !== "상관없음")
          .join(" / ") ||
        "상관없음";

      return {
        rfq_id: insertedRfq.id,
        standard_item_id: resolvedStdId,
        item_name: it.item_name,
        category: it.category || "육류",
        spec: specText,
        base_unit: it.base_unit || "kg",
        brand: it.brand || "상관없음",
        grade: it.grade || "상관없음",
        storage_type: it.storage_type || "상관없음",
        monthly_qty: Math.max(1, Number(it.monthly_qty) || 1),
        current_unit_price:
          it.current_unit_price !== null && it.current_unit_price !== undefined
            ? Number(it.current_unit_price)
            : null,
      };
    });

    const { data: insertedItems, error: itemsErr } = await supabase
      .from("rfq_items")
      .insert(itemPayloads)
      .select("*, standard_items(*)");

    if (itemsErr) {
      throw new Error(itemsErr.message || "rfq_items 저장 실패");
    }

    const normalized = normalizeRfqFromDb({
      ...insertedRfq,
      profiles: params.restaurantProfile,
      rfq_items: insertedItems || [],
      bids: [],
      contracts: [],
    });

    syncDbRfqsToCache([normalized], false);
    return { rfq: normalized, savedToDb: true };
  } catch (err: any) {
    // 오프라인/예외 시 로컬 스토어 폴백 + 에러 메시지 함께 반환
    const localFallback = createUnifiedRfq(
      {
        ...params.rfqInput,
        restaurant_id: restaurantUuid,
      },
      params.restaurantProfile,
      params.items.map((it, idx) => ({
        ...it,
        standard_item_id: it.standard_item_id || `std-${idx}`,
      }))
    );
    return {
      rfq: localFallback,
      savedToDb: false,
      dbError: err?.message || "DB 저장 중 오류가 발생했습니다.",
    };
  }
}

/**
 * Supabase DB에서 전체 RFQ 목록(+품목·입찰·계약)을 조회해 통합 규격으로 반환합니다.
 */
export async function fetchAllRfqsFromDatabase(options?: {
  status?: "OPEN" | "CLOSED" | "CONTRACTED";
  restaurantId?: string;
}): Promise<UnifiedRfq[]> {
  const supabase = createClient();
  let query = supabase
    .from("rfqs")
    .select(
      "*, profiles(company_name, address, business_number), rfq_items(*, standard_items(*)), bids(*, profiles(company_name, address, business_number, trust_score), bid_items(*)), contracts(id, supplier_id, start_date, end_date, contract_items, profiles(company_name))"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (options?.status) {
    query = query.eq("status", options.status);
  }
  if (options?.restaurantId && isUuid(options.restaurantId)) {
    query = query.eq("restaurant_id", options.restaurantId);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  const list = ((data || []) as any[]).map(normalizeRfqFromDb);
  if (!options?.status && !options?.restaurantId) {
    syncDbRfqsToCache(list, true);
  }
  return list;
}

/**
 * 단건 RFQ 조회 (demo / 1 별칭은 실제 DB 최신 공고로 매핑)
 */
export async function fetchRfqByIdFromDatabase(
  rawId: string
): Promise<UnifiedRfq | null> {
  const supabase = createClient();
  const selectQuery =
    "*, profiles(company_name, address, business_number), rfq_items(*, standard_items(*)), bids(*, profiles(company_name, address, business_number, trust_score), bid_items(*)), contracts(id, supplier_id, start_date, end_date, contract_items, profiles(company_name))";

  if (rawId === "demo" || rawId === "1") {
    const { data: list } = await supabase
      .from("rfqs")
      .select(selectQuery)
      .order("created_at", { ascending: false })
      .limit(1);
    if (list && list[0]) {
      return normalizeRfqFromDb(list[0]);
    }
    return null;
  }

  if (!isUuid(rawId)) return null;

  const { data, error } = await supabase
    .from("rfqs")
    .select(selectQuery)
    .eq("id", rawId)
    .maybeSingle();

  if (error || !data) return null;
  return normalizeRfqFromDb(data);
}

/**
 * 공급사 입찰(bids + bid_items)을 Supabase DB에 저장/수정합니다.
 */
export async function submitBidToDatabase(params: {
  rfqId: string;
  supplierUser: {
    id: string;
    name: string;
    role?: string;
    businessNumber?: string;
    phone?: string;
    description?: string;
    address?: string;
  };
  moq_amount: number;
  price_lock_type: "FIXED" | "INDEXED";
  items: Array<{
    rfq_item_id: string;
    package_weight: number;
    package_price: number;
  }>;
}): Promise<{ success: boolean; bidId?: string; savedToDb: boolean; error?: string }> {
  const supabase = createClient();
  const supplierUuid = await resolveTradingProfileId(params.supplierUser, "SUPPLIER");

  if (!isUuid(params.rfqId)) {
    const localRes = submitUnifiedBid(
      params.rfqId,
      {
        id: supplierUuid,
        name: params.supplierUser.name,
        businessNumber: params.supplierUser.businessNumber,
        phone: params.supplierUser.phone,
        description: params.supplierUser.description,
      },
      {
        moq_amount: params.moq_amount,
        price_lock_type: params.price_lock_type,
        items: params.items,
      }
    );
    return { ...localRes, savedToDb: false };
  }

  const { data: savedBid, error: bidErr } = await supabase
    .from("bids")
    .upsert(
      {
        rfq_id: params.rfqId,
        supplier_id: supplierUuid,
        moq_amount: Math.max(0, Number(params.moq_amount) || 0),
        price_lock_type: params.price_lock_type,
        status: "SUBMITTED",
      },
      { onConflict: "rfq_id,supplier_id" }
    )
    .select("*")
    .single();

  if (bidErr || !savedBid) {
    return {
      success: false,
      savedToDb: false,
      error: bidErr?.message || "입찰 저장에 실패했습니다.",
    };
  }

  const { error: delErr } = await supabase
    .from("bid_items")
    .delete()
    .eq("bid_id", savedBid.id);

  if (delErr) {
    return {
      success: false,
      savedToDb: false,
      error: delErr.message || "기존 입찰 품목 정리에 실패했습니다.",
    };
  }

  const validItems = params.items.filter((it) => isUuid(it.rfq_item_id));
  if (validItems.length > 0) {
    const { error: insErr } = await supabase.from("bid_items").insert(
      validItems.map((row) => ({
        bid_id: savedBid.id,
        rfq_item_id: row.rfq_item_id,
        package_weight: Number(row.package_weight),
        package_price: Number(row.package_price),
      }))
    );

    if (insErr) {
      return {
        success: false,
        savedToDb: false,
        error: insErr.message || "입찰 품목 단가 저장에 실패했습니다.",
      };
    }
  }

  // 로컬 캐시 이벤트도 동기화
  submitUnifiedBid(
    params.rfqId,
    {
      id: supplierUuid,
      name: params.supplierUser.name,
      businessNumber: params.supplierUser.businessNumber,
      phone: params.supplierUser.phone,
      description: params.supplierUser.description,
    },
    {
      moq_amount: params.moq_amount,
      price_lock_type: params.price_lock_type,
      items: params.items,
    }
  );

  return { success: true, bidId: savedBid.id, savedToDb: true };
}

/**
 * 공급사 납품 단가표(supplier_catalogs) 조회 / 저장 / 삭제
 */
export interface DbSupplierCatalogRow {
  id: string;
  supplier_id: string;
  standard_item_id: string | null;
  brand: string;
  grade: string;
  storage: "냉장" | "냉동" | "동결";
  item_name: string;
  category: string;
  origin: string;
  base_unit: string;
  package_weight: number;
  price: number;
  note: string;
  target_store: string;
}

export async function fetchSupplierCatalogFromDatabase(
  supplierUser: {
    id?: string;
    name?: string;
    role?: string;
    businessNumber?: string;
    address?: string;
  } | null
): Promise<{ supplierUuid: string; items: DbSupplierCatalogRow[] }> {
  const supabase = createClient();
  const supplierUuid = await resolveTradingProfileId(supplierUser, "SUPPLIER");

  const { data, error } = await supabase
    .from("supplier_catalogs")
    .select("*, standard_items(*)")
    .eq("supplier_id", supplierUuid)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  const items: DbSupplierCatalogRow[] = ((data || []) as any[]).map((row) => {
    const std = row.standard_items;
    const rawStorage = row.storage_type || "냉장";
    const storage: "냉장" | "냉동" | "동결" =
      rawStorage === "냉동" || rawStorage === "동결" ? rawStorage : "냉장";

    return {
      id: row.id,
      supplier_id: row.supplier_id,
      standard_item_id: row.standard_item_id || null,
      brand: row.brand || "-",
      grade: row.grade || "-",
      storage,
      item_name: row.item_name || std?.item_name || "식자재",
      category: row.category || std?.category || "육류",
      origin: row.origin || "-",
      base_unit: row.base_unit || std?.base_unit || "kg",
      package_weight: Number(row.package_weight) || 1,
      price: Number(row.package_price) || 0,
      note: row.note || std?.spec || "-",
      target_store: row.target_store || "전체 매장",
    };
  });

  return { supplierUuid, items };
}

export async function saveSupplierCatalogToDatabase(
  supplierUuid: string,
  items: DbSupplierCatalogRow[],
  deletedIds: string[] = []
): Promise<DbSupplierCatalogRow[]> {
  const supabase = createClient();

  if (deletedIds.length > 0) {
    const validDelIds = deletedIds.filter(isUuid);
    if (validDelIds.length > 0) {
      const { error: delErr } = await supabase
        .from("supplier_catalogs")
        .delete()
        .in("id", validDelIds)
        .eq("supplier_id", supplierUuid);
      if (delErr) throw delErr;
    }
  }

  const { data: stdList } = await supabase
    .from("standard_items")
    .select("id, item_name");
  const stdItems = (stdList || []) as Array<{ id: string; item_name: string }>;

  const existingRows = items.filter((it) => isUuid(it.id));
  const newRows = items.filter((it) => !isUuid(it.id));

  for (const row of existingRows) {
    const { error: updErr } = await supabase
      .from("supplier_catalogs")
      .update({
        item_name: row.item_name.trim() || "식자재",
        category: row.category || "육류",
        brand: row.brand || "-",
        grade: row.grade || "-",
        storage_type: row.storage || "냉장",
        origin: row.origin || "-",
        base_unit: row.base_unit || "kg",
        package_weight: Math.max(0.1, Number(row.package_weight) || 1),
        package_price: Math.max(0, Number(row.price) || 0),
        note: row.note || "-",
        target_store: row.target_store || "전체 매장",
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("supplier_id", supplierUuid);
    if (updErr) throw updErr;
  }

  if (newRows.length > 0) {
    const usedStdIds = new Set(
      existingRows.map((r) => r.standard_item_id).filter(Boolean) as string[]
    );

    const insertPayloads = newRows.map((row) => {
      let stdId = row.standard_item_id || matchStandardItemId(row.item_name, stdItems);
      if (stdId && usedStdIds.has(stdId)) {
        // 동일 표준 품목이 이미 있으면 부분 유니크 충돌 방지를 위해 custom 행으로 저장
        stdId = null;
      }
      if (stdId) usedStdIds.add(stdId);

      return {
        supplier_id: supplierUuid,
        standard_item_id: stdId,
        item_name: row.item_name.trim() || "식자재",
        category: row.category || "육류",
        brand: row.brand || "-",
        grade: row.grade || "-",
        storage_type: row.storage || "냉장",
        origin: row.origin || "-",
        base_unit: row.base_unit || "kg",
        package_weight: Math.max(0.1, Number(row.package_weight) || 1),
        package_price: Math.max(0, Number(row.price) || 0),
        note: row.note || "-",
        target_store: row.target_store || "전체 매장",
      };
    });

    const { error: insErr } = await supabase
      .from("supplier_catalogs")
      .insert(insertPayloads);
    if (insErr) throw insErr;
  }

  const refreshed = await fetchSupplierCatalogFromDatabase({ id: supplierUuid });
  return refreshed.items;
}
