"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import {
  getMembersRegistry,
  getRevenueTierStyle,
  updateMemberBackData,
} from "@/lib/auth-storage";
import {
  adminUpdateMemberRecoveryInfo,
  adminResetMemberPassword,
  adminClearRecoveryLimits,
  getStoredAdminRecoveryToken,
  issueAdminRecoverySession,
} from "@/lib/supabase-auth";
import { MemberRecord } from "@/types/database";
import {
  FileSpreadsheet,
  Download,
  Search,
  Users,
  Store,
  Truck,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  ArrowLeft,
  Sparkles,
  ExternalLink,
  Award,
  Flame,
  Eye,
  EyeOff,
  X,
  Plus,
  Building2,
  Landmark,
  FileText,
  BadgeCheck,
  KeyRound,
  AlertTriangle,
  Unlock,
  Save,
  Loader2,
  Copy,
  Smartphone,
} from "lucide-react";

function getRecoveryReadiness(m: MemberRecord) {
  const missing: string[] = [];
  if ((m.company_name || "").trim().length < 2) missing.push("상호명");
  if ((m.business_number || "").replace(/\D/g, "").length < 8) missing.push("사업자번호");
  if ((m.representative || "").trim().length < 2) missing.push("대표자명");
  if ((m.phone || "").replace(/\D/g, "").length < 9) missing.push("휴대폰");
  const findIdOk =
    (m.company_name || "").trim().length >= 2 &&
    (m.business_number || "").replace(/\D/g, "").length >= 8 &&
    (m.representative || "").trim().length >= 2;
  const smsOk = (m.phone || "").replace(/\D/g, "").length >= 9;
  return { findIdOk, smsOk, missing };
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "Sb!";
  for (let i = 0; i < 7; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function AdminMembersPage() {
  const supabase = useMemo(() => createClient(), []);

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ALL" | "RESTAURANT" | "SUPPLIER">("RESTAURANT");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRegion, setSelectedRegion] = useState("ALL");
  const [badgeFilter, setBadgeFilter] = useState<
    "ALL" | "ACTIVE_STORE" | "SAFE_PAY" | "REVENUE_10" | "RECOVERY_INCOMPLETE"
  >("ALL");
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [inspectMember, setInspectMember] = useState<MemberRecord | null>(null);

  // 관리자 계정복구 정보 수정 & CS 긴급 조치 상태
  const [hasAdminToken, setHasAdminToken] = useState(false);
  const [adminUnlockPw, setAdminUnlockPw] = useState("");
  const [adminUnlockLoading, setAdminUnlockLoading] = useState(false);
  const [editCompanyName, setEditCompanyName] = useState("");
  const [editBusinessNumber, setEditBusinessNumber] = useState("");
  const [editRepresentative, setEditRepresentative] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [csBusy, setCsBusy] = useState<"info" | "password" | "limits" | null>(null);
  const [csSuccessMsg, setCsSuccessMsg] = useState<string | null>(null);
  const [csErrorMsg, setCsErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setHasAdminToken(Boolean(getStoredAdminRecoveryToken()));
  }, []);

  useEffect(() => {
    if (!inspectMember) return;
    setEditCompanyName(inspectMember.company_name || "");
    setEditBusinessNumber(inspectMember.business_number || "");
    setEditRepresentative(inspectMember.representative || "");
    setEditPhone(inspectMember.phone || "");
    setTempPassword("");
    setCsSuccessMsg(null);
    setCsErrorMsg(null);
    setHasAdminToken(Boolean(getStoredAdminRecoveryToken()));
  }, [inspectMember?.email]);

  const handleUnlockAdminSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUnlockPw) return;
    setAdminUnlockLoading(true);
    setCsErrorMsg(null);
    try {
      const res = await issueAdminRecoverySession("richman2561", adminUnlockPw);
      if (!res.ok) {
        setCsErrorMsg(res.error || "관리자 보안 인증에 실패했습니다.");
        return;
      }
      setHasAdminToken(true);
      setAdminUnlockPw("");
      setCsSuccessMsg("관리자 보안 세션이 연결되었습니다. 이제 DB 수정 및 CS 조치를 실행할 수 있습니다.");
    } finally {
      setAdminUnlockLoading(false);
    }
  };

  const handleSaveRecoveryInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectMember) return;
    setCsBusy("info");
    setCsSuccessMsg(null);
    setCsErrorMsg(null);
    try {
      const res = await adminUpdateMemberRecoveryInfo({
        email: inspectMember.email,
        companyName: editCompanyName.trim(),
        businessNumber: editBusinessNumber.trim(),
        representative: editRepresentative.trim(),
        phone: editPhone.trim(),
      });
      if (!res.ok) {
        if (res.error?.includes("세션")) setHasAdminToken(false);
        setCsErrorMsg(res.error || "회원 복구 정보 수정에 실패했습니다.");
        return;
      }
      const updated = res.member;
      if (updated) {
        setMembers((prev) =>
          prev.map((m) =>
            m.email.toLowerCase() === inspectMember.email.toLowerCase()
              ? {
                  ...m,
                  company_name: updated.company_name,
                  business_number: updated.business_number,
                  representative: updated.representative,
                  phone: updated.phone,
                }
              : m
          )
        );
        setInspectMember((prev) =>
          prev
            ? {
                ...prev,
                company_name: updated.company_name,
                business_number: updated.business_number,
                representative: updated.representative,
                phone: updated.phone,
              }
            : null
        );
      }
      setCsSuccessMsg(res.message || "회원 복구 정보가 DB에 저장되었습니다.");
      void loadMembers();
    } finally {
      setCsBusy(null);
    }
  };

  const handleForceResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectMember) return;
    if (tempPassword.length < 6) {
      setCsErrorMsg("임시 비밀번호는 최소 6자 이상 입력해 주세요.");
      return;
    }
    setCsBusy("password");
    setCsSuccessMsg(null);
    setCsErrorMsg(null);
    try {
      const res = await adminResetMemberPassword({
        email: inspectMember.email,
        newPassword: tempPassword,
      });
      if (!res.ok) {
        if (res.error?.includes("세션")) setHasAdminToken(false);
        setCsErrorMsg(res.error || "임시 비밀번호 적용에 실패했습니다.");
        return;
      }
      setCsSuccessMsg(
        `${res.message || "임시 비밀번호가 적용되었습니다."} (임시 비밀번호: ${tempPassword})`
      );
    } finally {
      setCsBusy(null);
    }
  };

  const handleClearMemberLimits = async () => {
    if (!inspectMember) return;
    setCsBusy("limits");
    setCsSuccessMsg(null);
    setCsErrorMsg(null);
    try {
      const res = await adminClearRecoveryLimits({
        email: inspectMember.email,
        phone: editPhone || inspectMember.phone || undefined,
      });
      if (!res.ok) {
        if (res.error?.includes("세션")) setHasAdminToken(false);
        setCsErrorMsg(res.error || "차단 해제에 실패했습니다.");
        return;
      }
      setCsSuccessMsg(res.message || "SMS 발송 한도 및 오입력 차단이 해제되었습니다.");
    } finally {
      setCsBusy(null);
    }
  };

  // 주소 문자열에서 권역(시/도 + 구/군) 추출
  const extractRegionFromAddress = (addr?: string | null): string => {
    if (!addr) return "서울";
    const cleaned = addr.replace(/^\(\d{5}\)\s*/, "").trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0]} ${parts[1]}`;
    return parts[0] || "서울";
  };

  // 회원 데이터 로딩 (Supabase members_registry + 누락된 profiles + 로컬 신규 가입 백데이터 병합)
  const loadMembers = async () => {
    setLoading(true);
    const localList = getMembersRegistry();
    try {
      const [registryRes, profilesRes] = await Promise.all([
        supabase
          .from("members_registry")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("profiles")
          .select("id, role, company_name, business_number, address, delivery_regions, trust_score, is_admin_managed, created_at")
          .in("role", ["RESTAURANT", "SUPPLIER"])
          .order("created_at", { ascending: false }),
      ]);

      const remoteRows = (!registryRes.error && registryRes.data ? registryRes.data : []) as MemberRecord[];
      const profileRows = (!profilesRes.error && profilesRes.data ? profilesRes.data : []) as Array<{
        id: string;
        role: "RESTAURANT" | "SUPPLIER";
        company_name?: string | null;
        business_number?: string | null;
        address?: string | null;
        delivery_regions?: string[] | null;
        trust_score?: number | null;
        is_admin_managed?: boolean | null;
        created_at?: string | null;
      }>;

      if (remoteRows.length === 0 && profileRows.length === 0) {
        setMembers(localList);
      } else {
        const map = new Map<string, MemberRecord>();
        const seenIds = new Set<string>();

        remoteRows.forEach((row) => {
          const key = (row.email || row.id).toLowerCase();
          map.set(key, row);
          if (row.id) seenIds.add(row.id);
        });

        localList.forEach((localRow) => {
          const key = (localRow.email || localRow.id).toLowerCase();
          const remote = map.get(key);
          if (!remote) {
            map.set(key, localRow);
          } else {
            map.set(key, {
              ...remote,
              ...localRow,
            });
          }
          if (localRow.id) seenIds.add(localRow.id);
        });

        // members_registry에 누락된 실제 가입 profiles(예: yuji gyepsal 등)도 빠짐없이 병합 노출
        profileRows.forEach((p) => {
          if (p.is_admin_managed) return;
          if (seenIds.has(p.id)) return;
          const regions = Array.isArray(p.delivery_regions) ? p.delivery_regions : [];
          const syntheticKey = `profile-${p.id.toLowerCase()}`;
          map.set(syntheticKey, {
            id: p.id,
            role: p.role,
            email: `미동기화 계정 (${p.id.slice(0, 8)})`,
            company_name: p.company_name || "신규 가입 회원",
            representative: p.company_name || "-",
            business_number: p.business_number || "",
            phone: "",
            address: p.address || "",
            region: regions[0] || extractRegionFromAddress(p.address),
            delivery_regions: regions,
            trust_score: Number(p.trust_score ?? 100),
            status: "ACTIVE",
            created_at: p.created_at || new Date().toISOString(),
          });
          seenIds.add(p.id);
        });

        const merged = Array.from(map.values()).sort((a, b) =>
          (b.created_at || "").localeCompare(a.created_at || "")
        );
        setMembers(merged);
      }
    } catch {
      setMembers(localList);
    } finally {
      setTimeout(() => setLoading(false), 150);
    }
  };

  useEffect(() => {
    loadMembers();

    const handleSync = () => {
      loadMembers();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("selfbuyer:member_updated", handleSync);
      window.addEventListener("storage", handleSync);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("selfbuyer:member_updated", handleSync);
        window.removeEventListener("storage", handleSync);
      }
    };
  }, []);

  // 선택된 검수 모달 회원이 갱신되면 동기화
  useEffect(() => {
    if (!inspectMember) return;
    const latest = members.find((m) => m.email === inspectMember.email);
    if (latest) setInspectMember(latest);
  }, [members]);

  // 필터링된 회원 목록
  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (activeTab !== "ALL" && m.role !== activeTab) return false;
      if (selectedRegion !== "ALL" && !(m.region || "").includes(selectedRegion)) return false;

      // 배지 백데이터 필터
      if (badgeFilter === "ACTIVE_STORE" && !m.is_active_store_badge) return false;
      if (badgeFilter === "SAFE_PAY" && !m.safe_pay_opt_in && !m.is_safe_pay_certified)
        return false;
      if (
        badgeFilter === "REVENUE_10" &&
        !["10억 ~ 15억", "15억 ~ 20억", "20억 이상"].includes(m.last_year_revenue_tier || "")
      ) {
        return false;
      }
      if (
        badgeFilter === "RECOVERY_INCOMPLETE" &&
        getRecoveryReadiness(m).missing.length === 0
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const cats = [
          m.cuisine_category || "",
          ...(m.supply_categories || []),
          ...(m.earned_badges || []),
          m.last_year_revenue_tier || "",
        ]
          .join(" ")
          .toLowerCase();

        const match =
          (m.company_name || "").toLowerCase().includes(query) ||
          (m.representative || "").toLowerCase().includes(query) ||
          (m.business_number || "").replace(/-/g, "").includes(query.replace(/-/g, "")) ||
          (m.email || "").toLowerCase().includes(query) ||
          (m.phone || "").replace(/-/g, "").includes(query.replace(/-/g, "")) ||
          (m.region || "").toLowerCase().includes(query) ||
          cats.includes(query);

        if (!match) return false;
      }

      return true;
    });
  }, [members, activeTab, selectedRegion, badgeFilter, searchQuery]);

  // 통계 집계
  const stats = useMemo(() => {
    const buyers = members.filter((m) => m.role === "RESTAURANT");
    const suppliers = members.filter((m) => m.role === "SUPPLIER");
    const activeStoreBuyers = buyers.filter((b) => b.is_active_store_badge).length;
    const safePayBuyers = buyers.filter((b) => b.safe_pay_opt_in || b.is_safe_pay_certified).length;
    const certifiedSafePay = buyers.filter((b) => b.is_safe_pay_certified).length;
    return {
      total: members.length,
      buyers: buyers.length,
      suppliers: suppliers.length,
      activeStoreBuyers,
      safePayBuyers,
      certifiedSafePay,
    };
  }, [members]);

  // 관리자 모달: 안심결제 거래 +1회 또는 검증 상태 토글
  const handleAdminIncrementSafePay = (member: MemberRecord) => {
    const nextCount = (member.safe_pay_tx_count || 0) + 1;
    updateMemberBackData(member.email, {
      safePayOptIn: true,
      safePayTxCount: nextCount,
    });
    loadMembers();
  };

  const handleAdminToggleVerify = (
    member: MemberRecord,
    field: "businessVerified" | "accountVerified"
  ) => {
    const current = field === "businessVerified" ? member.business_verified : member.account_verified;
    updateMemberBackData(member.email, {
      [field]: !current,
    });
    loadMembers();
  };

  // 실제 XLSX 파일 내보내기 (SheetJS — 배지 백데이터 포함)
  const handleExportExcel = () => {
    try {
      const today = new Date().toISOString().split("T")[0];
      const wb = XLSX.utils.book_new();

      // 1. 전체 시트
      const allRows = filteredMembers.map((m, idx) => ({
        No: idx + 1,
        회원구분: m.role === "RESTAURANT" ? "구매자(식당)" : "공급사(유통)",
        상호명: m.company_name,
        대표자: m.representative,
        사업자등록번호: m.business_number,
        과세유형: m.role === "RESTAURANT" ? m.tax_type || "-" : "-",
        사업자검증: m.role === "RESTAURANT" ? (m.business_verified ? "검증완료" : "대기") : "-",
        대표자계좌일치: m.role === "RESTAURANT" ? (m.account_verified ? "일치인증" : "미인증") : "-",
        연락처: m.phone,
        로그인계정: m.email,
        영업권역: m.region,
        업태_취급품목:
          m.role === "RESTAURANT"
            ? m.cuisine_category || "-"
            : (m.supply_categories || []).join(", "),
        월매입액_MOQ:
          m.role === "RESTAURANT"
            ? m.monthly_spend || "-"
            : `${(m.moq_amount || 0).toLocaleString()}원`,
        개업연월일: m.role === "RESTAURANT" ? m.opening_date || "-" : "-",
        영업연차: m.role === "RESTAURANT" && m.operating_years ? `${m.operating_years}년차` : "-",
        네이버리뷰수: m.role === "RESTAURANT" ? m.naver_review_count ?? 0 : "-",
        활성화매장배지:
          m.role === "RESTAURANT" ? (m.is_active_store_badge ? "보유(3000+)" : "미달") : "-",
        직전년도매출구간: m.role === "RESTAURANT" ? m.last_year_revenue_tier || "-" : "-",
        안심결제상태:
          m.role === "RESTAURANT"
            ? m.is_safe_pay_certified
              ? `인증완료(${m.safe_pay_tx_count || 3}/3회)`
              : m.safe_pay_opt_in
                ? `진행중(${m.safe_pay_tx_count || 0}/3회)`
                : "미신청"
            : "-",
        발급배지목록: m.role === "RESTAURANT" ? (m.earned_badges || []).join(", ") : "-",
        상태: m.status === "ACTIVE" ? "정상" : m.status,
        가입일시: m.created_at,
      }));

      const wsAll = XLSX.utils.json_to_sheet(allRows);
      XLSX.utils.book_append_sheet(wb, wsAll, "전체회원명부");

      // 2. 구매자 배지 백데이터 전용 시트
      const buyerRows = filteredMembers
        .filter((m) => m.role === "RESTAURANT")
        .map((m, idx) => ({
          No: idx + 1,
          식당상호명: m.company_name,
          대표자명: m.representative,
          사업자등록번호: m.business_number,
          과세유형: m.tax_type || "-",
          사업자등록증검증: m.business_verified ? "Y" : "N",
          사업자서류명: m.business_doc_name || "-",
          대표자계좌인증: m.account_verified ? `인증(${m.bank_name || "은행"})` : "미인증",
          연락처: m.phone,
          이메일: m.email,
          영업권역: m.region,
          상세주소: m.address,
          업태: m.cuisine_category || "-",
          월식자재매입액: m.monthly_spend || "-",
          개업연월일: m.opening_date || "-",
          영업연차: m.operating_years ? `영업 ${m.operating_years}년차` : "-",
          연차배지노출: m.badge_exposure?.operating_years ? "ON" : "OFF",
          네이버플레이스URL: m.naver_place_url || "-",
          네이버리뷰수: m.naver_review_count ?? 0,
          활성화매장달성: m.is_active_store_badge ? "Y (3,000+)" : "N",
          활성화배지노출: m.badge_exposure?.active_store ? "ON" : "OFF",
          직전년도매출구간: m.last_year_revenue_tier || "-",
          매출증빙서류: m.revenue_doc_name || "-",
          매출배지노출: m.badge_exposure?.revenue_tier ? "ON" : "OFF",
          안심결제신청: m.safe_pay_opt_in ? "Y" : "N",
          안심결제거래횟수: `${m.safe_pay_tx_count || 0} / 3회`,
          안심결제인증완료: m.is_safe_pay_certified ? "Y" : "N",
          안심결제배지노출: m.badge_exposure?.safe_pay ? "ON" : "OFF",
          노출배지목록: (m.earned_badges || []).join(" | "),
          가입일: m.created_at,
        }));
      if (buyerRows.length > 0) {
        const wsBuyer = XLSX.utils.json_to_sheet(buyerRows);
        XLSX.utils.book_append_sheet(wb, wsBuyer, "구매자_신뢰배지_백데이터");
      }

      // 3. 공급사 전용 시트
      const supplierRows = filteredMembers
        .filter((m) => m.role === "SUPPLIER")
        .map((m, idx) => ({
          No: idx + 1,
          유통사명: m.company_name,
          대표자명: m.representative,
          사업자번호: m.business_number,
          담당연락처: m.phone,
          이메일: m.email,
          물류센터주소: m.address,
          전문취급품목: (m.supply_categories || []).join(", "),
          배송권역: (m.delivery_regions || []).join(", "),
          냉장탑차수: m.refrigerated_trucks || 0,
          최소주문금액: m.moq_amount || 0,
          신뢰도점수: m.trust_score || 100,
          HACCP보유: m.is_haccp ? "Y" : "N",
          승인상태: m.status,
          가입일: m.created_at,
        }));
      if (supplierRows.length > 0) {
        const wsSupplier = XLSX.utils.json_to_sheet(supplierRows);
        XLSX.utils.book_append_sheet(wb, wsSupplier, "공급사(유통업체)");
      }

      XLSX.writeFile(wb, `셀프바이어_회원배지백데이터_${today}.xlsx`);

      setExportNotice(
        `[성공] ${filteredMembers.length}개 회원(배지 백데이터 포함)이 '셀프바이어_회원배지백데이터_${today}.xlsx'로 다운로드되었습니다.`
      );
      setTimeout(() => setExportNotice(null), 4500);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      alert("엑셀 내보내기 중 오류가 발생했습니다: " + msg);
    }
  };

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* 1. 상단 헤더 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-blue-900/80 pb-5 text-white">
        <div>
          <div className="flex items-center space-x-2 text-xs text-blue-300 mb-1">
            <Link href="/admin" className="hover:text-white flex items-center gap-1 font-bold">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>운영관리자 홈</span>
            </Link>
            <span>/</span>
            <span className="text-white font-bold">회원 &amp; 신뢰 배지 백데이터 명부</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2">
              <FileSpreadsheet className="w-7 h-7 text-blue-400" />
              <span>입점 회원 &amp; 구매자 신뢰 배지 백데이터 명부</span>
            </h1>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-extrabold border border-emerald-400/30">
              Live Back-Data Sync
            </span>
          </div>
          <p className="text-xs sm:text-sm text-blue-200 mt-1">
            구매자 회원가입 단계에서 수집된 <strong>사업자 검증·영업 연차·네이버 플레이스 리뷰·5억 단위 매출 구간·안심결제(3회) 백데이터</strong>를 실시간 검수하고 엑셀로 추출합니다.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/buyer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-blue-700 bg-blue-900/50 hover:bg-blue-800 text-blue-100 text-xs font-bold transition"
          >
            <Store className="w-3.5 h-3.5 text-blue-300" />
            <span>구매자 가입 화면</span>
          </Link>

          <button
            type="button"
            onClick={loadMembers}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-blue-700 bg-blue-900/40 hover:bg-blue-800 text-blue-200 text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-blue-400" : ""}`} />
            <span>새로고침</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>백데이터 엑셀 (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* 다운로드 성공 알림 토스트 */}
      {exportNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/80 text-emerald-200 text-xs font-bold flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{exportNotice}</span>
          </div>
          <button
            onClick={() => setExportNotice(null)}
            className="text-emerald-400 hover:text-emerald-200 text-xs underline cursor-pointer"
          >
            닫기
          </button>
        </div>
      )}

      {/* 2. 통계 요약 카드 4종 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#0b2240] border border-blue-800 shadow-sm flex items-center gap-3.5 text-white">
          <div className="p-3 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-400/20">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-blue-300 font-semibold">구매자 (외식 매장)</p>
            <p className="text-xl sm:text-2xl font-black text-white tabular-nums">
              {stats.buyers}개 매장
            </p>
            <p className="text-[11px] text-blue-400">전체 {stats.total}개사 중</p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b2240] border border-blue-800 shadow-sm flex items-center gap-3.5 text-white">
          <div className="p-3 rounded-xl bg-pink-500/20 text-pink-300 border border-pink-400/20">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-blue-300 font-semibold">활성화 매장 (리뷰 3,000+)</p>
            <p className="text-xl sm:text-2xl font-black text-pink-300 tabular-nums">
              {stats.activeStoreBuyers}개 매장
            </p>
            <p className="text-[11px] text-blue-300/80">네이버 플레이스 연동 검증</p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b2240] border border-blue-800 shadow-sm flex items-center gap-3.5 text-white">
          <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/20">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-blue-300 font-semibold">안심결제 신청 / 인증</p>
            <p className="text-xl sm:text-2xl font-black text-emerald-300 tabular-nums">
              {stats.safePayBuyers}개{" "}
              <span className="text-xs font-bold text-emerald-400">
                (인증 {stats.certifiedSafePay}개)
              </span>
            </p>
            <p className="text-[11px] text-blue-300/80">초기 3회 안심결제 완료 기준</p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b2240] border border-blue-800 shadow-sm flex items-center gap-3.5 text-white">
          <div className="p-3 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/20">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-blue-300 font-semibold">공급업체 (유통사)</p>
            <p className="text-xl sm:text-2xl font-black text-indigo-300 tabular-nums">
              {stats.suppliers}개사
            </p>
            <p className="text-[11px] text-blue-300/80">입찰 및 역제안 참여사</p>
          </div>
        </div>
      </div>

      {/* 3. 탭 & 검색/배지 필터 바 */}
      <div className="bg-[#0b2240] rounded-2xl border border-blue-800 p-4 shadow-md space-y-4 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* 역할별 탭 */}
          <div className="inline-flex rounded-xl bg-blue-950/80 p-1 border border-blue-800 text-xs font-bold flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab("RESTAURANT")}
              className={`px-4 py-2 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "RESTAURANT"
                  ? "bg-blue-500 text-white shadow-xs font-black"
                  : "text-blue-300 hover:text-blue-200"
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>구매자 신뢰 배지 명부 ({stats.buyers})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("ALL")}
              className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
                activeTab === "ALL"
                  ? "bg-blue-600 text-white shadow-xs font-black"
                  : "text-blue-300 hover:text-white"
              }`}
            >
              전체 회원 ({members.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("SUPPLIER")}
              className={`px-4 py-2 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "SUPPLIER"
                  ? "bg-indigo-600 text-white shadow-xs font-black"
                  : "text-blue-300 hover:text-indigo-200"
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>공급·유통사 ({stats.suppliers})</span>
            </button>
          </div>

          {/* 배지 백데이터 필터 + 권역 필터 */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={badgeFilter}
              onChange={(e) => setBadgeFilter(e.target.value as any)}
              className="text-xs bg-blue-950 border border-blue-700 rounded-lg px-2.5 py-2 font-semibold text-blue-100 focus:outline-none focus:border-blue-400"
            >
              <option value="ALL">배지·정합성 필터: 전체</option>
              <option value="RECOVERY_INCOMPLETE">⚠️ 계정복구 정보 누락 회원</option>
              <option value="ACTIVE_STORE">🔥 활성화 매장 (리뷰 3,000+)</option>
              <option value="SAFE_PAY">🛡️ 안심결제 신청/인증 매장</option>
              <option value="REVENUE_10">💰 직전년도 매출 10억 이상</option>
            </select>

            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="text-xs bg-blue-950 border border-blue-700 rounded-lg px-2.5 py-2 font-semibold text-blue-200 focus:outline-none focus:border-blue-400"
            >
              <option value="ALL">전체 권역</option>
              <option value="종로">서울 종로/중구</option>
              <option value="강남">서울 강남/서초</option>
              <option value="성동">서울 성동/마장</option>
              <option value="송파">서울 송파/가락</option>
              <option value="인천">인천/경기</option>
            </select>
          </div>
        </div>

        {/* 검색 인풋 */}
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="상호명, 대표자명, 사업자등록번호, 이메일, 매출구간(예: 10억), 배지명 검색..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-blue-700 bg-blue-950/70 hover:bg-blue-950 focus:bg-blue-950 text-xs sm:text-sm font-medium text-white placeholder:text-blue-400/60 focus:outline-none focus:border-blue-400 transition-colors"
          />
        </div>
      </div>

      {/* 4. 고밀도 엑셀 스프레드시트 테이블 뷰 (신뢰 배지 백데이터 컬럼 통합) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 bg-blue-50/70 border-b border-blue-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-900">
          <div className="flex items-center gap-2 font-bold">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>
              구매자 행의 <strong>[백데이터 검수]</strong>를 클릭하면 증빙 서류, 배지 노출 ON/OFF 설정, 안심결제 3회 거래 인증을 실시간 관리할 수 있습니다.
            </span>
          </div>
          <span className="font-mono text-blue-700 font-bold">
            표시 {filteredMembers.length}건 / 전체 {members.length}건
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs font-normal">
            <thead>
              <tr className="bg-[#f2f4f8] border-b border-gray-300 text-gray-700 font-bold uppercase tracking-wider text-[11px] select-none">
                <th className="py-2.5 px-2.5 border-r border-gray-300 w-10 text-center">No</th>
                <th className="py-2.5 px-2.5 border-r border-gray-300 w-20 text-center">구분</th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[140px]">상호명 / 업태</th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[130px]">사업자 / 대표자</th>
                <th className="py-2.5 px-2.5 border-r border-gray-300 min-w-[110px] text-center">과세 / 검증</th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[115px] text-center bg-blue-50/70 text-blue-900">
                  ① 영업 업력
                </th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[145px] bg-pink-50/60 text-pink-900">
                  ② 네이버 리뷰 (활성화)
                </th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[135px] bg-indigo-50/60 text-indigo-900">
                  ③ 작년 매출 (5억단위)
                </th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[135px] bg-emerald-50/60 text-emerald-900">
                  ④ 안심결제 (3회인증)
                </th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[180px]">셀러 노출 배지</th>
                <th className="py-2.5 px-3 border-r border-gray-300 min-w-[110px]">권역 / 연락처</th>
                <th className="py-2.5 px-2.5 min-w-[95px] text-center">백데이터 관리</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-gray-500 font-medium">
                    조건에 일치하는 회원 데이터가 없습니다.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member, index) => {
                  const isBuyer = member.role === "RESTAURANT";
                  const revStyle = getRevenueTierStyle(member.last_year_revenue_tier);
                  const exp = member.badge_exposure || {
                    operating_years: true,
                    active_store: true,
                    revenue_tier: true,
                    safe_pay: true,
                  };

                  return (
                    <tr
                      key={member.id}
                      className="hover:bg-blue-50/40 transition-colors font-medium text-gray-800 align-middle"
                    >
                      {/* No */}
                      <td className="py-2.5 px-2.5 border-r border-gray-200 text-center text-gray-400 font-mono text-[11px]">
                        {index + 1}
                      </td>

                      {/* 구분 */}
                      <td className="py-2.5 px-2.5 border-r border-gray-200 text-center">
                        {isBuyer ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200">
                            <Store className="w-2.5 h-2.5" />
                            BUYER
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                            <Truck className="w-2.5 h-2.5" />
                            SUPPLIER
                          </span>
                        )}
                      </td>

                      {/* 상호명 / 업태 */}
                      <td className="py-2.5 px-3 border-r border-gray-200">
                        <div className="font-black text-gray-950">{member.company_name}</div>
                        <div className="text-[10px] text-gray-500 mt-0.5">
                          {isBuyer
                            ? `${member.cuisine_category || "일반음식점"} · 월 ${member.monthly_spend || "-"}`
                            : (member.supply_categories || []).join(", ")}
                        </div>
                      </td>

                      {/* 사업자 / 대표자 */}
                      <td className="py-2.5 px-3 border-r border-gray-200">
                        <div className="font-mono text-[11px] font-bold text-gray-800">
                          {member.business_number}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          대표: {member.representative} · {member.email}
                        </div>
                      </td>

                      {/* 과세 / 검증 */}
                      <td className="py-2.5 px-2.5 border-r border-gray-200 text-center">
                        {isBuyer ? (
                          <div className="flex flex-col items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                              {member.tax_type || "일반과세자"}
                            </span>
                            <div className="flex items-center gap-1">
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                                  member.business_verified
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                {member.business_verified ? "사업자✓" : "검증대기"}
                              </span>
                              {member.account_verified && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  계좌✓
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="font-bold text-gray-700">
                              탑차 {member.refrigerated_trucks || 0}대
                            </span>
                            {member.is_haccp && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[9px] font-extrabold border border-purple-200">
                                HACCP
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* ① 영업 업력 */}
                      <td className="py-2.5 px-3 border-r border-gray-200 text-center bg-blue-50/20">
                        {isBuyer ? (
                          <div className="space-y-0.5">
                            <div className="font-black text-blue-700">
                              {member.operating_years ? `영업 ${member.operating_years}년차` : "-"}
                            </div>
                            <div className="text-[10px] text-gray-400 font-mono">
                              {member.opening_date || "미기재"}
                            </div>
                            <span
                              className={`inline-flex items-center gap-0.5 text-[9px] font-bold ${
                                exp.operating_years ? "text-blue-600" : "text-gray-400"
                              }`}
                            >
                              {exp.operating_years ? (
                                <>
                                  <Eye className="w-2.5 h-2.5" /> 노출 ON
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-2.5 h-2.5" /> 비공개
                                </>
                              )}
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>

                      {/* ② 네이버 플레이스 리뷰 (활성화 매장) */}
                      <td className="py-2.5 px-3 border-r border-gray-200 bg-pink-50/20">
                        {isBuyer ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono font-black text-gray-900">
                                {(member.naver_review_count || 0).toLocaleString()}개
                              </span>
                              {member.is_active_store_badge ? (
                                <span className="px-1.5 py-0.5 rounded-full bg-pink-100 text-pink-700 border border-pink-200 text-[9px] font-black">
                                  🔥 활성화
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 text-[9px] font-bold">
                                  3,000 미만
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-[10px]">
                              <span
                                className={`inline-flex items-center gap-0.5 font-bold ${
                                  exp.active_store ? "text-pink-600" : "text-gray-400"
                                }`}
                              >
                                {exp.active_store ? "노출 ON" : "비공개"}
                              </span>
                              {member.naver_place_url && (
                                <a
                                  href={member.naver_place_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-emerald-600 hover:underline inline-flex items-center gap-0.5 font-bold"
                                >
                                  플레이스
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>

                      {/* ③ 직전년도 매출 (5억 단위) */}
                      <td className="py-2.5 px-3 border-r border-gray-200 bg-indigo-50/20">
                        {isBuyer ? (
                          <div className="space-y-1">
                            {member.last_year_revenue_tier ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black ${revStyle.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${revStyle.dotClass}`} />
                                {member.last_year_revenue_tier}
                              </span>
                            ) : (
                              <span className="text-gray-400">미선택</span>
                            )}
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-gray-400 truncate max-w-[90px]" title={member.revenue_doc_name}>
                                {member.revenue_doc_name || "사업자 기반"}
                              </span>
                              <span
                                className={`font-bold ${
                                  exp.revenue_tier ? "text-indigo-600" : "text-gray-400"
                                }`}
                              >
                                {exp.revenue_tier ? "ON" : "OFF"}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>

                      {/* ④ 안심결제 인증 (3회 기준) */}
                      <td className="py-2.5 px-3 border-r border-gray-200 bg-emerald-50/20">
                        {isBuyer ? (
                          <div className="space-y-1">
                            {member.is_safe_pay_certified ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black">
                                <ShieldCheck className="w-3 h-3" />
                                인증완료 ({member.safe_pay_tx_count || 3}/3회)
                              </span>
                            ) : member.safe_pay_opt_in ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                진행중 ({member.safe_pay_tx_count || 0}/3회)
                              </span>
                            ) : (
                              <span className="text-gray-400 text-[11px]">미신청</span>
                            )}
                            <div className="text-[10px] text-gray-400">
                              노출: {exp.safe_pay ? "ON" : "OFF"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-emerald-700 font-bold">
                            신뢰 {member.trust_score || 100}점
                          </span>
                        )}
                      </td>

                      {/* 셀러 노출 배지 요약 */}
                      <td className="py-2.5 px-3 border-r border-gray-200">
                        {isBuyer ? (
                          <div className="flex flex-wrap gap-1">
                            {(member.earned_badges || []).length > 0 ? (
                              (member.earned_badges || []).map((b) => (
                                <span
                                  key={b}
                                  className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold whitespace-nowrap"
                                >
                                  {b}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-gray-400">노출 배지 없음</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-gray-600">
                            MOQ {(member.moq_amount || 0).toLocaleString()}원
                          </span>
                        )}
                      </td>

                      {/* 권역 / 연락처 / 복구 정합성 */}
                      <td className="py-2.5 px-3 border-r border-gray-200">
                        {(() => {
                          const readiness = getRecoveryReadiness(member);
                          return (
                            <div className="space-y-1">
                              <div className="text-gray-800 font-semibold text-[11px]">{member.region}</div>
                              <div className="text-gray-500 font-mono text-[10px]">{member.phone || "미등록"}</div>
                              {readiness.missing.length === 0 ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black whitespace-nowrap">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  ID·SMS 복구 정상
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-black whitespace-nowrap"
                                  title={`누락 항목: ${readiness.missing.join(", ")}`}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  누락: {readiness.missing.join(", ")}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* 백데이터 · 계정 복구 관리 버튼 (구매자 + 판매자 모두 지원) */}
                      <td className="py-2.5 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => setInspectMember(member)}
                          className={`px-2.5 py-1.5 rounded-lg text-white text-[10px] font-bold transition cursor-pointer whitespace-nowrap ${
                            isBuyer
                              ? "bg-slate-900 hover:bg-blue-600"
                              : "bg-indigo-700 hover:bg-indigo-600"
                          }`}
                        >
                          {isBuyer ? "백데이터·계정" : "계정·복구관리"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 테이블 하단 푸터 */}
        <div className="px-4 py-3 bg-[#f8fafc] border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-500">
          <div>
            총 <strong className="text-gray-900 font-bold">{members.length}</strong>개 회원 중{" "}
            <strong className="text-blue-600 font-bold">{filteredMembers.length}</strong>개 데이터 표시 중
          </div>
          <div className="text-[11px] text-gray-400">
            * 엑셀 다운로드 시 <strong>구매자_신뢰배지_백데이터</strong> 시트에 모든 원본 검증값과 노출 ON/OFF 상태가 저장됩니다.
          </div>
        </div>
      </div>

      {/* ==================== 관리자 회원 백데이터 · 계정복구 CS 모달 ==================== */}
      {inspectMember && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-base font-black">
                    {inspectMember.company_name} —{" "}
                    {inspectMember.role === "RESTAURANT"
                      ? "백데이터 검수 & 계정복구 CS"
                      : "판매자 계정복구 · CS 관리"}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {inspectMember.business_number || "사업자 미등록"} · 대표{" "}
                    {inspectMember.representative || "미등록"} · {inspectMember.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectMember(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs text-slate-800">
              {/* 🔐 공통 섹션: 계정 복구 핵심 정보 수정 & CS 긴급 조치 (구매자/판매자 공용) */}
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-black text-blue-950 text-xs">
                    <KeyRound className="w-4 h-4 text-blue-600" />
                    <span>아이디 찾기 · SMS 본인인증 핵심 정보 수정 &amp; CS 긴급 조치</span>
                  </div>
                  <Link
                    href="/admin/recovery"
                    className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-1"
                  >
                    <span>SMS·복구 감사 로그 보기</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {!hasAdminToken && (
                  <form
                    onSubmit={handleUnlockAdminSession}
                    className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                  >
                    <span className="text-[11px] font-bold text-amber-900 shrink-0">
                      🔒 DB 수정/CS 실행 전 관리자 암호 확인:
                    </span>
                    <input
                      type="password"
                      value={adminUnlockPw}
                      onChange={(e) => setAdminUnlockPw(e.target.value)}
                      placeholder="관리자 비밀번호 입력"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={adminUnlockLoading || !adminUnlockPw}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-black text-[11px] cursor-pointer shrink-0"
                    >
                      {adminUnlockLoading ? "확인 중..." : "보안 세션 연결"}
                    </button>
                  </form>
                )}

                {csSuccessMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[11px] flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>{csSuccessMsg}</span>
                    </span>
                    {tempPassword && csSuccessMsg.includes(tempPassword) && (
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(tempPassword)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3 h-3" />
                        복사
                      </button>
                    )}
                  </div>
                )}

                {csErrorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{csErrorMsg}</span>
                  </div>
                )}

                {/* 1) 복구 핵심 정보 4종 수정 */}
                <form onSubmit={handleSaveRecoveryInfo} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        가게명 (상호명) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={editCompanyName}
                        onChange={(e) => setEditCompanyName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        사업자등록번호 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={editBusinessNumber}
                        onChange={(e) => setEditBusinessNumber(e.target.value)}
                        placeholder="000-00-00000"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        대표자 이름 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={editRepresentative}
                        onChange={(e) => setEditRepresentative(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        SMS 수신 휴대폰 번호 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="010-0000-0000"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={csBusy !== null || !hasAdminToken}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black text-[11px] cursor-pointer"
                    >
                      {csBusy === "info" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>복구 핵심 정보 DB 저장 (Auth 동기화)</span>
                    </button>
                  </div>
                </form>

                {/* 2) 임시 비밀번호 강제 설정 + SMS 차단 해제 */}
                <div className="pt-3 border-t border-blue-200/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <form onSubmit={handleForceResetPassword} className="sm:col-span-8 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      CS 임시 비밀번호 강제 초기화 (휴대폰 분실 회원용)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tempPassword}
                        onChange={(e) => setTempPassword(e.target.value)}
                        placeholder="6자 이상 임시 비밀번호"
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => setTempPassword(generateTempPassword())}
                        className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer whitespace-nowrap"
                      >
                        자동생성
                      </button>
                      <button
                        type="submit"
                        disabled={csBusy !== null || !hasAdminToken || tempPassword.length < 6}
                        className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-black text-[11px] cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                      >
                        {csBusy === "password" && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>적용</span>
                      </button>
                    </div>
                  </form>

                  <div className="sm:col-span-4">
                    <button
                      type="button"
                      disabled={csBusy !== null || !hasAdminToken}
                      onClick={handleClearMemberLimits}
                      className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-black text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {csBusy === "limits" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                      <span>SMS 차단·쿨다운 해제</span>
                    </button>
                  </div>
                </div>
              </div>

              {inspectMember.role === "RESTAURANT" && (
                <>
              {/* 사업자 & 계좌 검증 상태 제어 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-blue-600" />
                      사업자등록증 검증
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdminToggleVerify(inspectMember, "businessVerified")}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        inspectMember.business_verified
                          ? "bg-emerald-600 text-white"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {inspectMember.business_verified ? "✓ 검증완료" : "검증 승인하기"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    과세유형: <strong>{inspectMember.tax_type || "일반과세자"}</strong>
                    <br />
                    제출서류: <span className="font-mono">{inspectMember.business_doc_name || "-"}</span>
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                      <Landmark className="w-4 h-4 text-blue-600" />
                      대표자 계좌 1원 인증
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdminToggleVerify(inspectMember, "accountVerified")}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        inspectMember.account_verified
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {inspectMember.account_verified ? "✓ 계좌일치" : "인증 처리"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    정산은행: <strong>{inspectMember.bank_name || "미등록"}</strong>
                    <br />
                    예금주 대조: {inspectMember.representative}
                  </p>
                </div>
              </div>

              {/* 4대 배지 백데이터 상세 테이블 */}
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                <div className="p-4 flex items-center justify-between bg-blue-50/40">
                  <div>
                    <span className="font-black text-slate-900">① 영업 연차 백데이터</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      개업일: <strong className="font-mono">{inspectMember.opening_date || "-"}</strong> →{" "}
                      <strong className="text-blue-700">영업 {inspectMember.operating_years || 1}년차</strong>
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold text-slate-700">
                    셀러 노출: {inspectMember.badge_exposure?.operating_years ? "ON" : "OFF"}
                  </span>
                </div>

                <div className="p-4 flex items-center justify-between bg-pink-50/30">
                  <div>
                    <span className="font-black text-slate-900">② 네이버 플레이스 (활성화 매장)</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      연동 리뷰 수:{" "}
                      <strong className="font-mono text-pink-700">
                        {(inspectMember.naver_review_count || 0).toLocaleString()}개
                      </strong>{" "}
                      ({inspectMember.is_active_store_badge ? "3,000개 이상 달성 ✓" : "3,000개 미만"})
                    </p>
                    {inspectMember.naver_place_url && (
                      <p className="text-[10px] text-slate-400 truncate max-w-md mt-0.5">
                        URL: {inspectMember.naver_place_url}
                      </p>
                    )}
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold text-slate-700 shrink-0">
                    셀러 노출: {inspectMember.badge_exposure?.active_store ? "ON" : "OFF"}
                  </span>
                </div>

                <div className="p-4 flex items-center justify-between bg-indigo-50/30">
                  <div>
                    <span className="font-black text-slate-900">③ 직전년도 매출액 구간 (5억 단위)</span>
                    <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-indigo-500" />
                      <span>
                        선택 구간: <strong className="text-indigo-700">{inspectMember.last_year_revenue_tier || "미선택"}</strong>{" "}
                        · 증빙: {inspectMember.revenue_doc_name || "사업자등록증 기반"}
                      </span>
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold text-slate-700 shrink-0">
                    셀러 노출: {inspectMember.badge_exposure?.revenue_tier ? "ON" : "OFF"}
                  </span>
                </div>

                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50/40">
                  <div>
                    <span className="font-black text-slate-900">
                      ④ 셀프바이어 안심결제 인증 (초기 3회 거래)
                    </span>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      신청 여부: <strong>{inspectMember.safe_pay_opt_in ? "신청됨" : "미신청"}</strong> ·
                      완료 거래:{" "}
                      <strong className="text-emerald-700">
                        {inspectMember.safe_pay_tx_count || 0} / 3회
                      </strong>{" "}
                      {inspectMember.is_safe_pay_certified && "→ 공식 인증 배지 발급 완료!"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdminIncrementSafePay(inspectMember)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] shadow-xs transition cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>안심결제 거래 +1회 반영</span>
                  </button>
                </div>
              </div>

              {/* 현재 셀러 화면 노출 배지 */}
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                  현재 공급사(Seller) 탐색 화면에 노출되는 최종 배지
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(inspectMember.earned_badges || []).length > 0 ? (
                    (inspectMember.earned_badges || []).map((b) => (
                      <span
                        key={b}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30 text-[11px] font-black"
                      >
                        <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" />
                        {b}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 text-xs">노출 중인 배지가 없습니다.</span>
                  )}
                </div>
              </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
