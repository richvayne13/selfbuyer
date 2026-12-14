"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  registerUser,
  isEmailRegistered,
  REVENUE_TIERS,
  BUYER_BADGE_STYLES,
  getRevenueTierStyle,
  getEarnedBadgeStyle,
  calculateOperatingYears,
  computeBuyerEarnedBadges,
  UserAccount,
} from "@/lib/auth-storage";
import { createClient } from "@/lib/supabase/client";
import { signUpWithSupabaseEmail } from "@/lib/supabase-auth";
import { SIGNUP_REGION_DISTRICTS } from "@/lib/regions";
import { useRole } from "@/contexts/RoleContext";
import { RevenueTier, TaxType, BuyerBadgeExposure } from "@/types/database";
import {
  Store,
  ShieldCheck,
  CheckCircle2,
  Smartphone,
  Timer,
  AlertCircle,
  Sparkles,
  Award,
  Flame,
  TrendingUp,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Upload,
  Building2,
  ExternalLink,
  ArrowRight,
  Lock,
  ShoppingBag,
  FileSpreadsheet,
  Wand2,
  BadgeCheck,
  Info,
  Search,
  MapPin,
} from "lucide-react";

interface DaumPostcodeData {
  zonecode: string;
  roadAddress: string;
  jibunAddress: string;
  buildingName?: string;
  sido?: string;
  sigungu?: string;
}

declare global {
  interface Window {
    daum?: {
      Postcode: new (options: {
        oncomplete: (data: DaumPostcodeData) => void;
      }) => {
        open: () => void;
      };
    };
  }
}

const CUISINE_OPTIONS = [
  "양식/파스타/와인바",
  "한식/고깃집/국밥",
  "일식/이자카야/초밥",
  "카페/디저트/베이커리",
  "치킨/호프/포차",
  "중식/아시안",
  "기타 일반음식점",
];

const REGION_SIDO_LIST = Object.keys(SIGNUP_REGION_DISTRICTS);
const MONTHLY_SPEND_MIN = 100; // 100만원
const MONTHLY_SPEND_MAX = 5000; // 5,000만원 이상
const MONTHLY_SPEND_STEP = 100; // 100만원 단위

interface BuyerOnboardingSignupProps {
  onCompleteToDashboard?: () => void;
}

