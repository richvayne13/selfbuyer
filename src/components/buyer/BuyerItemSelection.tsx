"use client";

import React, { useState } from "react";
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Plus,
  X,
  Sparkles,
  Lock,
  CheckCircle2,
  ClipboardList,
  AlertCircle,
} from "lucide-react";

export interface SelectedPurchaseItem {
  category: string;
  itemName: string;
  isCustom?: boolean;
  defaultBrand?: string;
  defaultGrade?: string;
}

// 배민 앱 스타일 원형 카테고리 그리드 (현재 육류 우선 오픈)
const CATEGORY_CIRCLES = [
  {
    id: "육류",
    label: "육류",
    sub: "소고기·돼지고기·수입육",
    icon: "🥩",
    available: true,
    badge: "우선 오픈",
  },
  {
    id: "수산/해산물",
    label: "수산·해산물",
    sub: "연어·새우·조개류",
    icon: "🐟",
    available: false,
    badge: "오픈 예정",
  },
  {
    id: "채소/농산",
    label: "채소·농산",
    sub: "가락시장 직송 야채",
    icon: "🥬",
    available: false,
    badge: "오픈 예정",
  },
  {
    id: "유제품/치즈",
    label: "유제품·치즈",
    sub: "버터·생크림·치즈",
    icon: "🧀",
    available: false,
    badge: "오픈 예정",
  },
  {
    id: "소스/양념",
    label: "소스·양념",
    sub: "업소용 소스·향신료",
    icon: "🧂",
    available: false,
    badge: "오픈 예정",
  },
  {
    id: "면/곡류",
    label: "면·곡류",
    sub: "파스타면·쌀·밀가루",
    icon: "🍝",
    available: false,
    badge: "오픈 예정",
  },
  {
    id: "식용유/공산품",
    label: "식용유·공산품",
    sub: "대용량 오일·부자재",
    icon: "🫗",
    available: false,
    badge: "오픈 예정",
  },
  {
    id: "음료/주류",
    label: "음료·주류",
    sub: "탄산·에이드·시럽",
    icon: "🍷",
    available: false,
    badge: "오픈 예정",
  },
];

// 육류 하위 품목 프리셋
const MEAT_ITEM_GROUPS = [
  {
    groupName: "소고기 · 스테이크 / 구이 인기 부위",
    items: [
      { name: "살치", hint: "엑셀/초이스·프라임 인기", defaultBrand: "엑셀(EXCEL)", defaultGrade: "초이스(Choice)" },
      { name: "차돌박이", hint: "미국산/국내산 세절", defaultBrand: "상관없음", defaultGrade: "초이스(Choice)" },
      { name: "채끝", hint: "스트립로인/스테이크", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "알목심 (척아이롤)", hint: "구이·로스·스테이크", defaultBrand: "엑셀(EXCEL)", defaultGrade: "프라임(Prime)" },
      { name: "안심 (텐더로인)", hint: "호주산 AMH/미국산", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "부채살", hint: "스테이크·구이용", defaultBrand: "상관없음", defaultGrade: "초이스(Choice)" },
      { name: "등심 (립아이)", hint: "꽃등심·채끝등심", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "우삼겹", hint: "세절팩/대패", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "갈비살 / LA갈비", hint: "구이·양념용", defaultBrand: "상관없음", defaultGrade: "초이스(Choice)" },
      { name: "양지 / 사태", hint: "국밥·수육·육수용", defaultBrand: "상관없음", defaultGrade: "상관없음" },
    ],
  },
  {
    groupName: "돼지고기 · 한돈 / 수입 돈육",
    items: [
      { name: "삼겹살", hint: "한돈/수입 생·냉동", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "목살", hint: "구이·수육용", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "항정살", hint: "특수 구이 부위", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "가브리살", hint: "등심덧살", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "앞다리살 / 뒷다리살", hint: "제육·찌개·다짐육", defaultBrand: "상관없음", defaultGrade: "상관없음" },
      { name: "등갈비 / 갈매기살", hint: "구이·바비큐", defaultBrand: "상관없음", defaultGrade: "상관없음" },
    ],
  },
];

