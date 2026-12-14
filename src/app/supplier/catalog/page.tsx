"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRole } from "@/contexts/RoleContext";
import {
  DbSupplierCatalogRow,
  fetchSupplierCatalogFromDatabase,
  saveSupplierCatalogToDatabase,
} from "@/lib/db-trading";
import {
  FileSpreadsheet,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  ArrowLeft,
  Sparkles,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

export default function SupplierCatalogPage() {
  const { currentUser } = useRole();

  const [supplierUuid, setSupplierUuid] = useState<string>("");
  const [items, setItems] = useState<DbSupplierCatalogRow[]>([]);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await fetchSupplierCatalogFromDatabase(
        currentUser?.role === "SUPPLIER" ? currentUser : null
      );
      setSupplierUuid(res.supplierUuid);
      setItems(res.items);
      setDeletedIds([]);
    } catch (err: any) {
      setErrorMsg(err?.message || "단가표를 불러오는 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleFieldChange = (
    id: string,
    field: keyof DbSupplierCatalogRow,
    value: any
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
    setIsSaved(false);
  };

  const addRow = () => {
    const newItem: DbSupplierCatalogRow = {
      id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      supplier_id: supplierUuid,
      standard_item_id: null,
      brand: "EXCEL",
      grade: "초이스",
      storage: "냉장",
      item_name: "신규 식자재 품목",
      category: "육류",
      origin: "미국산",
      base_unit: "kg",
      package_weight: 1,
      price: 30000,
      note: "-",
      target_store: "전체 매장",
    };
    setItems((prev) => [...prev, newItem]);
    setIsSaved(false);
  };

  const removeRow = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (!id.startsWith("new-")) {
      setDeletedIds((prev) => [...prev, id]);
    }
    setIsSaved(false);
  };

  const saveCatalog = async () => {
    if (!supplierUuid || saving) return;
    try {
      setSaving(true);
      setErrorMsg(null);
      const updated = await saveSupplierCatalogToDatabase(
        supplierUuid,
        items,
        deletedIds
      );
      setItems(updated);
      setDeletedIds([]);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || "단가표 DB 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const displayName =
    currentUser?.role === "SUPPLIER" ? currentUser.name : "순라정육 (공식 공급사)";

  return (
    <div className="min-h-screen bg-[#181a1d] text-zinc-100 pb-16">
      {/* 상단 바 */}
      <div className="bg-[#121416] text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/supplier"
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 text-xs flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> 뒤로
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xl">🥩</span>
                <h1 className="text-lg font-black">
                  [{displayName}] 공식 납품 단가표 관리
                </h1>
                <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-xs font-bold rounded border border-emerald-500/30">
                  Supabase DB 실시간 연동
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                {currentUser?.businessNumber
                  ? `사업자번호: ${currentUser.businessNumber} · `
                  : ""}
                이곳에 저장된 단가표는 다른 기기에서도 그대로 유지되며 견적 입찰 시 즉시 연동됩니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl border border-slate-700 cursor-pointer"
              title="DB 새로고침"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/supplier/rfqs"
              className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-zinc-700"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>입찰 공고 보러가기</span>
            </Link>
            <button
              type="button"
              onClick={addRow}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 품목 추가
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={() => void saveCatalog()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? "DB 저장 중..." : "단가표 DB 저장"}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 mt-6 space-y-4">
        {/* 안내 카드 */}
        <div className="bg-[#1c2026] p-4 rounded-2xl border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-bold">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                공급사 표준 납품 단가표 ({items.length}개 품목 DB 등록됨)
              </h2>
              <p className="text-xs text-zinc-400">
                포장단위({`kg/L/ea`})와 포장공급가를 입력 후 [단가표 DB 저장]을 누르면 즉시 클라우드 DB에 반영됩니다.
              </p>
            </div>
          </div>
          {isSaved && (
            <div className="px-3 py-1.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-lg flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Supabase DB 저장 완료!
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 단가표 스프레드시트 테이블 */}
        <div className="bg-[#1c2026] rounded-2xl border border-zinc-800 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Supabase DB에서 단가표를 불러오는 중...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#252a33] text-zinc-200 font-bold border-b border-zinc-800 whitespace-nowrap">
                  <tr>
                    <th className="p-3 border-r border-zinc-800 w-24">브랜드</th>
                    <th className="p-3 border-r border-zinc-800 w-24">등급</th>
                    <th className="p-3 border-r border-zinc-800 w-22">보관</th>
                    <th className="p-3 border-r border-zinc-800 min-w-[160px]">품목 (부위)</th>
                    <th className="p-3 border-r border-zinc-800 w-22">원산지</th>
                    <th className="p-3 border-r border-zinc-800 text-right w-24">포장단위</th>
                    <th className="p-3 border-r border-zinc-800 text-right w-32">포장공급가 (원)</th>
                    <th className="p-3 border-r border-zinc-800 text-right w-28">환산 단가</th>
                    <th className="p-3 border-r border-zinc-800 min-w-[140px]">비고</th>
                    <th className="p-3 border-r border-zinc-800 w-28">대상 매장</th>
                    <th className="p-3 text-center w-12">삭제</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {items.map((row) => {
                    const unitPrice =
                      row.package_weight > 0
                        ? Math.round(row.price / row.package_weight)
                        : row.price;

                    return (
                      <tr key={row.id} className="hover:bg-[#22262e] transition">
                        <td className="p-2 border-r border-zinc-800">
                          <input
                            value={row.brand}
                            onChange={(e) =>
                              handleFieldChange(row.id, "brand", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-[#14171c] border border-zinc-800 text-zinc-200 font-semibold"
                          />
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <input
                            value={row.grade}
                            onChange={(e) =>
                              handleFieldChange(row.id, "grade", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-[#14171c] border border-zinc-800 text-zinc-200 font-semibold"
                          />
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <select
                            value={row.storage}
                            onChange={(e) =>
                              handleFieldChange(row.id, "storage", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-[#14171c] border border-zinc-800 font-bold text-zinc-200"
                          >
                            <option value="냉장">냉장</option>
                            <option value="냉동">냉동</option>
                            <option value="동결">동결</option>
                          </select>
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <input
                            value={row.item_name}
                            onChange={(e) =>
                              handleFieldChange(row.id, "item_name", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-[#14171c] border border-zinc-800 font-bold text-white"
                          />
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <input
                            value={row.origin}
                            onChange={(e) =>
                              handleFieldChange(row.id, "origin", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-[#14171c] border border-zinc-800 text-zinc-300"
                          />
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              value={row.package_weight}
                              onChange={(e) =>
                                handleFieldChange(
                                  row.id,
                                  "package_weight",
                                  Number(e.target.value)
                                )
                              }
                              className="w-full text-right px-2 py-1 rounded bg-[#14171c] border border-zinc-800 font-mono text-zinc-200"
                            />
                            <span className="text-[10px] text-zinc-500">
                              {row.base_unit}
                            </span>
                          </div>
                        </td>
                        <td className="p-2 border-r border-zinc-800 text-right">
                          <input
                            type="number"
                            value={row.price}
                            onChange={(e) =>
                              handleFieldChange(row.id, "price", Number(e.target.value))
                            }
                            className="w-full text-right px-2 py-1 rounded bg-[#14171c] border border-zinc-800 font-black text-emerald-400 font-mono"
                          />
                        </td>
                        <td className="p-2 border-r border-zinc-800 text-right font-mono font-bold text-sky-300">
                          {unitPrice.toLocaleString()}원/{row.base_unit}
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <input
                            value={row.note}
                            onChange={(e) =>
                              handleFieldChange(row.id, "note", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-[#14171c] border border-zinc-800 text-zinc-400"
                          />
                        </td>
                        <td className="p-2 border-r border-zinc-800">
                          <input
                            value={row.target_store}
                            onChange={(e) =>
                              handleFieldChange(row.id, "target_store", e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 font-bold text-[11px] text-center"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-rose-950/40 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={11} className="p-10 text-center text-zinc-400">
                        등록된 단가표 품목이 없습니다. 상단 [품목 추가] 버튼을 눌러 등록해 주세요.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