export function BuyerOnboardingSignup({ onCompleteToDashboard }: BuyerOnboardingSignupProps) {
  const router = useRouter();
  const { setCurrentUser } = useRole();
  const supabase = useMemo(() => createClient(), []);

  // 1. 기본 계정 및 사업자 정보
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [bizNumber, setBizNumber] = useState("");
  const [repName, setRepName] = useState("");
  const [phone, setPhone] = useState("");
  const [zonecode, setZonecode] = useState("");
  const [baseAddress, setBaseAddress] = useState("");
  const [detailAddress, setDetailAddress] = useState("");
  const detailAddressRef = useRef<HTMLInputElement>(null);
  const [cuisine, setCuisine] = useState("한식/고깃집/국밥");

  const address = useMemo(() => {
    if (!baseAddress.trim()) return detailAddress.trim();
    const prefix = zonecode ? `(${zonecode}) ` : "";
    return `${prefix}${baseAddress.trim()}${detailAddress.trim() ? ` ${detailAddress.trim()}` : ""}`;
  }, [zonecode, baseAddress, detailAddress]);
  const [regionSido, setRegionSido] = useState<string>("서울특별시");
  const [regionDistrict, setRegionDistrict] = useState<string>("종로구");
  const [monthlySpendAmount, setMonthlySpendAmount] = useState<number>(800); // 만원 단위 (100만원 스텝)
  const [agreed, setAgreed] = useState(true);

  const region = useMemo(
    () => (regionSido === "기타 전국 지역" ? regionDistrict : `${regionSido} ${regionDistrict}`),
    [regionSido, regionDistrict]
  );

  const monthlySpend = useMemo(
    () =>
      monthlySpendAmount >= MONTHLY_SPEND_MAX
        ? "5,000만원 이상"
        : `${monthlySpendAmount.toLocaleString()}만원`,
    [monthlySpendAmount]
  );

  const monthlySpendPercent = useMemo(
    () => ((monthlySpendAmount - MONTHLY_SPEND_MIN) / (MONTHLY_SPEND_MAX - MONTHLY_SPEND_MIN)) * 100,
    [monthlySpendAmount]
  );

  // 사업자 국세청 검증 상태
  const [taxType, setTaxType] = useState<TaxType>("일반과세자");
  const [businessVerified, setBusinessVerified] = useState(false);
  const [businessDocName, setBusinessDocName] = useState("");

  // 2. 신뢰 배지 백데이터 정보
  const [openingDate, setOpeningDate] = useState("2022-03-15");
  const [naverPlaceUrl, setNaverPlaceUrl] = useState("");
  const [naverReviewCount, setNaverReviewCount] = useState<number>(0);
  const [naverLinked, setNaverLinked] = useState(false);
  const [lastYearRevenueTier, setLastYearRevenueTier] = useState<RevenueTier>("10억 ~ 15억");
  const [revenueDocName, setRevenueDocName] = useState("");
  const [safePayOptIn, setSafePayOptIn] = useState(true);

  // 각 배지별 셀러 노출 여부 옵션 (옵션 선택 가능)
  const [badgeExposure, setBadgeExposure] = useState<BuyerBadgeExposure>({
    operating_years: true,
    active_store: true,
    revenue_tier: true,
    safe_pay: true,
  });

  // 휴대폰 인증 상태 (추후 외부 SMS / 본인인증 API 연동 대응)
  const [isVerifyingPhone, setIsVerifyingPhone] = useState(false);
  const [phoneVerificationCode, setPhoneVerificationCode] = useState("");
  const [phoneInputCode, setPhoneInputCode] = useState("");
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [timeLeft, setTimeLeft] = useState(180);
  const [smsAlert, setSmsAlert] = useState<string | null>(null);

  // 제출 / 완료 상태
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdAccount, setCreatedAccount] = useState<UserAccount | null>(null);
  const [naverSearching, setNaverSearching] = useState(false);
  const [naverSearchMsg, setNaverSearchMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleNaverPlaceLookup = async () => {
    const query = restaurantName.trim();
    if (!query) {
      setNaverSearchMsg({ ok: false, text: "먼저 상단에서 매장 상호명을 입력해 주세요." });
      return;
    }
    setNaverSearching(true);
    setNaverSearchMsg(null);
    try {
      const proxyBase =
        process.env.NEXT_PUBLIC_NAVER_PROXY_URL || "http://localhost:4102";
      const res = await fetch(
        `${proxyBase}/api/naver/local-search?query=${encodeURIComponent(query)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setNaverSearchMsg({
          ok: false,
          text: data.error || "네이버 플레이스 조회에 실패했습니다.",
        });
        return;
      }
      const first = data.items?.[0];
      if (!first) {
        setNaverSearchMsg({
          ok: false,
          text: `"${query}"로 검색된 네이버 플레이스 매장이 없습니다.`,
        });
        return;
      }
      const cleanTitle = String(first.title || "").replace(/<[^>]+>/g, "");
      const roadAddr = first.roadAddress || first.address || "";
      if (roadAddr && !baseAddress) setBaseAddress(roadAddr);
      if (first.link) setNaverPlaceUrl(first.link);
      setNaverLinked(true);
      setNaverSearchMsg({
        ok: true,
        text: `네이버 플레이스 조회 완료: ${cleanTitle}${roadAddr ? ` (${roadAddr})` : ""}`,
      });
    } catch {
      setNaverSearchMsg({
        ok: false,
        text: "로컬 네이버 API 중계 서버(npm run naver:server · 포트 4102)가 실행 중이 아니거나 연결할 수 없습니다.",
      });
    } finally {
      setNaverSearching(false);
    }
  };

  // 실시간 영업 연차 계산
  const operatingYears = useMemo(() => calculateOperatingYears(openingDate), [openingDate]);
  const isActiveStoreEligible = naverReviewCount >= 3000;
  const revenueStyle = useMemo(
    () => getRevenueTierStyle(lastYearRevenueTier),
    [lastYearRevenueTier]
  );

  // 실시간 예상 획득 배지 목록
  const previewBadges = useMemo(
    () =>
      computeBuyerEarnedBadges({
        operatingYears,
        naverReviewCount,
        lastYearRevenueTier,
        safePayOptIn,
        safePayTxCount: 0,
        badgeExposure,
      }),
    [operatingYears, naverReviewCount, lastYearRevenueTier, safePayOptIn, badgeExposure]
  );

  // 실시간 셀러 노출 가산점 (신뢰도 게이지)
  const exposureScore = useMemo(() => {
    let score = 30; // 기본 가입
    if (businessVerified) score += 20;
    if (badgeExposure.operating_years && operatingYears >= 1) score += 12;
    if (badgeExposure.active_store && isActiveStoreEligible) score += 16;
    if (badgeExposure.revenue_tier && lastYearRevenueTier) score += 12;
    if (badgeExposure.safe_pay && safePayOptIn) score += 10;
    return Math.min(100, score);
  }, [
    businessVerified,
    badgeExposure,
    operatingYears,
    isActiveStoreEligible,
    lastYearRevenueTier,
    safePayOptIn,
  ]);

  // 3분 타이머
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (isVerifyingPhone && timeLeft > 0 && !isPhoneVerified) {
      timer = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      setIsVerifyingPhone(false);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isVerifyingPhone, timeLeft, isPhoneVerified]);

  const toggleExposure = (key: keyof BuyerBadgeExposure) => {
    setBadgeExposure((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // 데모 시연용 원클릭 샘플 데이터 채우기
  const handleFillDemoSample = () => {
    const rand = Math.floor(100 + Math.random() * 899);
    setEmail(`owner${rand}@jongromeat.kr`);
    setPassword("123456");
    setPasswordConfirm("123456");
    setRestaurantName(`익선 화로구이 ${rand}호점`);
    setRepName("김민수");
    setPhone("010-5521-8890");
    setIsPhoneVerified(true);
    setIsVerifyingPhone(false);
    setBizNumber(`214-86-${Math.floor(10000 + Math.random() * 89999)}`);
    setZonecode("03133");
    setBaseAddress("서울 종로구 삼일대로32길 18");
    setDetailAddress("1층");
    setCuisine("한식/고깃집/국밥");
    setRegionSido("서울특별시");
    setRegionDistrict("종로구");
    setMonthlySpendAmount(1500);
    setTaxType("일반과세자");
    setBusinessVerified(true);
    setBusinessDocName("익선화로구이_사업자등록증.pdf");
    setOpeningDate("2021-04-01");
    setNaverPlaceUrl("https://map.naver.com/p/entry/place/1357924680");
    setNaverReviewCount(3620);
    setNaverLinked(true);
    setLastYearRevenueTier("10억 ~ 15억");
    setRevenueDocName("부가세_과세표준증명원_2025.pdf");
    setSafePayOptIn(true);
    setBadgeExposure({
      operating_years: true,
      active_store: true,
      revenue_tier: true,
      safe_pay: true,
    });
    setErrorMsg(null);
  };

  // 카카오(다음) 우편번호 도로명 주소 검색 팝업 실행
  const handleOpenAddressSearch = () => {
    if (typeof window === "undefined") return;

    const openPostcode = () => {
      if (!window.daum?.Postcode) {
        setErrorMsg("주소 검색 모듈을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }
      new window.daum.Postcode({
        oncomplete: (data: DaumPostcodeData) => {
          const road = data.roadAddress || data.jibunAddress || "";
          const extra = data.buildingName ? ` (${data.buildingName})` : "";
          setZonecode(data.zonecode || "");
          setBaseAddress(`${road}${extra}`);
          setErrorMsg(null);

          // 검색된 시/도 · 구/군으로 매장 소재 권역 자동 연동
          if (data.sido) {
            const sidoMap: Record<string, string> = {
              서울: "서울특별시",
              서울특별시: "서울특별시",
              경기: "경기도",
              경기도: "경기도",
              인천: "인천광역시",
              인천광역시: "인천광역시",
            };
            const mappedSido = sidoMap[data.sido];
            if (mappedSido && SIGNUP_REGION_DISTRICTS[mappedSido]) {
              setRegionSido(mappedSido);
              const districts = SIGNUP_REGION_DISTRICTS[mappedSido];
              const matched = districts.find(
                (d) => d === data.sigungu || (data.sigungu && data.sigungu.includes(d))
              );
              if (matched) {
                setRegionDistrict(matched);
              }
            }
          }

          setTimeout(() => {
            detailAddressRef.current?.focus();
          }, 50);
        },
      }).open();
    };

    if (window.daum?.Postcode) {
      openPostcode();
      return;
    }

    const existing = document.getElementById("daum-postcode-script") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", openPostcode, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = "daum-postcode-script";
    script.src = "https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
    script.async = true;
    script.onload = openPostcode;
    script.onerror = () => {
      setErrorMsg("카카오 우편번호 스크립트 로드에 실패했습니다. 네트워크 연결을 확인해 주세요.");
    };
    document.head.appendChild(script);
  };

  // 휴대폰 인증번호 발송 (API 연동 전 테스트 모드)
  const handleSendPhoneVerificationCode = () => {
    const cleanedPhone = phone.replace(/[^0-9]/g, "");
    if (cleanedPhone.length < 10 || cleanedPhone.length > 11 || !cleanedPhone.startsWith("01")) {
      setErrorMsg("유효한 휴대폰 번호를 입력해 주세요. (예: 010-9876-5432)");
      return;
    }
    setErrorMsg(null);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setPhoneVerificationCode(code);
    setPhoneInputCode("");
    setIsVerifyingPhone(true);
    setTimeLeft(180);
    setIsPhoneVerified(false);
    setSmsAlert(code);
  };

  const handleConfirmPhoneCode = () => {
    if (phoneInputCode.trim() === phoneVerificationCode) {
      setIsPhoneVerified(true);
      setIsVerifyingPhone(false);
      setErrorMsg(null);
    } else {
      setErrorMsg("인증번호가 일치하지 않습니다. 다시 확인해 주세요.");
    }
  };

  // 국세청 사업자 상태조회 시뮬레이션
  const handleVerifyBusiness = () => {
    const cleaned = bizNumber.replace(/[^0-9]/g, "");
    if (cleaned.length < 10) {
      setErrorMsg("사업자등록번호 10자리를 정확히 입력해 주세요. (예: 222-32-16745)");
      return;
    }
    setErrorMsg(null);
    setBusinessVerified(true);
    if (!businessDocName) {
      setBusinessDocName(`${restaurantName || "매장"}_사업자등록증_자동검증.pdf`);
    }
    if (!revenueDocName) {
      setRevenueDocName("국세청_사업자등록_매출구간확인");
    }
  };

  // 네이버 플레이스 연동 조회 시뮬레이션
  const handleVerifyNaverPlace = (presetCount?: number) => {
    const url = naverPlaceUrl.trim();
    if (!presetCount && !url) {
      setErrorMsg("네이버 플레이스 매장 링크(URL)를 입력한 뒤 연동을 눌러주세요.");
      return;
    }
    setErrorMsg(null);
    if (!url && presetCount) {
      setNaverPlaceUrl("https://map.naver.com/p/entry/place/1928374650");
    }
    const simulatedCount =
      presetCount !== undefined
        ? presetCount
        : url.toLowerCase().includes("new") || url.toLowerCase().includes("small")
          ? 1480
          : 3540;
    setNaverReviewCount(simulatedCount);
    setNaverLinked(true);
  };

  // 회원가입 제출 -> 로컬 저장소 + Supabase 백데이터 동시 반영
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !email.includes("@") || !password) {
      setErrorMsg("유효한 이메일(아이디)과 비밀번호를 입력해 주세요.");
      return;
    }
    if (isEmailRegistered(email)) {
      setErrorMsg("이미 등록된 이메일 계정입니다. 다른 이메일을 입력하거나 로그인해 주세요.");
      return;
    }
    if (!phone.trim()) {
      setErrorMsg("사장님 연락처(휴대폰 번호)를 입력해 주세요.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("비밀번호는 최소 6자 이상이어야 합니다.");
      return;
    }
    if (password !== passwordConfirm) {
      setErrorMsg("비밀번호 확인이 일치하지 않습니다.");
      return;
    }
    if (!restaurantName.trim()) {
      setErrorMsg("매장 상호명을 입력해 주세요.");
      return;
    }
    if (!bizNumber.trim()) {
      setErrorMsg("사업자등록번호를 입력해 주세요.");
      return;
    }
    if (!agreed) {
      setErrorMsg("필수 약관에 동의해 주세요.");
      return;
    }

    setSubmitting(true);

    // 1. 실제 Supabase Auth 계정 생성 (auth.users + public.profiles 연동)
    const sbSignup = await signUpWithSupabaseEmail({
      email: email.trim(),
      password,
      role: "RESTAURANT",
      companyName: restaurantName.trim(),
      businessNumber: bizNumber.trim(),
      phone: phone.trim(),
      representative: repName.trim() || restaurantName.trim(),
      address: address.trim() || `${region} ${restaurantName.trim()}`,
      region,
      cuisineCategory: cuisine,
      monthlySpend,
      deliveryRegions: [region],
    });

    if (!sbSignup.success) {
      setSubmitting(false);
      setErrorMsg(sbSignup.error || "Supabase Auth 회원가입 중 오류가 발생했습니다.");
      return;
    }

    const earnedBadges = computeBuyerEarnedBadges({
      operatingYears,
      naverReviewCount,
      lastYearRevenueTier,
      safePayOptIn,
      safePayTxCount: 0,
      badgeExposure,
    });

    const regResult = registerUser({
      email: email.trim(),
      password: "supabase-auth-managed",
      name: restaurantName.trim(),
      role: "RESTAURANT",
      badge: earnedBadges.length > 0 ? `인증 바이어 (배지 ${earnedBadges.length}개)` : "신규 입점 매장",
      description: `${region} / ${cuisine} / 월 식자재 ${monthlySpend}`,
      businessNumber: bizNumber.trim(),
      representative: repName.trim() || restaurantName.trim(),
      phone: phone.trim() || "-",
      address: address.trim() || `${region} ${restaurantName.trim()}`,
      cuisine,
      monthlySpend,
      paymentTerms: safePayOptIn ? "안심결제(초기 3회) 후 월말정산" : "월말정산",
      categories: [cuisine],
      regions: [region],
      // 신뢰 배지 백데이터
      taxType,
      businessVerified,
      businessDocName: businessDocName || "사업자등록증_기재완료",
      accountVerified: false,
      bankName: undefined,
      openingDate,
      operatingYears,
      naverPlaceUrl: naverPlaceUrl.trim() || undefined,
      naverReviewCount,
      lastYearRevenueTier,
      revenueDocName: revenueDocName || "사업자등록증_기반확인",
      safePayOptIn,
      safePayTxCount: 0,
      badgeExposure,
      earnedBadges,
      status: "ACTIVE",
    });

    if (!regResult.success || !regResult.user) {
      setSubmitting(false);
      setErrorMsg(regResult.error || "회원가입 처리 중 오류가 발생했습니다.");
      return;
    }

    // Supabase members_registry 동기화 시도 (데모 환경에서 미설정/RLS 실패 시에도 로컬은 정상 저장)
    try {
      await supabase.from("members_registry").upsert(
        {
          ...(sbSignup.authUserId ? { id: sbSignup.authUserId } : {}),
          role: "RESTAURANT",
          email: regResult.user.email.trim().toLowerCase(),
          company_name: regResult.user.name,
          representative: regResult.user.representative,
          business_number: regResult.user.businessNumber,
          phone: regResult.user.phone,
          address: regResult.user.address,
          region,
          cuisine_category: cuisine,
          monthly_spend: monthlySpend,
          payment_terms: regResult.user.paymentTerms,
          tax_type: taxType,
          business_verified: businessVerified,
          business_doc_name: regResult.user.businessDocName,
          account_verified: false,
          bank_name: undefined,
          opening_date: openingDate,
          operating_years: operatingYears,
          naver_place_url: regResult.user.naverPlaceUrl,
          naver_review_count: naverReviewCount,
          is_active_store_badge: naverReviewCount >= 3000,
          last_year_revenue_tier: lastYearRevenueTier,
          revenue_doc_name: regResult.user.revenueDocName,
          safe_pay_opt_in: safePayOptIn,
          safe_pay_tx_count: 0,
          is_safe_pay_certified: false,
          badge_exposure: badgeExposure,
          earned_badges: earnedBadges,
          status: "ACTIVE",
        },
        { onConflict: "email" }
      );
    } catch {
      // 로컬 레지스트리에 정상 반영 완료
    }

    const finalUser: UserAccount = {
      ...regResult.user,
      id: sbSignup.authUserId || regResult.user.id,
    };

    setCurrentUser(finalUser);
    setCreatedAccount(finalUser);
    setSubmitting(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // ==================== 가입 완료 화면 ====================
  if (createdAccount) {
    const badges = createdAccount.earnedBadges || [];
    return (
      <div className="min-h-[75vh] bg-slate-50 py-12 px-4">
        <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 p-8 text-white text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9 text-emerald-300" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              셀프바이어 구매자 가입이 완료되었습니다!
            </h2>
            <p className="text-sm text-blue-100">
              <strong>{createdAccount.name}</strong> 매장의 신뢰 배지 및 검증 백데이터가{" "}
              <strong className="text-white underline">운영관리자 명부</strong>에 실시간 등록되었습니다.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {/* 발급 배지 요약 */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">
                  공급사(Seller)에게 노출되는 내 매장 배지
                </span>
                <span className="text-xs font-black text-blue-600">
                  노출 점수 {exposureScore}점 / 100점
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {badges.length > 0 ? (
                  badges.map((b) => (
                    <span
                      key={b}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-black ${getEarnedBadgeStyle(b)}`}
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      {b}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">
                    현재 모든 배지가 비공개 상태입니다. 마이페이지에서 언제든 노출을 켤 수 있습니다.
                  </span>
                )}
              </div>

              {/* 관리자 전송 백데이터 확인 요약 */}
              <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block">사업자 / 업력</span>
                  <span className="font-bold text-slate-800">
                    {createdAccount.taxType} · {createdAccount.operatingYears}년차
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block">네이버 리뷰</span>
                  <span className="font-bold text-slate-800">
                    {(createdAccount.naverReviewCount || 0).toLocaleString()}개
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block">직전년도 매출</span>
                  <span className="font-bold text-slate-800">
                    {createdAccount.lastYearRevenueTier || "-"}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block">안심결제 프로그램</span>
                  <span className="font-bold text-emerald-700">
                    {createdAccount.safePayOptIn ? "신청완료 (0/3회)" : "미신청"}
                  </span>
                </div>
              </div>
            </div>

            {/* 다음 액션 버튼 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {onCompleteToDashboard ? (
                <button
                  type="button"
                  onClick={onCompleteToDashboard}
                  className="py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>다음 · 구매 품목 설정 (화면 2) →</span>
                </button>
              ) : (
                <Link
                  href="/buyer"
                  className="py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 transition"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>구매 품목 설정하러 가기 →</span>
                </Link>
              )}

              <Link
                href="/admin/members"
                className="py-3.5 px-5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black text-sm flex items-center justify-center gap-2 transition"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>관리자 백데이터 명부 확인</span>
              </Link>
            </div>

            <div className="text-center">
              <button
                type="button"
                onClick={() => router.push("/mypage")}
                className="text-xs font-bold text-slate-500 hover:text-blue-600 underline cursor-pointer"
              >
                마이페이지로 이동하기 →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 메인 회원가입 & 배지 수집 화면 ====================
  return (
    <div className="bg-slate-50/70 pb-20">
      {/* 상단 히어로 헤더 */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold">
                <Store className="w-3.5 h-3.5" />
                <span>STEP 01 · 구매자(자영업자) 회원가입 &amp; 신뢰 배지 등록</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-950 tracking-tight leading-tight break-keep">
                간편 가입 한 번으로,{" "}
                <span className="text-blue-600">공급사가 먼저 찾는 신뢰 매장</span>이 되세요
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed break-keep">
                사업자등록 기본 정보 외에 <strong>신뢰 배지 정보(선택)</strong>를 함께 등록하면,
                유통사(Seller) 화면에서 <strong>검증된 우수 거래처</strong>로 우선 노출되어
                더 많은 견적과 긴급 초특가 물량 제안을 받을 수 있습니다.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleFillDemoSample}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-extrabold transition cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>시연용 샘플 정보 자동 입력</span>
              </button>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold transition"
              >
                <span>이미 회원이신가요? 로그인</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 메인 2컬럼 그리드: 좌측 가입 폼 / 우측 실시간 셀러 화면 미리보기 */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* ======================== LEFT: 회원가입 & 배지 수집 폼 (7 cols) ======================== */}
          <div className="lg:col-span-7 space-y-6">
            {errorMsg && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700 flex items-center gap-2.5 shadow-xs">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-500" />
                <span className="font-bold">{errorMsg}</span>
              </div>
            )}

            {/* ---------------- SECTION 1: 기본 계정 & 사업자 정보 ---------------- */}
            <section className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-blue-500 text-white font-black text-xs flex items-center justify-center">
                    1
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-black">기본 계정 및 사업자 정보</h2>
                    <p className="text-[11px] text-slate-300">
                      1분 간편 입력 · 사업자등록번호로 과세유형 및 정상영업 여부를 확인합니다.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30 text-[10px] font-bold">
                  필수 입력
                </span>
              </div>

              <div className="p-6 space-y-5 text-xs">
                {/* 이메일 (아이디) */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    로그인 이메일 (아이디) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="예: owner@salonsoonra.kr"
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 text-sm"
                  />
                </div>

                {/* 비밀번호 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      비밀번호 <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="6자 이상 입력"
                      className={`w-full px-3.5 py-3 rounded-xl border focus:outline-none text-sm transition ${
                        password.length > 0 && password.length < 6
                          ? "border-amber-400 focus:border-amber-500"
                          : "border-slate-200 focus:border-blue-500"
                      }`}
                    />
                    {password.length > 0 && password.length < 6 && (
                      <p className="mt-1.5 text-[11px] font-bold text-amber-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>비밀번호는 6자 이상 입력해 주세요.</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      비밀번호 확인 <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="password"
                      required
                      value={passwordConfirm}
                      onChange={(e) => setPasswordConfirm(e.target.value)}
                      placeholder="비밀번호 재입력"
                      className={`w-full px-3.5 py-3 rounded-xl border focus:outline-none text-sm transition ${
                        passwordConfirm.length > 0 && password !== passwordConfirm
                          ? "border-rose-500 bg-rose-50/40 ring-2 ring-rose-200 focus:border-rose-600"
                          : passwordConfirm.length > 0 && password === passwordConfirm && password.length >= 6
                          ? "border-emerald-500 bg-emerald-50/30 focus:border-emerald-600"
                          : "border-slate-200 focus:border-blue-500"
                      }`}
                    />
                    {passwordConfirm.length > 0 && password !== passwordConfirm && (
                      <p className="mt-1.5 text-[11px] font-extrabold text-rose-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>비밀번호가 일치하지 않습니다. 동일하게 다시 입력해 주세요.</span>
                      </p>
                    )}
                    {passwordConfirm.length > 0 && password === passwordConfirm && password.length >= 6 && (
                      <p className="mt-1.5 text-[11px] font-extrabold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>비밀번호가 일치합니다.</span>
                      </p>
                    )}
                  </div>
                </div>

                <hr className="border-slate-100" />

                {/* 매장 & 사업자 통합 정보 박스 (매장 상호명 · 대표자 성명 · 사업자등록번호) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="font-extrabold text-slate-800 flex items-center gap-1.5 text-xs sm:text-sm">
                      <Building2 className="w-4 h-4 text-blue-600" />
                      <span>
                        매장 및 사업자 정보 <span className="text-rose-500">*</span>
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      상호명·대표자·사업자등록번호를 한 번에 확인합니다
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        매장 상호명 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={restaurantName}
                        onChange={(e) => setRestaurantName(e.target.value)}
                        placeholder="예: 살롱순라 익선점"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        대표자 성명 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={repName}
                        onChange={(e) => setRepName(e.target.value)}
                        placeholder="사업자등록증상 대표자명"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <label className="block font-bold text-slate-700">
                        사업자등록번호 <span className="text-rose-500">*</span>
                      </label>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-500 border border-dashed border-slate-300 text-[10px] font-bold">
                        국세청 자동조회 · 미사용 (API 연동 예정)
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={bizNumber}
                        onChange={(e) => {
                          setBizNumber(e.target.value);
                          setBusinessVerified(false);
                        }}
                        placeholder="000-00-00000 (10자리)"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-sm font-mono"
                      />
                      <select
                        value={taxType}
                        onChange={(e) => setTaxType(e.target.value as TaxType)}
                        className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                      >
                        <option value="일반과세자">일반과세자</option>
                        <option value="간이과세자">간이과세자</option>
                        <option value="법인사업자">법인사업자</option>
                      </select>
                      <button
                        type="button"
                        disabled
                        title="공공데이터포털 국세청 API 키 연동 후 활성화됩니다"
                        className="px-4 py-2.5 rounded-xl font-bold text-xs whitespace-nowrap bg-slate-200/80 text-slate-400 border border-dashed border-slate-300 opacity-70 cursor-not-allowed"
                      >
                        국세청 조회 (미사용)
                      </button>
                    </div>
                  </div>

                  {/* 사업자등록증 파일 첨부 */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-dashed border-slate-300 hover:border-blue-400 cursor-pointer text-xs font-semibold text-slate-600 transition">
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        {businessDocName
                          ? `첨부됨: ${businessDocName}`
                          : "사업자등록증 사본 첨부 (이미지/PDF)"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            setBusinessDocName(f.name);
                            setBusinessVerified(true);
                          }
                        }}
                      />
                    </label>
                    {businessVerified && (
                      <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        정상영업 · {taxType} 확인됨
                      </span>
                    )}
                  </div>
                </div>

                {/* 사장님 연락처 (휴대폰 인증은 API 연동 전 미사용 음영 처리) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-bold text-slate-700">
                      사장님 연락처 (휴대폰) <span className="text-rose-500">*</span>
                    </label>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-500 border border-dashed border-slate-300 text-[10px] font-bold">
                      SMS 본인인증 · 미사용 (API 연동 예정)
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                      }}
                      placeholder="예: 010-9876-5432"
                      className="flex-1 px-3.5 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 text-sm"
                    />
                    <button
                      type="button"
                      disabled
                      title="외부 SMS / 본인인증 API 키 연동 후 활성화됩니다"
                      className="px-4 py-3 rounded-xl bg-slate-200/80 text-slate-400 border border-dashed border-slate-300 font-bold text-xs whitespace-nowrap opacity-70 cursor-not-allowed"
                    >
                      인증번호 발송 (미사용)
                    </button>
                  </div>
                </div>

                {/* 업종 및 매장 소재 권역 (서울/경기/인천 전체 구·군 세분화) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">대표 업종</label>
                    <select
                      value={cuisine}
                      onChange={(e) => setCuisine(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-sm font-semibold text-slate-800"
                    >
                      {CUISINE_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      매장 소재 권역 <span className="text-[11px] font-normal text-slate-400">(전국 17개 시·도 전체 시/군/구)</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="시/도 선택"
                        value={regionSido}
                        onChange={(e) => {
                          const nextSido = e.target.value;
                          setRegionSido(nextSido);
                          const districts = SIGNUP_REGION_DISTRICTS[nextSido] || [];
                          setRegionDistrict(districts[0] || "");
                        }}
                        className="w-full px-3 py-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-sm font-semibold text-slate-800"
                      >
                        {REGION_SIDO_LIST.map((sido) => (
                          <option key={sido} value={sido}>
                            {sido}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="구/군 선택"
                        value={regionDistrict}
                        onChange={(e) => setRegionDistrict(e.target.value)}
                        className="w-full px-3 py-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-sm font-semibold text-slate-800"
                      >
                        {(SIGNUP_REGION_DISTRICTS[regionSido] || []).map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 월 평균 식자재 매입 규모 (100만원 단위 슬라이더) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="block font-extrabold text-slate-800 text-xs sm:text-sm">
                        월 평균 식자재 매입 규모
                      </label>
                      <span className="text-[11px] text-slate-500">
                        슬라이더를 좌우로 움직여 100만원 단위로 조절해 주세요
                      </span>
                    </div>
                    <div className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-black text-sm sm:text-base tabular-nums shadow-xs shrink-0">
                      월 {monthlySpend}
                    </div>
                  </div>

                  <div className="pt-1 space-y-2">
                    <input
                      type="range"
                      min={MONTHLY_SPEND_MIN}
                      max={MONTHLY_SPEND_MAX}
                      step={MONTHLY_SPEND_STEP}
                      value={monthlySpendAmount}
                      onChange={(e) => setMonthlySpendAmount(Number(e.target.value))}
                      aria-label="월 평균 식자재 매입 규모 (100만원 단위)"
                      className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-blue-600"
                      style={{
                        background: `linear-gradient(to right, #2563eb 0%, #2563eb ${monthlySpendPercent}%, #cbd5e1 ${monthlySpendPercent}%, #cbd5e1 100%)`,
                      }}
                    />
                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-500 tabular-nums px-0.5">
                      {[100, 1000, 2000, 3000, 4000, 5000].map((mark) => (
                        <button
                          key={mark}
                          type="button"
                          onClick={() => setMonthlySpendAmount(mark)}
                          className={`cursor-pointer transition hover:text-blue-600 ${
                            monthlySpendAmount === mark ? "text-blue-600 font-black" : ""
                          }`}
                        >
                          {mark === 5000 ? "5,000만원+" : `${mark.toLocaleString()}만`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 매장 주소 (배송지 · 도로명 주소 검색 + 상세 주소) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <label className="font-extrabold text-slate-800 flex items-center gap-1.5 text-xs sm:text-sm">
                      <MapPin className="w-4 h-4 text-blue-600" />
                      <span>매장 배송지 주소 (도로명 주소 검색)</span>
                    </label>
                    <span className="text-[11px] text-slate-500">
                      주소 선택 시 위 권역도 자동 반영됩니다
                    </span>
                  </div>

                  {/* 우편번호 + 주소 검색 버튼 */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={zonecode}
                      onClick={handleOpenAddressSearch}
                      placeholder="우편번호"
                      className="w-32 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono text-slate-700 cursor-pointer focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleOpenAddressSearch}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs whitespace-nowrap transition cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>주소 검색</span>
                    </button>
                  </div>

                  {/* 기본 주소 (검색 결과 자동 입력) */}
                  <input
                    type="text"
                    readOnly
                    value={baseAddress}
                    onClick={handleOpenAddressSearch}
                    placeholder="주소 검색 버튼을 눌러 도로명 주소를 선택해 주세요 (예: 미사강변서로 65)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 cursor-pointer focus:outline-none focus:border-blue-500"
                  />

                  {/* 상세 주소 (동·호수·층수 직접 입력) */}
                  <input
                    ref={detailAddressRef}
                    type="text"
                    value={detailAddress}
                    onChange={(e) => setDetailAddress(e.target.value)}
                    placeholder="상세 주소 입력 (예: 1층 102호, 지하 1층 주방 출입구 등)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </section>

            {/* ---------------- SECTION 2: 신뢰 배지 정보 등록 (선택 · 노출 ON/OFF) ---------------- */}
            <section className="bg-white rounded-3xl border-2 border-blue-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-white text-blue-700 font-black text-xs flex items-center justify-center">
                    2
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-black flex items-center gap-1.5">
                      <span>공급사(Seller) 신뢰 배지 정보 등록</span>
                      <Award className="w-4 h-4 text-amber-300" />
                    </h2>
                    <p className="text-[11px] text-blue-100">
                      각 항목의 노출 여부는 옵션으로 선택 가능 · 노출 시 배지 형태로 상단 추천됩니다.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-extrabold whitespace-nowrap self-start sm:self-auto">
                  노출 시 견적 제안율 ↑
                </span>
              </div>

              <div className="p-6 space-y-5">
                {/* 노출 인센티브 안내 배너 */}
                <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-200 flex items-start gap-3 text-xs text-blue-950">
                  <Sparkles className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 leading-relaxed">
                    <p className="font-extrabold">
                      왜 이 정보를 입력하면 더 좋은 단가를 받을 수 있나요?
                    </p>
                    <p className="text-blue-900/80">
                      도매상(Seller)이 시중가보다 훨씬 저렴한 <strong>초특가·긴급 재고 물량</strong>을
                      공급할 때 가장 먼저 확인하는 것은 <strong>대금 결제 신뢰성</strong>입니다.
                      민감한 상세 내역은 감추고 <strong>공식 인증 배지</strong>로만 노출되며,
                      배지를 켤수록 공급사 탐색 리스트 상단에 우선 노출됩니다.
                    </p>
                  </div>
                </div>

                {/* === 배지 카드 1: 영업 X년차 (비비드 주황) === */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-orange-400 transition space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">① 영업 연차 배지</h3>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black ${BUYER_BADGE_STYLES.operating_years}`}
                          >
                            영업 {operatingYears}년차
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          사업자등록증 개업연월일 기준으로 장기 운영 안정성을 증명합니다.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExposure("operating_years")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition cursor-pointer shrink-0 ${
                        badgeExposure.operating_years
                          ? "bg-orange-500 text-white border-orange-600"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {badgeExposure.operating_years ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> 배지 노출 ON
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 비공개 OFF
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center text-xs">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        개업연월일 (사업자등록증 기준)
                      </label>
                      <input
                        type="date"
                        value={openingDate}
                        onChange={(e) => setOpeningDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600">
                      자동 산출 결과:{" "}
                      <strong className="text-blue-700 text-xs">영업 {operatingYears}년차 매장</strong>
                      <span className="block text-slate-400 mt-0.5">
                        개업일 상세 날짜 대신 연차 배지로만 셀러에게 표시됩니다.
                      </span>
                    </div>
                  </div>
                </div>

                {/* === 배지 카드 2: 활성화 매장 (비비드 빨강 · 네이버 플레이스 연동) === */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-red-400 transition space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Flame className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-slate-900">
                            ② 활성화 매장 배지 (네이버 플레이스 연동)
                          </h3>
                          {isActiveStoreEligible ? (
                            <span
                              className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black ${BUYER_BADGE_STYLES.active_store}`}
                            >
                              🔥 활성화 매장 달성 (리뷰 {naverReviewCount.toLocaleString()}개)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">
                              기준: 리뷰 3,000개 이상
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          네이버 플레이스 방문자·블로그 리뷰가 <strong>3,000개 이상</strong>인
                          인기 매장에 <strong className="text-red-600">활성화 매장</strong> 배지가 자동 부여됩니다.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExposure("active_store")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition cursor-pointer shrink-0 ${
                        badgeExposure.active_store
                          ? "bg-red-600 text-white border-red-700"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {badgeExposure.active_store ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> 배지 노출 ON
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 비공개 OFF
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-emerald-50/40 border border-emerald-200">
                      <input
                        type="url"
                        value={naverPlaceUrl}
                        onChange={(e) => {
                          setNaverPlaceUrl(e.target.value);
                          setNaverLinked(false);
                        }}
                        placeholder="네이버 플레이스 매장 링크 (상호명 입력 후 자동조회 클릭)"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={naverSearching}
                        onClick={() => void handleNaverPlaceLookup()}
                        className="px-4 py-2.5 rounded-xl bg-[#03C75A] hover:brightness-95 text-white font-black text-xs whitespace-nowrap transition cursor-pointer disabled:opacity-50 shadow-xs"
                      >
                        {naverSearching ? "네이버 조회 중..." : "N 플레이스 자동조회"}
                      </button>
                    </div>
                    {naverSearchMsg && (
                      <div
                        className={`p-2.5 rounded-xl text-[11px] font-bold border ${
                          naverSearchMsg.ok
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-amber-50 border-amber-200 text-amber-800"
                        }`}
                      >
                        {naverSearchMsg.ok ? "✓ " : "⚠ "}
                        {naverSearchMsg.text}
                      </div>
                    )}

                    {/* 시연/테스트용 빠른 리뷰 연동 시뮬레이터 + 직접 수치 확인 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-500">
                          조회된 리뷰 수:
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={naverReviewCount || ""}
                          onChange={(e) => {
                            setNaverReviewCount(Math.max(0, parseInt(e.target.value) || 0));
                            setNaverLinked(true);
                          }}
                          placeholder="0"
                          className="w-24 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-mono font-bold text-right text-slate-900"
                        />
                        <span className="text-[11px] font-bold text-slate-500">개</span>
                        {naverLinked && (
                          <span
                            className={`text-[11px] font-extrabold ${
                              isActiveStoreEligible ? "text-pink-600" : "text-amber-600"
                            }`}
                          >
                            {isActiveStoreEligible
                              ? "→ 활성화 매장 배지 조건 충족!"
                              : "→ 3,000개 미만 (추후 달성 시 자동 부여)"}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleVerifyNaverPlace(3840)}
                          className="px-2.5 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 text-[10px] font-bold cursor-pointer"
                        >
                          3,840개 샘플 연동
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyNaverPlace(1450)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold cursor-pointer"
                        >
                          1,450개 샘플
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* === 배지 카드 3: 직전년도 매출액 (5억 단위 구간별 컬러 · 사업자등록증 연동) === */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 transition space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <TrendingUp className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-slate-900">
                            ③ 직전년도 매출액 구간 배지 (5억 단위)
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${revenueStyle.badgeClass}`}
                          >
                            {lastYearRevenueTier}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          정확한 매출액은 비공개 처리되며, 사업자등록증·부가세 증빙 확인 후{" "}
                          <strong>5억 단위 구간 색상 배지</strong>로만 노출됩니다.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExposure("revenue_tier")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition cursor-pointer shrink-0 ${
                        badgeExposure.revenue_tier
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {badgeExposure.revenue_tier ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> 배지 노출 ON
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 비공개 OFF
                        </>
                      )}
                    </button>
                  </div>

                  {/* 5억 단위 컬러 구간 선택 그리드 */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {REVENUE_TIERS.map((tier) => {
                      const active = lastYearRevenueTier === tier.value;
                      return (
                        <button
                          key={tier.value}
                          type="button"
                          onClick={() => setLastYearRevenueTier(tier.value)}
                          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? tier.activeCardClass
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className={`w-3 h-3 rounded-full ${tier.cardDotClass}`} />
                            <span className="text-xs font-black text-slate-900">
                              {tier.shortLabel}
                            </span>
                          </div>
                          <span className="block text-[10px] text-slate-500 mt-1 leading-tight">
                            {tier.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 매출 증빙 파일 (선택) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-dashed border-slate-300 hover:border-indigo-400 cursor-pointer text-xs font-semibold text-slate-600 transition">
                      <FileText className="w-3.5 h-3.5 text-indigo-600" />
                      <span>
                        {revenueDocName
                          ? `증빙 확인: ${revenueDocName}`
                          : "부가세 과세표준증명원 / 매출 증빙 첨부 (선택)"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setRevenueDocName(f.name);
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-slate-400">
                      * 사업자등록증 정보와 대조하여 관리자 검수 후 배지 승인
                    </span>
                  </div>
                </div>

                {/* === 배지 카드 4: 셀프바이어 안심결제 인증 (신규 바이어 신뢰 보증 프로그램) === */}
                <div
                  className={`p-5 rounded-2xl border-2 transition space-y-4 ${
                    safePayOptIn
                      ? "border-emerald-400 bg-emerald-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-slate-900">
                            ④ 셀프바이어 안심결제 인증
                          </h3>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black">
                            신규 매장 추천 · 첫 3회 거래 완료 시 발급
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          리뷰·매출 배지가 아직 부족한 신규 매장도 첫 거래부터 공급사 신뢰를 얻는 제도
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExposure("safe_pay")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition cursor-pointer shrink-0 ${
                        badgeExposure.safe_pay
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {badgeExposure.safe_pay ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> 배지 노출 ON
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 비공개 OFF
                        </>
                      )}
                    </button>
                  </div>

                  {/* 설득형 설명글 (회의 핵심 요구사항 반영) */}
                  <div className="p-4 rounded-xl bg-white border border-emerald-200/80 space-y-3 text-xs">
                    <p className="font-bold text-slate-800 leading-relaxed">
                      &ldquo;개업 초기라 리뷰나 매출 배지가 부족해도 괜찮습니다.{" "}
                      <span className="text-emerald-700">
                        첫 3회 거래만 셀프바이어 안심결제로 진행
                      </span>
                      하시면 공급사가 대금 걱정 없이 초특가 단가를 제안합니다.&rdquo;
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <div className="font-black text-emerald-700 flex items-center gap-1">
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>STEP 1. 첫 3회 안심결제</span>
                        </div>
                        <p className="text-slate-600 leading-snug">
                          <strong>신용카드 결제 지원</strong>으로 사장님 현금이 미리 묶이는 부담을 최소화합니다.
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <div className="font-black text-blue-700 flex items-center gap-1">
                          <Award className="w-3.5 h-3.5" />
                          <span>STEP 2. 인증 배지 부여</span>
                        </div>
                        <p className="text-slate-600 leading-snug">
                          3회 정상 거래 완료 시 <strong>셀프바이어 안심결제 인증</strong> 배지가 자동 발급됩니다.
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <div className="font-black text-indigo-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>STEP 3. 수수료 0원 직거래</span>
                        </div>
                        <p className="text-slate-600 leading-snug">
                          신뢰 인증 후에는 중개 수수료 없이 공급사와 <strong>자유 직거래·월말정산</strong>으로 전환됩니다.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 신청 체크박스 */}
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-emerald-200 cursor-pointer hover:bg-emerald-50/50 transition">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={safePayOptIn}
                        onChange={(e) => setSafePayOptIn(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 border-slate-300"
                      />
                      <div className="text-xs">
                        <span className="font-black text-slate-900 block">
                          신규 바이어 안심결제(첫 3회) 인증 프로그램 신청하기
                        </span>
                        <span className="text-[11px] text-slate-500">
                          지금 결제되지 않으며, 실제 첫 발주 시에만 안심결제 옵션이 활성화됩니다.
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                        safePayOptIn
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {safePayOptIn ? "신청됨" : "미신청"}
                    </span>
                  </label>
                </div>
              </div>
            </section>

            {/* ---------------- SECTION 3: 약관 동의 & 가입 제출 ---------------- */}
            <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 text-blue-600 rounded border-slate-300"
                />
                <div className="space-y-1">
                  <span className="font-extrabold text-slate-900 block">
                    [필수] 셀프바이어 구매자 이용약관 및 신뢰 배지 검증용 백데이터 수집·이용에 동의합니다.
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    ※ 입력하신 사업자 정보 및 매출·플레이스 증빙 백데이터는 셀프바이어 운영관리자 배지 검증에만 사용되며,
                    공급사(Seller)에게는 사장님이 <strong>노출 ON</strong>으로 선택한 배지 형태로만 안전하게 표시됩니다.
                  </span>
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-base shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? "신뢰 배지 및 회원 백데이터 등록 중..."
                    : "구매자 회원가입 완료 및 신뢰 배지 발급받기"}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </section>
          </div>

          {/* ======================== RIGHT: 실시간 셀러 화면 미리보기 (5 cols Sticky) ======================== */}
          <aside className="lg:col-span-5 lg:sticky lg:top-36 space-y-5">
            {/* 1. 실시간 셀러(공급사) 노출 카드 미리보기 */}
            <div className="bg-slate-900 text-white rounded-3xl border border-slate-800 shadow-xl overflow-hidden">
              <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-black text-slate-100">
                    공급사(Seller) 화면 실시간 미리보기
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 font-bold">
                  LIVE PREVIEW
                </span>
              </div>

              <div className="p-5 space-y-5">
                {/* 견적 노출 우선순위 게이지 */}
                <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300">견적 노출 가산점 (신뢰도)</span>
                    <span className="font-black text-emerald-400 text-base tabular-nums">
                      {exposureScore}점 <span className="text-[11px] text-slate-400">/ 100</span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-400 to-emerald-400 transition-all duration-300"
                      style={{ width: `${exposureScore}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {exposureScore >= 85
                      ? "🔥 최상위 추천 매장 등급! 공급사 특가·긴급 재고 물량이 최우선 노출됩니다."
                      : exposureScore >= 60
                        ? "✨ 우수 신뢰 매장! 배지를 더 활성화하면 견적 제안이 더 빠르게 도착합니다."
                        : "💡 신뢰 배지 노출을 켜면 공급사의 대금 불안이 해소되어 견적 수신율이 크게 올라갑니다."}
                  </p>
                </div>

                {/* 실제 셀러 화면에 노출될 매장 프로필 카드 */}
                <div className="bg-white text-slate-900 rounded-2xl p-5 space-y-4 shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-black border border-blue-200">
                          {cuisine}
                        </span>
                        {businessVerified && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                            {taxType}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-black text-slate-950 mt-1.5">
                        {restaurantName.trim() || "매장 상호명 (입력 대기중)"}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {region} · 월 식자재 {monthlySpend}
                      </p>
                    </div>
                  </div>

                  {/* 노출 배지 영역 */}
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      셀프바이어 검증 신뢰 배지 ({previewBadges.length}개 노출 중)
                    </span>

                    <div className="flex flex-wrap gap-1.5">
                      {/* 배지 1: 영업 연차 (주황) */}
                      {badgeExposure.operating_years ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black ${BUYER_BADGE_STYLES.operating_years}`}
                        >
                          <Building2 className="w-3 h-3" />
                          영업 {operatingYears}년차
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-400 text-[10px] font-semibold line-through">
                          영업 연차 비공개
                        </span>
                      )}

                      {/* 배지 2: 활성화 매장 (빨강) */}
                      {badgeExposure.active_store ? (
                        isActiveStoreEligible ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black ${BUYER_BADGE_STYLES.active_store}`}
                          >
                            <Flame className="w-3 h-3" />
                            활성화 매장 (리뷰 {naverReviewCount.toLocaleString()}+)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-50 text-slate-400 border border-dashed border-slate-300 text-[10px] font-semibold">
                            활성화 매장 (리뷰 3,000+ 연동 필요)
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-400 text-[10px] font-semibold line-through">
                          활성화 매장 비공개
                        </span>
                      )}

                      {/* 배지 3: 5억 단위 비비드 컬러 매출 배지 (노/파/남/보) */}
                      {badgeExposure.revenue_tier ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black ${revenueStyle.badgeClass}`}
                        >
                          <span className={`w-2 h-2 rounded-full ${revenueStyle.dotClass}`} />
                          연매출 {lastYearRevenueTier}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-400 text-[10px] font-semibold line-through">
                          매출 구간 비공개
                        </span>
                      )}

                      {/* 배지 4: 안심결제 인증 (초록) */}
                      {badgeExposure.safe_pay && safePayOptIn && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black ${BUYER_BADGE_STYLES.safe_pay}`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          안심결제 진행 예정 (0/3회)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>결제 조건: {safePayOptIn ? "초기 3회 안심결제 지원" : "월말정산"}</span>
                    <span className="text-blue-600 font-extrabold">견적 제안 가능 →</span>
                  </div>
                </div>

                {/* 관리자 백데이터 적재 안내 */}
                <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/70 text-[11px] text-slate-300 space-y-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-white">
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>수집 백데이터 → 운영관리자 명부 자동 연동</span>
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    입력하신 사업자번호, 과세유형, 개업일, 네이버 플레이스 URL·리뷰 수, 직전년도 매출 구간,
                    안심결제 신청 상태 및 배지 노출 설정값은{" "}
                    <Link href="/admin/members" className="text-blue-400 underline font-bold">
                      관리자 회원명부(/admin/members)
                    </Link>
                    에 실시간 적재되어 배지 심사 및 엑셀(.xlsx) 관리에 활용됩니다.
                  </p>
                </div>
              </div>
            </div>

            {/* 2. 배지 기준 요약 가이드 카드 */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-xs font-black text-slate-900">
                <Info className="w-4 h-4 text-blue-600" />
                <span>셀프바이어 4대 신뢰 배지 발급 기준</span>
              </div>
              <ul className="space-y-2 text-[11px] text-slate-600">
                <li className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-orange-500 mt-1 shrink-0" />
                  <span>
                    <strong className="text-slate-900">영업 X년차 (주황):</strong> 사업자등록증 개업일 기준 자동 산출
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-600 mt-1 shrink-0" />
                  <span>
                    <strong className="text-slate-900">활성화 매장 (빨강):</strong> 네이버 플레이스 연동 리뷰 3,000개 이상
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-700 mt-1 shrink-0" />
                  <span>
                    <strong className="text-slate-900">작년 매출액 (노·파·남·보):</strong> 5억 단위 구간별 비비드 컬러 배지
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-600 mt-1 shrink-0" />
                  <span>
                    <strong className="text-slate-900">안심결제 인증 (초록):</strong> 신규 바이어 첫 3회 안심결제 완료 시 부여
                  </span>
                </li>
              </ul>
            </div>
          </aside>
        </form>
      </div>

      {/* 휴대폰 SMS 인증번호 시뮬레이션 모달 (외부 SMS API 연동 전 테스트 모드) */}
      {smsAlert && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600 mx-auto">
              <Smartphone className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-900">SMS 인증번호가 발송되었습니다</h3>
              <p className="text-xs text-slate-500">
                {phone} 번호로 6자리 인증번호가 전송되었습니다.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-1">
              <span className="text-[11px] text-slate-400">인증번호 (API 연동 전 테스트 모드)</span>
              <p className="text-2xl font-mono font-black text-blue-600 tracking-widest">
                {smsAlert}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPhoneInputCode(smsAlert);
                setIsPhoneVerified(true);
                setIsVerifyingPhone(false);
                setSmsAlert(null);
              }}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
            >
              인증번호 자동 입력 및 인증 완료
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
