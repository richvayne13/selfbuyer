"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useRole } from "@/contexts/RoleContext";
import { SIGNUP_REGION_DISTRICTS } from "@/lib/regions";
import { getRegisteredUsers } from "@/lib/auth-storage";
import { getUnifiedRfqs } from "@/lib/unified-rfq-store";
import { DEMO_SUPPLIER_PROFILE_ID, fetchRfqByIdFromDatabase, submitBidToDatabase } from "@/lib/db-trading";
import {
  Search,
  MapPin,
  Star,
  Send,
  Eye,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Building2,
  Sparkles,
  Phone,
  Clock,
  Layers,
  ArrowRight,
} from "lucide-react";

interface StoreItem {
  rfqId?: string;
  name: string;
  category: string;
  tagline: string;
  appeal: {
    representativeImg: string;
    reviewCount: number;
    rating: number;
    reviewText: string;
  };
  wantedMeat: string[];
  wantedSeafood: string[];
  location: string;
  monthlyMeatKg?: string;
  targetPriceHighlight?: string;
  deadline?: string;
  quoteAcceptPeriod?: string;
  isReceivingQuotes?: boolean;
}

const DEFAULT_STORES: StoreItem[] = [
  {
    rfqId: "d0000000-0000-0000-0000-000000000001",
    name: "살롱순라",
    category: "유러피안 한옥 다이닝 & 펍",
    tagline: "종로구 익선동 한옥 와인바",
    appeal: {
      representativeImg: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80",
      reviewCount: 48,
      rating: 5.0,
      reviewText: "결제일(익월 10일) 전액 칼입금, 3년 연속 미수금 0원 우수 매장",
    },
    wantedMeat: ["살치 (초이스 냉장)", "차돌박이 (미국산)", "채끝등심 (TEYS GF)", "안심 (AMH S등급)"],
    wantedSeafood: ["생연어 슈페리어", "블랙타이거 새우"],
    location: "서울특별시 종로구 율곡로8길 75 (익선동)",
    monthlyMeatKg: "월 약 600kg",
    targetPriceHighlight: "견적 접수중 · 살치/채끝/안심 역제안 모집",
    isReceivingQuotes: true,
    quoteAcceptPeriod: "7일 이내 마감",
  },
  {
    rfqId: undefined,
    name: "퍼블릭 도원",
    category: "스테이크 & 다이닝",
    tagline: "강남구 신사동 스테이크 & 다이닝",
    appeal: {
      representativeImg: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80",
      reviewCount: 21,
      rating: 4.9,
      reviewText: "현재 진행 중인 구매요청서가 없습니다 (견적 미접수)",
    },
    wantedMeat: ["살치살", "채끝등심", "안심"],
    wantedSeafood: [],
    location: "서울특별시 강남구 도산대로 312 (신사동)",
    monthlyMeatKg: "월 약 350kg",
    targetPriceHighlight: "견적 미접수 (현재 요청 대기중)",
    isReceivingQuotes: false,
  },
];

const REGION_PROVINCES = [
  "전체",
  ...Object.keys(SIGNUP_REGION_DISTRICTS),
] as const;
type RegionProvince = string;

const PROVINCE_ALIASES: Record<string, string[]> = {
  서울특별시: ["서울특별시", "서울시", "서울"],
  경기도: ["경기도", "경기"],
  인천광역시: ["인천광역시", "인천시", "인천"],
  부산광역시: ["부산광역시", "부산시", "부산"],
  대구광역시: ["대구광역시", "대구시", "대구"],
  대전광역시: ["대전광역시", "대전시", "대전"],
  광주광역시: ["광주광역시", "광주시", "광주"],
  울산광역시: ["울산광역시", "울산시", "울산"],
  세종특별자치시: ["세종특별자치시", "세종시", "세종"],
  강원특별자치도: ["강원특별자치도", "강원도", "강원"],
  충청북도: ["충청북도", "충북"],
  충청남도: ["충청남도", "충남"],
  전북특별자치도: ["전북특별자치도", "전라북도", "전북"],
  전라남도: ["전라남도", "전남"],
  경상북도: ["경상북도", "경북"],
  경상남도: ["경상남도", "경남"],
  제주특별자치도: ["제주특별자치도", "제주도", "제주"],
};

function matchesProvince(location: string, province: RegionProvince): boolean {
  if (province === "전체") return true;
  const aliases = PROVINCE_ALIASES[province] || [province];
  return aliases.some((alias) => location.includes(alias));
}

function matchesDistrict(location: string, province: RegionProvince, district: string): boolean {
  if (province === "전체") return true;
  if (!matchesProvince(location, province)) return false;
  if (district === "전체" || district.includes("전체")) return true;
  if (location.includes(district)) return true;
  const parts = district.split(" ").filter(Boolean);
  if (parts.length === 2) {
    return location.includes(parts[0]) && location.includes(parts[1]);
  }
  return false;
}

const MEAT_CUT_FILTERS = [
  "전체 품목",
  "살치살",
  "알목심",
  "안심",
  "채끝등심",
  "차돌박이",
  "우삼겹",
  "양지 / 사태",
];