interface BuyerItemSelectionProps {
  initialSelectedItems?: SelectedPurchaseItem[];
  onProceedToPR: (items: SelectedPurchaseItem[]) => void;
  onBackToSignup?: () => void;
}

export function BuyerItemSelection({
  initialSelectedItems = [],
  onProceedToPR,
  onBackToSignup,
}: BuyerItemSelectionProps) {
  const [subStep, setSubStep] = useState<1 | 2>(1);
  const [selectedCategory, setSelectedCategory] = useState<string>("육류");
  const [comingSoonNotice, setComingSoonNotice] = useState<string | null>(null);

  const [selectedItems, setSelectedItems] = useState<SelectedPurchaseItem[]>(
    initialSelectedItems.length > 0
      ? initialSelectedItems
      : [
          {
            category: "육류",
            itemName: "살치",
            defaultBrand: "엑셀(EXCEL)",
            defaultGrade: "초이스(Choice)",
          },
          {
            category: "육류",
            itemName: "차돌박이",
            defaultBrand: "상관없음",
            defaultGrade: "초이스(Choice)",
          },
          {
            category: "육류",
            itemName: "채끝",
            defaultBrand: "상관없음",
            defaultGrade: "상관없음",
          },
        ]
  );

  const [customItemInput, setCustomItemInput] = useState("");
  const [itemError, setItemError] = useState<string | null>(null);

  const handleCategoryClick = (cat: (typeof CATEGORY_CIRCLES)[number]) => {
    if (!cat.available) {
      setComingSoonNotice(
        `[${cat.label}] 카테고리는 순차 오픈 예정입니다. 현재는 [육류] 카테고리를 우선 선택해 견적을 받으실 수 있습니다.`
      );
      return;
    }
    setComingSoonNotice(null);
    setSelectedCategory(cat.id);
  };

  const togglePresetItem = (item: {
    name: string;
    defaultBrand?: string;
    defaultGrade?: string;
  }) => {
    setItemError(null);
    setSelectedItems((prev) => {
      const exists = prev.some((p) => p.itemName === item.name && p.category === selectedCategory);
      if (exists) {
        return prev.filter((p) => !(p.itemName === item.name && p.category === selectedCategory));
      }
      return [
        ...prev,
        {
          category: selectedCategory,
          itemName: item.name,
          isCustom: false,
          defaultBrand: item.defaultBrand || "상관없음",
          defaultGrade: item.defaultGrade || "상관없음",
        },
      ];
    });
  };

  const handleAddCustomItem = () => {
    const trimmed = customItemInput.trim();
    if (!trimmed) return;
    setItemError(null);
    if (selectedItems.some((p) => p.itemName.toLowerCase() === trimmed.toLowerCase())) {
      setItemError(`"${trimmed}" 품목은 이미 선택되어 있습니다.`);
      return;
    }
    setSelectedItems((prev) => [
      ...prev,
      {
        category: selectedCategory,
        itemName: trimmed,
        isCustom: true,
        defaultBrand: "상관없음",
        defaultGrade: "상관없음",
      },
    ]);
    setCustomItemInput("");
  };

  const handleRemoveItem = (itemName: string) => {
    setSelectedItems((prev) => prev.filter((p) => p.itemName !== itemName));
  };

  const handleCompleteStep2 = () => {
    if (selectedItems.length === 0) {
      setItemError("최소 1개 이상의 품목을 선택하거나 직접 입력해 주세요.");
      return;
    }
    onProceedToPR(selectedItems);
  };

  return (
    <div className="min-h-[75vh] bg-slate-50/70 pb-20">
      {/* 상단 헤더 & 3스텝 진행 표시 */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>구매자(SELFBUYER) 화면 2 · 구매하고자 하는 품목 설정</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
                {subStep === 1
                  ? "어떤 카테고리의 식자재 견적이 필요하신가요?"
                  : `${selectedCategory} 중 견적받을 품목을 모두 골라주세요`}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {subStep === 1
                  ? "카테고리를 선택하면 세부 품목을 고르고, 바로 구매요청서(PR)를 작성할 수 있습니다."
                  : "원하시는 부위·품목을 체크하시거나, 리스트에 없으면 하단 [이외의 품목] 칸에 직접 입력해 추가하세요."}
              </p>
            </div>

            {onBackToSignup && (
              <button
                type="button"
                onClick={onBackToSignup}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>화면 1 (가입/배지)</span>
              </button>
            )}
          </div>

          {/* Step 1 -> Step 2 -> Step 3 프로그레스 스텝퍼 */}
          <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-4 text-xs">
            <button
              type="button"
              onClick={() => setSubStep(1)}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                subStep === 1
                  ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                  : "bg-blue-50/70 text-blue-900 border-blue-200"
              }`}
            >
              <span className="text-[10px] font-black uppercase opacity-80 block">STEP 1</span>
              <span className="font-black text-xs sm:text-sm">품목 카테고리 선정</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedCategory) setSubStep(2);
              }}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                subStep === 2
                  ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                  : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <span className="text-[10px] font-black uppercase opacity-80 block">STEP 2</span>
              <span className="font-black text-xs sm:text-sm">세부 품목 &amp; 직접 입력</span>
            </button>

            <div className="p-3 rounded-2xl border bg-slate-50 text-slate-400 border-slate-200">
              <span className="text-[10px] font-black uppercase block">STEP 3 (화면 3)</span>
              <span className="font-bold text-xs sm:text-sm">구매요청서(PR) 자동 반영</span>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SUBSTEP 1: 배민 스타일 원형 카테고리 선택 ==================== */}
      {subStep === 1 && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 space-y-8">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-10 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-black text-slate-900">견적받을 품목 카테고리 선택</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  현재는 <strong className="text-blue-600">육류</strong> 카테고리를 우선 지원하며,
                  나머지 카테고리는 순차 확대 예정입니다.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-extrabold self-start">
                <Sparkles className="w-3.5 h-3.5" />
                선택됨: {selectedCategory}
              </span>
            </div>

            {comingSoonNotice && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{comingSoonNotice}</span>
              </div>
            )}

            {/* 배민 스타일 원형 아이콘 그리드 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 sm:gap-7 py-2">
              {CATEGORY_CIRCLES.map((cat) => {
                const isSelected = selectedCategory === cat.id && cat.available;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryClick(cat)}
                    className={`group flex flex-col items-center text-center p-4 rounded-3xl border-2 transition-all cursor-pointer relative ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/50 shadow-md scale-[1.02]"
                        : cat.available
                          ? "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                          : "border-slate-100 bg-slate-50/60 opacity-60 hover:opacity-80"
                    }`}
                  >
                    {/* 상단 상태 뱃지 */}
                    <span
                      className={`absolute top-2.5 right-2.5 text-[10px] font-black px-2 py-0.5 rounded-full ${
                        cat.available
                          ? "bg-blue-600 text-white"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {cat.badge}
                    </span>

                    {/* 원형 아이콘 */}
                    <div
                      className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center text-4xl sm:text-5xl transition-transform shadow-xs relative mt-2 ${
                        isSelected
                          ? "bg-white ring-4 ring-blue-500/25 scale-105"
                          : cat.available
                            ? "bg-blue-50/80 group-hover:scale-105"
                            : "bg-white border border-slate-200 grayscale"
                      }`}
                    >
                      <span>{cat.icon}</span>
                      {isSelected && (
                        <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-md border-2 border-white">
                          <Check className="w-4 h-4 stroke-[3]" />
                        </span>
                      )}
                      {!cat.available && (
                        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-400 text-white flex items-center justify-center border-2 border-white">
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-black text-slate-900 mt-4">{cat.label}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">{cat.sub}</p>
                  </button>
                );
              })}
            </div>

            {/* 하단 다음 버튼 */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                <strong className="text-slate-900">{selectedCategory}</strong> 카테고리를 선택하셨습니다.
              </p>
              <button
                type="button"
                onClick={() => setSubStep(2)}
                className="px-8 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm sm:text-base shadow-lg shadow-blue-600/20 flex items-center gap-2 transition cursor-pointer"
              >
                <span>다음 (세부 품목 선택)</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUBSTEP 2: 육류 하위 품목 선택 + 이외의 품목 직접 작성 ==================== */}
      {subStep === 2 && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
          {itemError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{itemError}</span>
            </div>
          )}

          {/* 육류 품목 선택 카드 그룹 */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-blue-50 flex items-center justify-center text-2xl">
                  🥩
                </span>
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    {selectedCategory} 세부 품목 선정
                  </h2>
                  <p className="text-xs text-slate-500">
                    매장에서 사용하시는 부위를 클릭해 다중 선택하세요. (브랜드·등급·사용량은 다음 화면에서 설정)
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-black self-start">
                총 {selectedItems.length}개 품목 선택됨
              </span>
            </div>

            {MEAT_ITEM_GROUPS.map((group) => (
              <div key={group.groupName} className="space-y-3">
                <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                  {group.groupName}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {group.items.map((item) => {
                    const checked = selectedItems.some((p) => p.itemName === item.name);
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => togglePresetItem(item)}
                        className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer relative ${
                          checked
                            ? "border-blue-600 bg-blue-50/70 shadow-xs"
                            : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span
                            className={`text-sm font-black ${
                              checked ? "text-blue-900" : "text-slate-900"
                            }`}
                          >
                            {item.name}
                          </span>
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              checked
                                ? "bg-blue-600 text-white"
                                : "border border-slate-300 bg-white"
                            }`}
                          >
                            {checked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </div>
                        <span className="block text-[10px] text-slate-500 mt-1 leading-tight">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* ⭐ 필수 요구사항: 리스트에 없을 시 직접 품목 작성하는 "이외의 품목" 칸 */}
            <div className="p-5 rounded-2xl bg-indigo-50/70 border-2 border-dashed border-indigo-300 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-black text-indigo-950 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-indigo-600" />
                    <span>이외의 품목 (직접 작성)</span>
                  </h3>
                  <p className="text-xs text-indigo-800/80 mt-0.5">
                    위 목록에 없는 특수 부위·가공육·희망 품목이 있다면 직접 입력해 추가하세요.
                  </p>
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                  자유 입력 가능
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customItemInput}
                  onChange={(e) => setCustomItemInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomItem();
                    }
                  }}
                  placeholder="예: 토마호크, 우설, 이베리코 꽃목살, 양갈비 프렌치랙 등 직접 입력"
                  className="flex-1 px-4 py-3 rounded-xl border border-indigo-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-indigo-500 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={handleAddCustomItem}
                  className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>이외의 품목 추가</span>
                </button>
              </div>
            </div>
          </div>

          {/* 하단 선택 품목 요약 & 구매요청서(PR) 이동 액션 바 */}
          <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-blue-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>구매요청서(PR)에 담길 선택 품목 ({selectedItems.length}건)</span>
              </span>
              {selectedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedItems([])}
                  className="text-[11px] text-slate-400 hover:text-rose-300 underline cursor-pointer"
                >
                  전체 해제
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {selectedItems.length === 0 ? (
                <span className="text-xs text-slate-400">
                  아직 선택된 품목이 없습니다. 위에서 품목을 선택하거나 직접 입력해 주세요.
                </span>
              ) : (
                selectedItems.map((item) => (
                  <span
                    key={`${item.category}-${item.itemName}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-white"
                  >
                    <span className="text-blue-300 text-[10px]">{item.category}</span>
                    <span>{item.itemName}</span>
                    {item.isCustom && (
                      <span className="px-1.5 py-0.2 rounded bg-indigo-500/40 text-indigo-200 text-[9px]">
                        직접입력
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.itemName)}
                      className="text-slate-300 hover:text-rose-300 cursor-pointer"
                      aria-label={`${item.itemName} 삭제`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSubStep(1)}
                className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>카테고리 다시 선택</span>
              </button>

              <button
                type="button"
                onClick={handleCompleteStep2}
                className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>선택 완료 · 구매요청서(PR) 작성으로 이동</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
