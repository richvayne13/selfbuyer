"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { registerUser, isEmailRegistered } from "@/lib/auth-storage";
import { signUpWithSupabaseEmail } from "@/lib/supabase-auth";
import { createClient } from "@/lib/supabase/client";
import { useRole } from "@/contexts/RoleContext";
import {
  Truck,
  ShieldCheck,
  CheckCircle2,
  Building2,
  Phone,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Timer,
} from "lucide-react";

const CATEGORY_OPTIONS = [
  "축산/육류",
  "채소/농산",
  "수산물",
  "유제품/치즈",
  "소스/공산품",
  "베이커리",
  "포장/배달용기",
];

const REGION_OPTIONS = [
  "서울 전역",
  "서울 종로/중구 (익선동 포함)",
  "서울 강남/서초/송파",
  "서울 마포/영등포",
  "경기 성남/하남/광주",
  "경기 일산/고양/파주",
  "인천/부천",
  "충북 청주/대전",
];

export default function SupplierRegisterPage() {
  const router = useRouter();
  const { setCurrentUser } = useRole();

  // 폼 입력 상태
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [bizNumber, setBizNumber] = useState("");
  const [repName, setRepName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>(["축산/육류"]);
  const [selectedRegions, setSelectedRegions] = useState<string[]>(["서울 전역"]);
  const [trucks, setTrucks] = useState<number>(3);
  const [moq, setMoq] = useState("10만원");
  const [agreed, setAgreed] = useState(true);

  // 이메일 인증 상태
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [inputCode, setInputCode] = useState("");
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [timeLeft, setTimeLeft] = useState(180);
  const [emailAlert, setEmailAlert] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // 3분 카운트다운 타이머
  useEffect(() => {
    let timer: any;
    if (isVerifying && timeLeft > 0 && !isEmailVerified) {
      timer = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      setIsVerifying(false);
    }
    return () => clearInterval(timer);
  }, [isVerifying, timeLeft, isEmailVerified]);

  const handleSendVerificationCode = () => {
    if (!email.trim() || !email.includes("@")) {
      setErrorMsg("유효한 이메일 주소를 입력해 주세요.");
      return;
    }
    if (isEmailRegistered(email)) {
      setErrorMsg("이미 등록된 유통사(이메일) 계정입니다. 로그인 페이지를 이용해 주세요.");
      return;
    }
    setErrorMsg(null);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setVerificationCode(code);
    setIsVerifying(true);
    setTimeLeft(180);
    setIsEmailVerified(false);

    setEmailAlert(
      `[견적식탁 인증메일 발송 안내]\n\n${email} 주소로 6자리 인증번호가 발송되었습니다.\n\n👉 인증번호: [ ${code} ]\n(유효시간 3분)`
    );
  };

  const handleConfirmCode = () => {
    if (inputCode.trim() === verificationCode) {
      setIsEmailVerified(true);
      setIsVerifying(false);
      setErrorMsg(null);
    } else {
      setErrorMsg("인증번호가 일치하지 않습니다. 다시 확인해 주세요.");
    }
  };

  const toggleCategory = (cat: string) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleRegion = (reg: string) => {
    setSelectedRegions((prev) =>
      prev.includes(reg) ? prev.filter((r) => r !== reg) : [...prev, reg]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg("아이디(이메일)와 비밀번호를 모두 입력해 주세요.");
      return;
    }
    if (!isEmailVerified) {
      setErrorMsg("이메일 인증을 완료해 주세요.");
      return;
    }
    if (password !== passwordConfirm) {
      setErrorMsg("비밀번호가 일치하지 않습니다. 다시 확인해 주세요.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("비밀번호는 최소 6자 이상이어야 합니다.");
      return;
    }
    if (!companyName.trim()) {
      setErrorMsg("유통사 상호명을 입력해 주세요.");
      return;
    }
    if (!bizNumber.trim()) {
      setErrorMsg("사업자등록번호를 입력해 주세요.");
      return;
    }
    if (selectedCats.length === 0) {
      setErrorMsg("주력 취급 식자재 품목을 최소 1개 이상 선택해 주세요.");
      return;
    }
    if (!agreed) {
      setErrorMsg("필수 이용약관에 동의해 주세요.");
      return;
    }

    // 1. 실제 Supabase Auth 계정 생성 (auth.users + public.profiles)
    const sbSignup = await signUpWithSupabaseEmail({
      email: email.trim(),
      password,
      role: "SUPPLIER",
      companyName: companyName.trim(),
      businessNumber: bizNumber.trim(),
      phone: phone.trim(),
      representative: repName.trim() || companyName.trim(),
      address: `${selectedRegions[0] || "서울"} 물류센터`,
      region: selectedRegions[0] || "서울",
      supplyCategories: selectedCats,
      deliveryRegions: selectedRegions,
    });

    if (!sbSignup.success) {
      setErrorMsg(sbSignup.error || "Supabase Auth 회원가입 중 오류가 발생했습니다.");
      return;
    }

    const regResult = registerUser({
      email: email.trim(),
      password: "supabase-auth-managed",
      name: companyName.trim(),
      role: "SUPPLIER",
      badge: selectedCats[0] + " 전문",
      description: `${selectedRegions.join(", ")} / ${selectedCats.join(", ")} 전문 공급`,
      businessNumber: bizNumber.trim(),
      representative: repName.trim() || companyName.trim(),
      phone: phone.trim(),
      address: `${selectedRegions[0] || "서울"} 물류센터`,
      categories: selectedCats,
      regions: selectedRegions,
      trucks: Number(trucks) || 1,
      moq: moq || "10만원",
      moqAmount: parseInt(moq.replace(/[^0-9]/g, "") || "10") * 10000,
      trustScore: 100,
      isHaccp: true,
      status: "ACTIVE",
    });

    if (!regResult.success || !regResult.user) {
      setErrorMsg(regResult.error || "가입 중 오류가 발생했습니다.");
      return;
    }

    // 2. Supabase members_registry 실시간 동기화
    try {
      const supabase = createClient();
      await supabase.from("members_registry").upsert(
        {
          ...(sbSignup.authUserId ? { id: sbSignup.authUserId } : {}),
          role: "SUPPLIER",
          email: regResult.user.email.trim().toLowerCase(),
          company_name: regResult.user.name,
          representative: regResult.user.representative,
          business_number: regResult.user.businessNumber,
          phone: regResult.user.phone,
          address: regResult.user.address,
          region: selectedRegions[0] || "서울",
          supply_categories: selectedCats,
          delivery_regions: selectedRegions,
          refrigerated_trucks: Number(trucks) || 1,
          moq_amount: parseInt(moq.replace(/[^0-9]/g, "") || "10") * 10000,
          trust_score: 100,
          is_haccp: true,
          status: "ACTIVE",
        },
        { onConflict: "email" }
      );
    } catch {
      // ignore fallback
    }

    setCurrentUser({
      ...regResult.user,
      id: sbSignup.authUserId || regResult.user.id,
    });
    setIsSuccess(true);

    setTimeout(() => {
      router.push("/mypage");
    }, 1500);
  };

  if (isSuccess) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <div className="bg-[#22252a] rounded-3xl border border-zinc-800 p-8 text-white max-w-md w-full text-center space-y-4 shadow-xl">
          <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-black text-white">
            판매자 회원가입이 완료되었습니다!
          </h2>
          <p className="text-sm text-zinc-300">
            <strong>{companyName}</strong> 계정으로 자동 로그인되었습니다.<br />
            유통사 마이페이지로 이동합니다...
          </p>
          <div className="pt-2">
            <Link
              href="/mypage"
              className="inline-flex items-center space-x-1.5 px-6 py-3 rounded-xl bg-emerald-600 text-white font-bold text-xs"
            >
              <span>내 마이페이지 바로가기</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#181a1d] text-zinc-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto bg-[#22252a] rounded-3xl border border-zinc-800 shadow-xl overflow-hidden text-zinc-100">
        {/* 상단 헤더 */}
        <div className="bg-[#1a1d22] border-b border-zinc-800 text-white p-6 sm:p-8">
          <div className="flex items-center space-x-2 text-emerald-400 text-xs font-bold mb-1">
            <Truck className="w-4 h-4" />
            <span>식자재 직거래 파트너 입점</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black">
            판매자(식자재 유통사) 회원가입
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            가입비 0원, 중개 수수료 0원! 등록 즉시 외식업 사장님들의 실시간 입찰 요청서에 참여하세요.
          </p>
        </div>

        {/* 가입 폼 */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-8">
          {errorMsg && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="font-semibold">{errorMsg}</span>
            </div>
          )}

          {/* 1. 로그인 계정 정보 & 이메일 인증 */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 pb-2 border-b border-zinc-800">
              <Mail className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-black text-white">
                1. 로그인 계정 정보 &amp; 이메일 인증
              </h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-zinc-200 mb-1">
                  이메일 주소 (아이디) <span className="text-rose-500">*</span>
                </label>
                <div className="flex space-x-2">
                  <input
                    type="email"
                    required
                    disabled={isEmailVerified}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="예: food@supplier.co.kr"
                    className="flex-1 p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm disabled:bg-zinc-800"
                  />
                  <button
                    type="button"
                    disabled={isEmailVerified}
                    onClick={handleSendVerificationCode}
                    className="px-4 py-3 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-xs whitespace-nowrap disabled:bg-emerald-600 disabled:cursor-not-allowed transition-colors"
                  >
                    {isEmailVerified ? "✓ 인증완료" : isVerifying ? "인증번호 재발송" : "인증번호 발송"}
                  </button>
                </div>
              </div>

              {/* 이메일 인증코드 입력창 */}
              {isVerifying && !isEmailVerified && (
                <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-indigo-900">
                      인증번호 6자리를 입력해 주세요.
                    </span>
                    <span className="font-mono font-bold text-rose-600 flex items-center">
                      <Timer className="w-3.5 h-3.5 mr-1" />
                      {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
                    </span>
                  </div>
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={inputCode}
                      onChange={(e) => setInputCode(e.target.value)}
                      placeholder="6자리 숫자"
                      className="flex-1 p-2.5 rounded-lg border border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-400 font-mono text-center tracking-widest text-base font-bold bg-[#181a1d]"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmCode}
                      className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                    >
                      인증 확인
                    </button>
                  </div>
                </div>
              )}

              {isEmailVerified && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>이메일 주소({email}) 인증이 성공적으로 완료되었습니다.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-zinc-200 mb-1">
                    비밀번호 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="6자리 이상 입력"
                    className="w-full p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-200 mb-1">
                    비밀번호 확인 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    placeholder="비밀번호 재입력"
                    className="w-full p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. 유통사 사업자 정보 */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 pb-2 border-b border-zinc-800">
              <Building2 className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-black text-white">
                2. 유통사 사업자 정보
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-zinc-200 mb-1">
                  상호명 (유통사 이름) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="예: (주)한결축산 유통"
                  className="w-full p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-200 mb-1">
                  사업자등록번호 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={bizNumber}
                  onChange={(e) => setBizNumber(e.target.value)}
                  placeholder="예: 123-45-67890"
                  className="w-full p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-200 mb-1">
                  대표자 성명
                </label>
                <input
                  type="text"
                  value={repName}
                  onChange={(e) => setRepName(e.target.value)}
                  placeholder="예: 홍길동"
                  className="w-full p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-200 mb-1">
                  담당자 연락처 (휴대폰)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="예: 010-1234-5678"
                  className="w-full p-3 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                />
              </div>
            </div>
          </div>

          {/* 3. 취급 품목 및 물류 인프라 */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 pb-2 border-b border-zinc-800">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-black text-white">
                3. 취급 품목 및 배송 인프라
              </h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-zinc-200 mb-1.5">
                  주력 취급 식자재 품목 (다중 선택 가능) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-all ${
                        selectedCats.includes(cat)
                          ? "bg-indigo-50 border-indigo-500 text-indigo-700"
                          : "bg-[#181a1d] border-zinc-700 text-zinc-300 hover:bg-[#181a1d]"
                      }`}
                    >
                      {selectedCats.includes(cat) ? "✓ " : ""}{cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-200 mb-1.5">
                  배송 가능 권역 (다중 선택 가능)
                </label>
                <div className="flex flex-wrap gap-2">
                  {REGION_OPTIONS.map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => toggleRegion(reg)}
                      className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-all ${
                        selectedRegions.includes(reg)
                          ? "bg-indigo-50 border-indigo-500 text-indigo-700"
                          : "bg-[#181a1d] border-zinc-700 text-zinc-300 hover:bg-[#181a1d]"
                      }`}
                    >
                      {selectedRegions.includes(reg) ? "✓ " : ""}{reg}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-zinc-200 mb-1">
                    보유 냉장·냉동 탑차 대수
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={trucks}
                    onChange={(e) => setTrucks(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-200 mb-1">
                    1회 최소주문금액(MOQ)
                  </label>
                  <input
                    type="text"
                    value={moq}
                    onChange={(e) => setMoq(e.target.value)}
                    placeholder="예: 10만원 (무료배송)"
                    className="w-full p-2.5 rounded-xl border border-zinc-700 focus:outline-none focus:border-indigo-500 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 약관 동의 */}
          <div className="p-4 rounded-2xl bg-[#181a1d] border border-zinc-800 space-y-2 text-xs">
            <label className="flex items-center space-x-2 cursor-pointer font-bold text-gray-800">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-4 h-4 text-emerald-400 rounded border-zinc-700"
              />
              <span>[필수] 견적식탁 판매자 이용약관 및 정산 정책에 동의합니다.</span>
            </label>
            <p className="text-[11px] text-zinc-400 pl-6">
              ※ 견적식탁은 유통사와 식당 간의 거래에 중개 수수료를 부과하지 않으며, 결제 및 세금계산서는 양자 직거래로 발행됩니다.
            </p>
          </div>

          {/* 제출 버튼 */}
          <button
            type="submit"
            className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base shadow-lg transition-all"
          >
            판매자 회원가입 완료 및 시작하기 →
          </button>

          <div className="text-center text-xs text-zinc-500">
            이미 계정이 있으신가요?{" "}
            <Link href="/login" className="text-emerald-400 font-bold hover:underline">
              로그인하기
            </Link>
          </div>
        </form>
      </div>

      {/* 이메일 발송 시뮬레이션 알림 모달 */}
      {emailAlert && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#181a1d] rounded-3xl max-w-sm w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95 space-y-4">
            <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center text-emerald-400 mx-auto">
              <Mail className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-white">
                인증 메일이 발송되었습니다
              </h3>
              <p className="text-xs text-zinc-400">
                입력하신 이메일로 6자리 인증코드가 전송되었습니다.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#181a1d] border border-zinc-800 text-center space-y-1">
              <span className="text-[11px] text-zinc-500">인증번호</span>
              <p className="text-2xl font-mono font-black text-emerald-400 tracking-widest">
                {verificationCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInputCode(verificationCode);
                setEmailAlert(null);
              }}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-colors"
            >
              인증번호 자동 입력 및 닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