const BUSINESS_GROUP_TREE: Record<string, string[]> = {
  한식: ["고깃집 · 구이", "국밥 · 전통 노포", "한정식 · 백반", "분식 · 주점"],
  중식: ["중식당 · 요리", "마라탕 · 훠궈", "양꼬치 · 딤섬"],
  일식: ["이자카야", "오마카세 · 초밥", "라멘 · 돈카츠 · 야키니쿠"],
  양식: ["스테이크하우스", "다이닝 & 와인바", "파스타 · 비스트로", "브런치 · 펍"],
  기타: ["카페 · 베이커리", "호프 · 치킨", "단체급식 · 케이터링"],
};

const BUSINESS_GROUPS = ["전체 업태", ...Object.keys(BUSINESS_GROUP_TREE)];

const BUSINESS_GROUP_KEYWORDS: Record<string, string[]> = {
  한식: ["한식", "고기", "국밥", "노포", "곰탕", "백반", "갈비", "삼겹"],
  중식: ["중식", "중화", "마라", "훠궈", "양꼬치", "딤섬", "짜장", "짬뽕"],
  일식: ["일식", "이자카야", "오마카세", "초밥", "스시", "라멘", "돈카츠", "야키니쿠"],
  양식: ["양식", "스테이크", "다이닝", "와인바", "파스타", "비스트로", "브런치", "유러피안", "그릴", "펍"],
  기타: ["카페", "베이커리", "호프", "치킨", "급식", "케이터링"],
};

export function SupplierHomeDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const { currentUser } = useRole();
  const [stores, setStores] = useState<StoreItem[]>(DEFAULT_STORES);
  const [searchTab, setSearchTab] = useState<"region" | "item" | "business">("region");
  const [selectedProvince, setSelectedProvince] = useState<RegionProvince>("전체");
  const [selectedDistrict, setSelectedDistrict] = useState("전체");
  const [selectedMeatCut, setSelectedMeatCut] = useState("전체 품목");
  const [selectedBusinessGroup, setSelectedBusinessGroup] = useState("전체 업태");
  const [selectedBusiness, setSelectedBusiness] = useState("전체");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [meatPage, setMeatPage] = useState(0);
  const CARDS_PER_PAGE = 5;
  const [selectedStore, setSelectedStore] = useState<StoreItem | null>(null);
  const [pitchModalStore, setPitchModalStore] = useState<StoreItem | null>(null);
  const [pitchPrices, setPitchPrices] = useState<Record<number, number>>({});
  const [pitchSubmitting, setPitchSubmitting] = useState(false);

  // 실제 Supabase OPEN 구매요청서(PR) + 로컬 통합 PR 실시간 불러오기
  useEffect(() => {
    const loadLiveBuyerPrs = async () => {
      const liveList: StoreItem[] = [];
      const seenNames = new Set<string>();

      try {
        const { data } = await supabase
          .from("rfqs")
          .select("*, profiles(company_name, address), rfq_items(monthly_qty, brand, grade, item_name, base_unit, standard_items(item_name, base_unit))")
          .eq("status", "OPEN")
          .order("created_at", { ascending: false });

        for (const r of (data || []) as any[]) {
          const name = r.profiles?.company_name || r.title?.split("의 구매요청서")[0] || "구매자 매장";
          const deadlineMs = new Date(r.deadline).getTime();
          const daysLeft = Math.ceil((deadlineMs - Date.now()) / (1000 * 60 * 60 * 24));
          const isReceiving = Number.isNaN(daysLeft) ? true : daysLeft >= 0;
          const totalKg = (r.rfq_items || []).reduce((acc: number, it: any) => acc + (Number(it.monthly_qty) || 0), 0);
          const wanted = (r.rfq_items || []).map(
            (it: any) =>
              `${it.item_name || it.standard_items?.item_name || "식자재"} (${it.monthly_qty}${
                it.base_unit || it.standard_items?.base_unit || "kg"
              })`
          );

          seenNames.add(name);
          liveList.push({
            rfqId: r.id,
            name,
            category: r.payment_terms || "외식 사업장",
            tagline: r.title || "구매요청서(PR) 접수중",
            appeal: {
              representativeImg: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80",
              reviewCount: 48,
              rating: 5.0,
              reviewText: `${r.min_valid_period || "단가 유효기간 협의"} · ${r.quote_accept_period || "견적 접수중"}`,
            },
            wantedMeat: wanted.length > 0 ? wanted : ["살치살", "차돌박이", "채끝등심"],
            wantedSeafood: [],
            location: r.region || r.profiles?.address || "서울특별시 종로구",
            monthlyMeatKg: totalKg > 0 ? `월 약 ${totalKg.toLocaleString()}kg` : "월 정기 발주",
            targetPriceHighlight: isReceiving
              ? `🟢 견적 접수중 (${daysLeft > 0 ? `D-${daysLeft}` : "오늘 마감"})`
              : "마감된 공고",
            deadline: r.deadline,
            quoteAcceptPeriod: r.quote_accept_period,
            isReceivingQuotes: isReceiving,
          });
        }
      } catch {
        // Supabase 실패 시 로컬 통합 스토어 사용
      }

      for (const lr of getUnifiedRfqs()) {
        const name = lr.profiles.company_name;
        if (seenNames.has(name)) continue;
        seenNames.add(name);
        const daysLeft = Math.ceil((new Date(lr.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        const isReceiving = daysLeft >= 0;
        const totalKg = lr.rfq_items.reduce((acc, it) => acc + (it.monthly_qty || 0), 0);
        liveList.push({
          rfqId: lr.id,
          name,
          category: lr.payment_terms || "외식 사업장",
          tagline: lr.title,
          appeal: {
            representativeImg: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80",
            reviewCount: 48,
            rating: 5.0,
            reviewText: `${lr.min_valid_period || "단가 유지"} · ${lr.quote_accept_period || "견적 접수중"}`,
          },
          wantedMeat: (lr.rfq_items || []).map((it: any) => `${it.item_name || it.standard_items?.item_name || "품목"} (${it.monthly_qty}${it.base_unit || it.standard_items?.base_unit || "kg"})`),
          wantedSeafood: [],
          location: lr.region,
          monthlyMeatKg: `월 약 ${totalKg.toLocaleString()}kg`,
          targetPriceHighlight: isReceiving
            ? `🟢 견적 접수중 (${daysLeft > 0 ? `D-${daysLeft}` : "오늘 마감"})`
            : "마감된 공고",
          deadline: lr.deadline,
          quoteAcceptPeriod: lr.quote_accept_period,
          isReceivingQuotes: isReceiving,
        });
      }

      // 3. 등록된 구매자(RESTAURANT) 중 현재 OPEN 구매요청서가 없는 매장도 '견적 미접수(빨간색)' 상태로 함께 노출
      try {
        const { data: buyerProfiles } = await supabase
          .from("profiles")
          .select("id, company_name, address, trust_score")
          .eq("role", "RESTAURANT")
          .order("company_name", { ascending: true });

        for (const bp of (buyerProfiles || []) as any[]) {
          const name = bp.company_name;
          if (!name || seenNames.has(name)) continue;
          seenNames.add(name);
          liveList.push({
            rfqId: undefined,
            name,
            category: "스테이크 & 다이닝",
            tagline: "현재 진행 중인 견적 요청 없음",
            appeal: {
              representativeImg:
                "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80",
              reviewCount: 21,
              rating: 4.9,
              reviewText: "현재 진행 중인 구매요청서가 없습니다 (견적 미접수)",
            },
            wantedMeat: ["살치살", "채끝등심", "안심"],
            wantedSeafood: [],
            location: bp.address || "서울특별시 강남구 도산대로 312 (신사동)",
            monthlyMeatKg: "견적 미접수",
            targetPriceHighlight: "견적 미접수 (현재 요청 대기중)",
            isReceivingQuotes: false,
          });
        }
      } catch {
        // 오프라인 시 로컬 등록 구매자 병합
      }

      // 로컬 등록 구매자 중 누락된 미접수 매장(퍼블릭 도원 등) 보강
      for (const localBuyer of getRegisteredUsers().filter((u) => u.role === "RESTAURANT")) {
        if (seenNames.has(localBuyer.name)) continue;
        seenNames.add(localBuyer.name);
        liveList.push({
          rfqId: undefined,
          name: localBuyer.name,
          category: localBuyer.cuisine || "외식 사업장",
          tagline: "현재 진행 중인 견적 요청 없음",
          appeal: {
            representativeImg:
              "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80",
            reviewCount: 21,
            rating: 4.9,
            reviewText: "현재 진행 중인 구매요청서가 없습니다 (견적 미접수)",
          },
          wantedMeat: ["살치살", "채끝등심", "안심"],
          wantedSeafood: [],
          location: localBuyer.address || localBuyer.regions?.[0] || "서울특별시 강남구",
          monthlyMeatKg: "견적 미접수",
          targetPriceHighlight: "견적 미접수 (현재 요청 대기중)",
          isReceivingQuotes: false,
        });
      }

      // 견적 접수중(초록) 매장을 앞에, 견적 미접수(빨강) 매장을 뒤에 정렬
      liveList.sort((a, b) => Number(Boolean(b.isReceivingQuotes)) - Number(Boolean(a.isReceivingQuotes)));

      if (liveList.length > 0) {
        setStores(liveList);
      } else {
        setStores(DEFAULT_STORES);
      }
    };

    void loadLiveBuyerPrs();
  }, [supabase]);

  // 동적 필터링 로직 (권역별 / 품목별 / 업태별 탭 및 검색어 완벽 연동)
  const filteredStores = React.useMemo(() => {
    return stores.filter((store) => {
      // 1. 검색어 텍스트 필터
      if (searchKeyword.trim()) {
        const kw = searchKeyword.trim().toLowerCase();
        const matchesName = store.name.toLowerCase().includes(kw);
        const matchesLocation = store.location.toLowerCase().includes(kw);
        const matchesCategory = store.category.toLowerCase().includes(kw);
        const matchesMeat = store.wantedMeat.some((m) => m.toLowerCase().includes(kw));
        if (!matchesName && !matchesLocation && !matchesCategory && !matchesMeat) {
          return false;
        }
      }

      // 2. 탭별 세부 필터링
      if (searchTab === "region") {
        return matchesDistrict(store.location, selectedProvince, selectedDistrict);
      } else if (searchTab === "item") {
        if (selectedMeatCut === "전체 품목") return true;
        return store.wantedMeat.some((m) =>
          m.toLowerCase().includes(selectedMeatCut.replace("살", "").replace("등심", "").trim().toLowerCase())
        );
      } else if (searchTab === "business") {
        if (selectedBusinessGroup === "전체 업태") return true;
        const hay = `${store.category} ${store.tagline}`.toLowerCase();
        if (selectedBusiness === "전체") {
          const kws = BUSINESS_GROUP_KEYWORDS[selectedBusinessGroup] || [selectedBusinessGroup];
          return kws.some((k) => hay.includes(k.toLowerCase()));
        }
        const subTokens = selectedBusiness
          .split(/[·&/\s]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2);
        return subTokens.some((t) => hay.includes(t.toLowerCase()));
      }

      return true;
    });
  }, [stores, searchTab, selectedProvince, selectedDistrict, selectedMeatCut, selectedBusinessGroup, selectedBusiness, searchKeyword]);

  const resetFilters = () => {
    setSelectedProvince("전체");
    setSelectedDistrict("전체");
    setSelectedMeatCut("전체 품목");
    setSelectedBusinessGroup("전체 업태");
    setSelectedBusiness("전체");
    setSearchKeyword("");
    setMeatPage(0);
  };

  // 필터 변경 시 첫 페이지로 초기화
  useEffect(() => {
    setMeatPage(0);
  }, [searchTab, selectedProvince, selectedDistrict, selectedMeatCut, selectedBusinessGroup, selectedBusiness, searchKeyword]);

  const totalMeatPages = Math.max(1, Math.ceil(filteredStores.length / CARDS_PER_PAGE));
  const safeMeatPage = Math.min(meatPage, totalMeatPages - 1);
  const pagedMeatStores = filteredStores.slice(
    safeMeatPage * CARDS_PER_PAGE,
    safeMeatPage * CARDS_PER_PAGE + CARDS_PER_PAGE
  );

  const activeRegionLabel =
    selectedProvince === "전체"
      ? "전체 지역"
      : selectedDistrict === "전체"
      ? `${selectedProvince} 전체`
      : `${selectedProvince} ${selectedDistrict}`;

  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-900 pb-20">
      {/* 1. 상단 브랜딩 & 슬로건 바 (자연스러운 한 줄 배치) */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 text-center">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-sans">
            selfbuyer
          </h1>
          <span className="text-slate-300 font-light hidden sm:inline">|</span>
          <p className="text-sm sm:text-base font-bold text-slate-600">
            거래처 발굴부터, 견적 비교까지
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8">
        {/* 판매자 모드 안내 알림 배너 */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mb-8 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg">
              🥩
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-emerald-950 text-sm">
                  [판매자 전용 홈] 지금 납품처를 찾고 있는 외식 사업장 목록
                </span>
                <span className="px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-bold rounded-full">
                  영업사원 리버스 피칭 모드
                </span>
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                매장을 클릭하여 구매 희망 고기 스펙을 확인하고, 다이렉트 견적을 찔러넣으세요.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/supplier/rfqs"
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl shadow-xs whitespace-nowrap transition flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>실시간 견적 공고함 열람 (금액 직접 입력)</span>
            </Link>
          </div>
        </div>

        {/* 2. 검색 & 권역 필터 영역 (유첨 도안 상단) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs mb-10">
          {/* 상단 탭: 권역별 사장님 찾기 (볼드) vs 품목별 사장님 찾기 (연하게) vs 업태별 사장님 찾기 (연하게) */}
          <div className="flex items-center space-x-6 border-b border-slate-100 pb-3 mb-5 text-sm">
            <button
              onClick={() => setSearchTab("region")}
              className={`pb-2 relative transition ${
                searchTab === "region"
                  ? "text-slate-900 border-b-2 border-slate-900 font-black text-base"
                  : "text-slate-400 font-medium hover:text-slate-700"
              }`}
            >
              권역별 사장님 찾기
            </button>
            <button
              onClick={() => setSearchTab("item")}
              className={`pb-2 relative transition ${
                searchTab === "item"
                  ? "text-slate-900 border-b-2 border-slate-900 font-black text-base"
                  : "text-slate-400 font-medium hover:text-slate-700"
              }`}
            >
              품목별 사장님 찾기
            </button>
            <button
              onClick={() => setSearchTab("business")}
              className={`pb-2 relative transition ${
                searchTab === "business"
                  ? "text-slate-900 border-b-2 border-slate-900 font-black text-base"
                  : "text-slate-400 font-medium hover:text-slate-700"
              }`}
            >
              업태별 사장님 찾기
            </button>
          </div>

          {/* 메인 검색바: 탭에 따라 placeholder 변경 */}
          <div className="relative mb-5">
            <div className="flex items-center border-2 border-slate-300 focus-within:border-emerald-600 rounded-xl px-4 py-3 bg-white transition shadow-2xs">
              <Search className="w-5 h-5 text-slate-400 mr-3 shrink-0" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder={
                  searchTab === "region"
                    ? "서울 권역별 사장님 찾기 (예: 종로구, 성동구, 익선동, 마포구)"
                    : searchTab === "item"
                    ? "취급 품목별 사장님 찾기 (예: 살치살, 알목심, 안심, 채끝, 차돌박이)"
                    : "업태/업종별 사장님 찾기 (예: 다이닝, 와인바, 스테이크, 비스트로, 노포)"
                }
                className="w-full text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
              />
              {searchKeyword && (
                <button
                  onClick={() => setSearchKeyword("")}
                  className="text-xs text-slate-400 hover:text-slate-600 px-2 font-bold"
                >
                  지우기
                </button>
              )}
            </div>
          </div>

          {/* 탭별 세부 필터 버튼 리스트 */}
          {/* 1) 권역별 탭 선택 시: 서울특별시 / 경기도 / 인천광역시 1단계 -> 하위 시/군/구 2단계 */}
          {searchTab === "region" && (
            <div className="space-y-3 text-xs animate-in fade-in duration-150">
              {/* 1단계: 시/도 선택 (전체 · 서울특별시 · 경기도 · 인천광역시) */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-700 mr-1 flex items-center gap-1 shrink-0">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" /> 시·도 권역:
                </span>
                {REGION_PROVINCES.map((prov) => {
                  const count = stores.filter((s) => matchesProvince(s.location, prov)).length;
                  const active = selectedProvince === prov;
                  return (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => {
                        setSelectedProvince(prov);
                        setSelectedDistrict("전체");
                      }}
                      className={`px-3.5 py-2 rounded-xl font-black transition cursor-pointer flex items-center gap-1.5 border ${
                        active
                          ? "bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-slate-900/15"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-400 hover:bg-slate-50"
                      }`}
                    >
                      <span>{prov}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                          active
                            ? "bg-emerald-500 text-slate-950 font-black"
                            : count > 0
                            ? "bg-emerald-100 text-emerald-700 font-bold"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 2단계: 선택한 시/도의 전체 자치구/시/군 (서울 25구 · 경기 44시군구 · 인천 10구군) */}
              {selectedProvince !== "전체" && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-slate-700">
                      {selectedProvince} 세부 시·군·구 선택 (
                      {SIGNUP_REGION_DISTRICTS[selectedProvince]?.length || 0}개 지역)
                    </span>
                    {selectedDistrict !== "전체" && (
                      <button
                        type="button"
                        onClick={() => setSelectedDistrict("전체")}
                        className="text-blue-600 hover:underline font-bold cursor-pointer"
                      >
                        {selectedProvince} 전체 보기
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedDistrict("전체")}
                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition cursor-pointer ${
                        selectedDistrict === "전체"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:border-emerald-400"
                      }`}
                    >
                      {selectedProvince} 전체
                    </button>
                    {(SIGNUP_REGION_DISTRICTS[selectedProvince] || []).map((district) => {
                      const dCount = stores.filter((s) =>
                        matchesDistrict(s.location, selectedProvince, district)
                      ).length;
                      const active = selectedDistrict === district;
                      return (
                        <button
                          key={district}
                          type="button"
                          onClick={() => setSelectedDistrict(district)}
                          className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition cursor-pointer inline-flex items-center gap-1 ${
                            active
                              ? "bg-slate-900 text-white shadow-xs ring-2 ring-slate-900/15"
                              : dCount > 0
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100"
                              : "bg-white text-slate-600 border border-slate-200 hover:border-slate-400"
                          }`}
                        >
                          <span>{district}</span>
                          {dCount > 0 && (
                            <span
                              className={`text-[9px] px-1 rounded-full font-black font-mono ${
                                active ? "bg-emerald-400 text-slate-950" : "bg-emerald-600 text-white"
                              }`}
                            >
                              {dCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2) 품목별 탭 선택 시 (부위별 사장님 찾기) */}
          {searchTab === "item" && (
            <div className="flex flex-wrap items-center gap-2 text-xs animate-in fade-in duration-150">
              <span className="font-bold text-slate-700 mr-2 flex items-center gap-1">
                🥩 희망 육류 부위:
              </span>
              {MEAT_CUT_FILTERS.map((cut) => (
                <button
                  key={cut}
                  onClick={() => setSelectedMeatCut(cut)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    selectedMeatCut === cut
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200"
                  }`}
                >
                  {cut}
                </button>
              ))}
            </div>
          )}

          {/* 3) 업태별 탭 선택 시 (1단계: 한식·중식·일식·양식·기타 -> 2단계 세부 업태) */}
          {searchTab === "business" && (
            <div className="space-y-3 text-xs animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-700 mr-1 flex items-center gap-1 shrink-0">
                  🍽️ 식당 업태 대분류:
                </span>
                {BUSINESS_GROUPS.map((group) => {
                  const active = selectedBusinessGroup === group;
                  return (
                    <button
                      key={group}
                      type="button"
                      onClick={() => {
                        setSelectedBusinessGroup(group);
                        setSelectedBusiness("전체");
                      }}
                      className={`px-3.5 py-2 rounded-xl font-black transition cursor-pointer border ${
                        active
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-200"
                          : "bg-white text-slate-700 border-slate-200 hover:border-blue-400 hover:bg-blue-50/50"
                      }`}
                    >
                      {group}
                    </button>
                  );
                })}
              </div>

              {selectedBusinessGroup !== "전체 업태" && (
                <div className="p-3 rounded-xl bg-blue-50/40 border border-blue-200 flex flex-wrap items-center gap-1.5 animate-in fade-in duration-150">
                  <span className="text-[11px] font-extrabold text-blue-900 mr-1">
                    {selectedBusinessGroup} 세부 업태:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBusiness("전체")}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      selectedBusiness === "전체"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-white text-blue-800 border border-blue-200 hover:bg-blue-100"
                    }`}
                  >
                    {selectedBusinessGroup} 전체
                  </button>
                  {(BUSINESS_GROUP_TREE[selectedBusinessGroup] || []).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSelectedBusiness(sub)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        selectedBusiness === sub
                          ? "bg-slate-900 text-white shadow-xs"
                          : "bg-white text-slate-700 border border-slate-200 hover:border-blue-400"
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. 섹션 1: "육류 업체를 찾고 있어요" (유첨 중앙 핵심 그리드) */}
        <section className="mb-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <span>🥩</span> 육류 업체를 찾고 있어요
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {searchTab === "region" && `현재 고기 납품 업체를 적극적으로 찾고 있는 ${activeRegionLabel} 매장들입니다.`}
                {searchTab === "item" && `현재 [${selectedMeatCut}] 공급 업체를 우선적으로 찾고 있는 매장들입니다.`}
                {searchTab === "business" &&
                  `[${
                    selectedBusinessGroup === "전체 업태"
                      ? "전체 업태"
                      : selectedBusiness === "전체"
                      ? `${selectedBusinessGroup} 전체`
                      : `${selectedBusinessGroup} · ${selectedBusiness}`
                  }] 업태에 맞춰 전문 육류 소싱을 원하는 매장들입니다.`}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                실시간 {filteredStores.length}개 매장 매칭됨
              </span>
              {/* 양쪽 화살표 5개씩 페이지네이션 컨트롤 */}
              <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
                <button
                  type="button"
                  disabled={safeMeatPage <= 0}
                  onClick={() => setMeatPage((p) => Math.max(0, p - 1))}
                  aria-label="이전 5개 매장 보기"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-xs font-black font-mono tabular-nums text-slate-700">
                  {safeMeatPage + 1} / {totalMeatPages}
                </span>
                <button
                  type="button"
                  disabled={safeMeatPage >= totalMeatPages - 1}
                  onClick={() => setMeatPage((p) => Math.min(totalMeatPages - 1, p + 1))}
                  aria-label="다음 5개 매장 보기"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              {(searchKeyword || selectedMeatCut !== "전체 품목" || selectedBusinessGroup !== "전체 업태" || selectedProvince !== "전체" || selectedDistrict !== "전체") && (
                <button
                  onClick={resetFilters}
                  className="text-xs text-slate-500 hover:text-slate-800 font-bold underline cursor-pointer"
                >
                  필터 초기화
                </button>
              )}
            </div>
          </div>

          {/* 카드 가로 그리드 (양쪽 화살표로 5개씩 페이지네이션) */}
          {filteredStores.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
              <div className="text-3xl">🔎</div>
              <h4 className="font-bold text-slate-800 text-sm">해당 조건으로 등록된 식당을 찾지 못했습니다</h4>
              <p className="text-xs text-slate-400">
                입점 준비 중인 권역이거나 조건에 맞는 매장이 없습니다. 조건을 변경해 보세요.
              </p>
              <button
                onClick={resetFilters}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition"
              >
                전체 매장 보기 (필터 초기화)
              </button>
            </div>
          ) : (
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                disabled={safeMeatPage <= 0}
                onClick={() => setMeatPage((p) => Math.max(0, p - 1))}
                aria-label="이전 5개 매장"
                className="hidden md:flex w-9 h-9 rounded-full bg-white border border-slate-200 shadow-sm hover:border-slate-400 hover:bg-slate-50 items-center justify-center text-slate-700 shrink-0 disabled:opacity-25 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {pagedMeatStores.map((store) => (
              <div
                key={store.name}
                className={`bg-white rounded-2xl transition-all duration-200 flex flex-col justify-between overflow-hidden ${
                  store.isReceivingQuotes
                    ? "border-2 border-emerald-500 shadow-md ring-2 ring-emerald-500/20"
                    : "border-2 border-rose-500 shadow-md ring-2 ring-rose-500/20"
                }`}
              >
                {/* 카드 상단: 매장 기본 타이틀 */}
                <div
                  className={`p-4 border-b ${
                    store.isReceivingQuotes
                      ? "border-emerald-100 bg-emerald-50/40"
                      : "border-rose-100 bg-rose-50/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <h3 className="font-black text-slate-900 text-base truncate">{store.name}</h3>
                    {store.isReceivingQuotes ? (
                      <span className="px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-black rounded-md shrink-0 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                        견적 접수중
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-rose-600 text-white text-[10px] font-black rounded-md shrink-0 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-200" />
                        견적 미접수
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">{store.tagline}</p>
                  <p className="text-[10px] text-blue-700 font-bold mt-1 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0 text-blue-500" />
                    <span className="truncate">{store.location}</span>
                  </p>
                </div>

                {/* 카드 본체: 매장 어필 정보 & 원하는 품목 */}
                <div className="p-4 space-y-3.5 flex-1 text-xs">
                  {/* [매장 어필 정보] */}
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      매장 어필 정보
                    </span>
                    <div className="h-20 w-full rounded-lg overflow-hidden relative mb-1.5 border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={store.appeal.representativeImg}
                        alt={store.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-slate-900/80 text-white text-[9px] font-bold rounded">
                        대표 사진
                      </span>
                    </div>
                    <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                      <div className="flex items-center gap-1 text-amber-500 text-[11px] font-bold">
                        <Star className="w-3 h-3 fill-amber-400" /> {store.appeal.rating}
                        <span className="text-slate-400 font-normal">({store.appeal.reviewCount})</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                        &quot;{store.appeal.reviewText}&quot;
                      </p>
                    </div>
                  </div>

                  {/* [원하는 품목] */}
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      원하는 품목
                    </span>
                    <ul
                      className={`space-y-1 text-[11px] text-slate-700 p-2.5 rounded-lg border font-medium ${
                        store.isReceivingQuotes
                          ? "bg-emerald-50/40 border-emerald-100"
                          : "bg-rose-50/40 border-rose-100"
                      }`}
                    >
                      {store.wantedMeat.map((meat) => (
                        <li key={meat} className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              store.isReceivingQuotes ? "bg-emerald-600" : "bg-rose-500"
                            }`}
                          ></span>
                          <span className="truncate">{meat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* 물량 / 상태 안내 */}
                  {store.targetPriceHighlight && (
                    <div
                      className={`text-[11px] font-bold px-2 py-1 rounded ${
                        store.isReceivingQuotes
                          ? "text-emerald-800 bg-emerald-50"
                          : "text-rose-700 bg-rose-50 border border-rose-200"
                      }`}
                    >
                      {store.isReceivingQuotes
                        ? `상태: ${store.targetPriceHighlight}`
                        : `🔴 ${store.targetPriceHighlight}`}
                    </div>
                  )}
                </div>

                {/* 카드 하단 액션 버튼 */}
                <div className="p-3 border-t border-slate-100 bg-white flex flex-col gap-1.5">
                  <button
                    onClick={() => setSelectedStore(store)}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500" /> 상세 정보 열람
                  </button>
                  {store.isReceivingQuotes && store.rfqId ? (
                    <Link
                      href={`/supplier/rfqs/demo/bid?id=${encodeURIComponent(store.rfqId)}`}
                      className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 shadow-xs transition"
                    >
                      <Send className="w-3.5 h-3.5" /> 견적 입찰하기
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2 bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-xs font-black flex items-center justify-center gap-1 cursor-not-allowed"
                    >
                      🔴 견적 미접수 (요청 대기중)
                    </button>
                  )}
                </div>
              </div>
                ))}
              </div>
              <button
                type="button"
                disabled={safeMeatPage >= totalMeatPages - 1}
                onClick={() => setMeatPage((p) => Math.min(totalMeatPages - 1, p + 1))}
                aria-label="다음 5개 매장"
                className="hidden md:flex w-9 h-9 rounded-full bg-white border border-slate-200 shadow-sm hover:border-slate-400 hover:bg-slate-50 items-center justify-center text-slate-700 shrink-0 disabled:opacity-25 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </section>

        {/* 4. 섹션 2: "해산물 업체를 찾고 있어요" (유첨 하단 그리드) */}
        <section className="mb-12">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <span>🐟</span> 해산물 업체를 찾고 있어요
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                신선 해산물 및 수산물 납품 업체를 찾고 있는 {selectedDistrict} 매장들입니다.
              </p>
            </div>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
              실시간 {filteredStores.filter((s) => s.wantedSeafood.length > 0).length}개 매장 입점
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {filteredStores.filter((s) => s.wantedSeafood.length > 0).map((store) => (
              <div
                key={`seafood-${store.name}`}
                className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between overflow-hidden shadow-2xs"
              >
                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="font-black text-slate-900 text-base">{store.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">{store.tagline}</p>
                  <p className="text-[10px] text-blue-700 font-bold mt-1 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0 text-blue-500" />
                    <span className="truncate">{store.location}</span>
                  </p>
                </div>

                <div className="p-4 space-y-3.5 flex-1 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      매장 어필 정보
                    </span>
                    <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      &quot;{store.appeal.reviewText}&quot;
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      원하는 수산 품목
                    </span>
                    <ul className="space-y-1 text-[11px] text-slate-700 bg-blue-50/40 p-2.5 rounded-lg border border-blue-100 font-medium">
                      {store.wantedSeafood.map((item) => (
                        <li key={item} className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                          <span className="truncate">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-3 border-t border-slate-100 bg-white">
                  <button
                    onClick={() => alert(`${store.name}의 해산물 납품 견적 제안 기능은 준비 중입니다.`)}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition"
                  >
                    수산 견적 제안하기
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 매장 상세 열람 모달 */}
      {selectedStore && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                  매장 상세 프로필
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-1">{selectedStore.name}</h3>
                <p className="text-xs text-slate-500">{selectedStore.location}</p>
              </div>
              <button
                onClick={() => setSelectedStore(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">소싱 규모:</span>
                  <span className="font-bold text-slate-900">{selectedStore.monthlyMeatKg}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">거래처 평판:</span>
                  <span className="font-bold text-emerald-600">★ 5.0 (결제일 준수 우수)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">배송 요구:</span>
                  <span className="font-bold">주 3회 오전 10시 이전 입고</span>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl">
                <span className="font-bold text-emerald-950 block mb-1">구매 희망 육류 스펙:</span>
                <div className="space-y-1 text-slate-700">
                  {selectedStore.wantedMeat.map((m) => (
                    <div key={m} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{m}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setSelectedStore(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
              >
                닫기
              </button>
              <button
                onClick={() => {
                  const s = selectedStore;
                  setSelectedStore(null);
                  setPitchModalStore(s);
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs"
              >
                다이렉트 견적 제안하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 다이렉트 역견적 제안 모달 */}
      {pitchModalStore && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                  다이렉트 역견적 투척
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-1">
                  [{pitchModalStore.name}]에 납품 견적서 제안
                </h3>
              </div>
              <button
                onClick={() => setPitchModalStore(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500">
              {pitchModalStore.name}이(가) 필요로 하는 품목의 공급 가능 kg당 납품가를 입력하세요.
            </p>

            <div className="space-y-2 text-xs max-h-60 overflow-y-auto pr-1">
              {pitchModalStore.wantedMeat.map((item, i) => {
                const defaultPrice = i === 0 ? 32500 : i === 1 ? 20000 : 28500;
                const priceVal = pitchPrices[i] ?? defaultPrice;
                return (
                  <div key={`${item}-${i}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <span className="font-bold text-slate-900">{item}</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        value={priceVal}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value));
                          setPitchPrices((prev) => ({ ...prev, [i]: val }));
                        }}
                        className="w-28 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-right font-black text-emerald-700"
                      />
                      <span className="text-slate-500 font-bold">원/kg</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3 bg-amber-50 rounded-xl text-amber-800 text-[11px] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <span>전송 시 {pitchModalStore.name} 대표님의 수신함과 비교표(DB)에 즉시 견적이 저장됩니다.</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {pitchModalStore.rfqId ? (
                <Link
                  href={`/supplier/rfqs/${pitchModalStore.rfqId}/bid`}
                  onClick={() => {
                    setPitchModalStore(null);
                    setPitchPrices({});
                  }}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  상세 입찰서 페이지 →
                </Link>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setPitchModalStore(null);
                    setPitchPrices({});
                  }}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
                >
                  취소
                </button>
                <button
                  disabled={pitchSubmitting}
                  onClick={async () => {
                    if (!pitchModalStore.rfqId) {
                      setPitchModalStore(null);
                      setPitchPrices({});
                      alert(`🎉 ${pitchModalStore.name}에 다이렉트 제안 의사가 전달되었습니다.`);
                      return;
                    }
                    try {
                      setPitchSubmitting(true);
                      const fullRfq = await fetchRfqByIdFromDatabase(pitchModalStore.rfqId);
                      const targetItems = fullRfq?.rfq_items || [];
                      if (targetItems.length === 0) {
                        alert("해당 공고의 요청 품목 정보를 찾을 수 없어 상세 입찰서 페이지로 이동해 주세요.");
                        return;
                      }
                      const bidRes = await submitBidToDatabase({
                        rfqId: fullRfq!.id,
                        supplierUser: currentUser || { id: DEMO_SUPPLIER_PROFILE_ID, name: "공급사", role: "SUPPLIER" },
                        moq_amount: 150000,
                        price_lock_type: "FIXED",
                        items: targetItems.map((it, idx) => {
                          const defaultPrice = idx === 0 ? 32500 : idx === 1 ? 20000 : 28500;
                          const unitPrice = Number(pitchPrices[idx] ?? defaultPrice);
                          return {
                            rfq_item_id: it.id,
                            package_weight: 1,
                            package_price: unitPrice > 0 ? unitPrice : defaultPrice,
                          };
                        }),
                      });
                      if (!bidRes.success) {
                        alert(`견적서 저장 실패: ${bidRes.error || "다시 시도해 주세요."}`);
                        return;
                      }
                      const storeName = pitchModalStore.name;
                      setPitchModalStore(null);
                      setPitchPrices({});
                      alert(`🎉 ${storeName}에 견적서가 Supabase DB에 성공적으로 저장·전송되었습니다!`);
                    } finally {
                      setPitchSubmitting(false);
                    }
                  }}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md"
                >
                  {pitchSubmitting ? "저장 중..." : "견적서 전송하기"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
