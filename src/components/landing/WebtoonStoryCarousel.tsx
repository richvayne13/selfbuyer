"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Sparkles } from "lucide-react";

import buyerCut1 from "@/assets/webtoon/buyer-1.jpg";
import buyerCut2 from "@/assets/webtoon/buyer-2.jpg";
import buyerCut3 from "@/assets/webtoon/buyer-3.jpg";
import buyerCut4 from "@/assets/webtoon/buyer-4.jpg";
import supplierCut1 from "@/assets/webtoon/supplier-1.jpg";
import supplierCut2 from "@/assets/webtoon/supplier-2.jpg";
import supplierCut3 from "@/assets/webtoon/supplier-3.jpg";

interface ComicBubble {
  speaker: string;
  text: string;
  align: "left" | "right" | "center";
  tone: "alert" | "panic" | "neutral" | "buyerWin" | "supplierWin";
}

interface WebtoonPanel {
  cut: number;
  tag: string;
  shortTitle: string;
  caption: string;
  imageSrc?: string;
  customScene?: "supplier-finale";
  isFinale?: boolean;
  bubbles: ComicBubble[];
}

const BUYER_PANELS: WebtoonPanel[] = [
  {
    cut: 1,
    tag: "CUT 01 · 갑작스런 통보",
    shortTitle: "단가 인상 당혹",
    caption: "기존 납품처의 단가인상에 대처할 수 없는 당혹스러움",
    imageSrc: buyerCut1.src,
    bubbles: [
      {
        speaker: "기존 납품처",
        text: "사장님, 다음 주부터 단가 인상할게요!!",
        align: "left",
        tone: "alert",
      },
      {
        speaker: "식당 사장님",
        text: "네?! 갑자기 그렇게 올리시면… 💦",
        align: "right",
        tone: "panic",
      },
    ],
  },
  {
    cut: 2,
    tag: "CUT 02 · 높은 벽",
    shortTitle: "대형처 단가 부담",
    caption:
      "그래서 대체업체를 찾아보았지만, 잘 노출되어 있는 대형 거래처들은 단가의 메리트가 적음",
    imageSrc: buyerCut2.src,
    bubbles: [
      {
        speaker: "식당 사장님",
        text: "대체 업체를 찾아봐도 큰 곳들은 단가 메리트가 없네… 😮‍💨",
        align: "left",
        tone: "neutral",
      },
      {
        speaker: "대형 유통사",
        text: "정가 기준이라 추가 할인은 어려워요",
        align: "right",
        tone: "alert",
      },
    ],
  },
  {
    cut: 3,
    tag: "CUT 03 · 시간 부족",
    shortTitle: "미팅·비교 여유 없음",
    caption:
      "수소문해서 인근의 영세한 업자를 찾더라도, 직접 매장에서 일하는 사장님이 거래처와의 미팅을 하고, 견적서를 받아 직접 견적 비교하기엔 시간적으로 여유가 부족함",
    imageSrc: buyerCut3.src,
    bubbles: [
      {
        speaker: "바쁜 사장님",
        text: "매장 일도 바쁜데 미팅에 견적 비교까지 언제 다 해!! ⏰",
        align: "center",
        tone: "panic",
      },
    ],
  },
  {
    cut: 4,
    tag: "CUT 04 · SELFBUYER 해결",
    shortTitle: "원클릭 최적 선정",
    caption:
      "바쁜 일정 속에서도 품목·사용량 등록 한 번으로 여러 전문 도매상 단가를 한눈에 비교하고 최적의 거래처를 선정",
    imageSrc: buyerCut4.src,
    isFinale: true,
    bubbles: [
      {
        speaker: "식당 사장님",
        text: "품목·사용량 한 번만 올렸는데 최저가 견적이 한눈에!! ✨",
        align: "left",
        tone: "buyerWin",
      },
      {
        speaker: "전문 도매상들",
        text: "최적 단가로 바로 납품하겠습니다!",
        align: "right",
        tone: "neutral",
      },
    ],
  },
];

const SUPPLIER_PANELS: WebtoonPanel[] = [
  {
    cut: 1,
    tag: "CUT 01 · 막막한 영업",
    shortTitle: "거래처 발굴 난항",
    caption: "합리적인 단가엔 자신있지만, 거래처 발굴이 어려움",
    imageSrc: supplierCut1.src,
    bubbles: [
      {
        speaker: "유통·공급사",
        text: "품질도 단가도 자신 있는데… 신규 거래처를 어디서 찾지? 🤔",
        align: "center",
        tone: "neutral",
      },
    ],
  },
  {
    cut: 2,
    tag: "CUT 02 · 비용의 역설",
    shortTitle: "마케팅비로 단가 약화",
    caption:
      '어쩔수없이 마케팅과 영업에 비용을 씀으로써, 자신있었던 "합리적인 단가"에서 경쟁력을 잃고 있음.',
    imageSrc: supplierCut2.src,
    bubbles: [
      {
        speaker: "유통·공급사",
        text: "광고비·영업비 쓰다 보니 자신 있던 '합리적 단가'가 무너지네… 💸",
        align: "center",
        tone: "alert",
      },
    ],
  },
  {
    cut: 3,
    tag: "CUT 03 · 발품의 한계",
    shortTitle: "50곳 중 1곳 연락",
    caption:
      "여러 매장을 발로 뛰며 방문해도, 연락이 오는 사장님은 50명중 하나",
    imageSrc: supplierCut3.src,
    bubbles: [
      {
        speaker: "유통·공급사",
        text: "50군데 발로 뛰며 명함 돌려도… 연락 오는 곳은 겨우 한 곳 😓",
        align: "center",
        tone: "panic",
      },
    ],
  },
  {
    cut: 4,
    tag: "CUT 04 · SELFBUYER 해결",
    shortTitle: "영업비 0원 직매칭",
    caption:
      "SELFBUYER에서 별도의 마케팅과 영업 비용없이 직접 거래처를 찾게 되는 SUPPLIER",
    customScene: "supplier-finale",
    isFinale: true,
    bubbles: [
      {
        speaker: "유통·공급사",
        text: "광고·영업비 0원! 자신 있는 단가만으로 바로 거래 성사!! 🚀",
        align: "left",
        tone: "supplierWin",
      },
      {
        speaker: "SELFBUYER 알림",
        text: "권역별 신규 매장 입찰 매칭 완료!",
        align: "right",
        tone: "neutral",
      },
    ],
  },
];

/**
 * SUPPLIER 4컷 전용 웹툰 피날레 벡터 일러스트
 * 앞선 1~3컷의 다크 차콜 폴로 + 에메랄드 카라 캐릭터 및 검정 잉크 웹툰 화풍과 톤앤매너 통일
 */
function SupplierFinaleWebtoonSvg() {
  return (
    <svg
      viewBox="0 0 960 540"
      className="w-full h-full object-cover select-none"
      role="img"
      aria-label="셀프바이어에서 마케팅과 영업 비용 없이 자신 있는 단가로 직접 거래처를 찾고 환하게 웃는 공급사 웹툰 일러스트"
    >
      <defs>
        <linearGradient id="sfBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E3538" />
          <stop offset="32%" stopColor="#26474A" />
          <stop offset="100%" stopColor="#D7ECE8" />
        </linearGradient>
        <linearGradient id="sfBurst" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="sfScreen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
      </defs>

      {/* 배경 */}
      <rect width="960" height="540" fill="url(#sfBg)" />
      {/* 상단 말풍선 전용 깔끔한 헤더 영역 (1~3컷과 통일된 24% 비율) */}
      <rect x="0" y="0" width="960" height="128" fill="#9BBCC4" />
      <line x1="0" y1="128" x2="960" y2="128" stroke="#181C20" strokeWidth="3.5" />

      {/* 피날레 방사형 에메랄드 빛줄기 */}
      <g opacity="0.55">
        <polygon points="500,330 220,128 320,128" fill="url(#sfBurst)" />
        <polygon points="500,330 430,128 560,128" fill="url(#sfBurst)" />
        <polygon points="500,330 670,128 790,128" fill="url(#sfBurst)" />
        <polygon points="500,330 880,128 960,175" fill="url(#sfBurst)" />
      </g>

      {/* 창고 선반 실루엣 (1컷과 연결되는 배경) */}
      <g stroke="#1D242B" strokeWidth="2.5" fill="#B6D3D8" opacity="0.65">
        <rect x="28" y="162" width="135" height="230" rx="4" />
        <line x1="28" y1="238" x2="163" y2="238" />
        <line x1="28" y1="312" x2="163" y2="312" />
        <rect x="44" y="182" width="52" height="54" rx="4" fill="#E3F2F0" />
        <rect x="102" y="196" width="46" height="40" rx="4" fill="#C9E4DF" />
        <rect x="44" y="256" width="98" height="54" rx="4" fill="#D4EBE7" />
      </g>

      {/* 작업 테이블 */}
      <rect x="0" y="420" width="960" height="120" fill="#A9C4CA" stroke="#181C20" strokeWidth="3" />
      <rect x="0" y="420" width="960" height="18" fill="#D5E7EB" stroke="#181C20" strokeWidth="2.5" />

      {/* ===== 왼쪽: 환하게 웃는 공급사 캐릭터 (1~3컷 동일 차콜 폴로 + 에메랄드 카라) ===== */}
      <g transform="translate(155, 162)">
        {/* 몸통 (다크 차콜 폴로셔츠) */}
        <path
          d="M52,188 C52,148 92,135 138,135 C184,135 224,148 228,188 L236,262 L44,262 Z"
          fill="#3A4046"
          stroke="#181C20"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* 왼팔 (엄지척 제스처) */}
        <path
          d="M64,162 L24,220 L66,242 L92,196"
          fill="#3A4046"
          stroke="#181C20"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path d="M26,214 L64,234" stroke="#10B981" strokeWidth="7" strokeLinecap="round" />
        {/* 팔뚝 & 엄지척 손 */}
        <path
          d="M28,220 C12,218 4,200 14,186 L24,164 C28,154 42,158 40,170 L36,184 L54,184 C62,184 64,194 58,200 C62,206 58,216 50,218 Z"
          fill="#FAD4B8"
          stroke="#181C20"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* 오른팔 (노트북을 향해 뻗은 손) */}
        <path
          d="M214,166 L264,218 L244,244 L196,204"
          fill="#3A4046"
          stroke="#181C20"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path d="M242,216 L262,238" stroke="#10B981" strokeWidth="7" strokeLinecap="round" />
        <ellipse cx="268" cy="238" rx="18" ry="13" fill="#FAD4B8" stroke="#181C20" strokeWidth="3" />

        {/* 앞치마 (슬레이트 그레이) */}
        <path
          d="M84,174 L192,174 L204,262 L72,262 Z"
          fill="#90A4AE"
          stroke="#181C20"
          strokeWidth="3"
        />
        <line x1="94" y1="138" x2="94" y2="174" stroke="#181C20" strokeWidth="3.2" />
        <line x1="182" y1="138" x2="182" y2="174" stroke="#181C20" strokeWidth="3.2" />

        {/* 에메랄드 카라 */}
        <path
          d="M104,132 L138,164 L172,132 L162,122 L138,142 L114,122 Z"
          fill="#10B981"
          stroke="#181C20"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* 단추 플래킷 */}
        <rect x="131" y="152" width="14" height="32" rx="3" fill="#10B981" stroke="#181C20" strokeWidth="2.4" />
        <circle cx="138" cy="162" r="2.2" fill="#181C20" />
        <circle cx="138" cy="174" r="2.2" fill="#181C20" />

        {/* 목 */}
        <rect x="122" y="106" width="32" height="32" rx="10" fill="#F2C2A2" stroke="#181C20" strokeWidth="3" />

        {/* 귀 */}
        <ellipse cx="92" cy="76" rx="9" ry="13" fill="#FAD4B8" stroke="#181C20" strokeWidth="3" />
        <ellipse cx="184" cy="76" rx="9" ry="13" fill="#FAD4B8" stroke="#181C20" strokeWidth="3" />

        {/* 얼굴 */}
        <path
          d="M95,56 C95,28 181,28 181,56 L181,82 C181,108 158,122 138,122 C118,122 95,108 95,82 Z"
          fill="#FAD4B8"
          stroke="#181C20"
          strokeWidth="3.2"
        />

        {/* 짧은 검정 헤어 (1~3컷 동일 헤어라인) */}
        <path
          d="M90,66 C86,30 112,12 142,14 C172,16 192,34 186,66 C181,48 168,42 158,46 L152,36 L142,48 L132,36 L120,48 L108,42 C102,48 96,56 90,66 Z"
          fill="#262A30"
          stroke="#181C20"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* 환하게 웃는 눈썹 & 눈 */}
        <path d="M108,58 Q118,52 128,58" fill="none" stroke="#181C20" strokeWidth="3" strokeLinecap="round" />
        <path d="M148,58 Q158,52 168,58" fill="none" stroke="#181C20" strokeWidth="3" strokeLinecap="round" />
        <path d="M109,74 Q119,64 129,74" fill="none" stroke="#181C20" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M147,74 Q157,64 167,74" fill="none" stroke="#181C20" strokeWidth="3.4" strokeLinecap="round" />

        {/* 볼 홍조 */}
        <ellipse cx="109" cy="86" rx="8" ry="4.5" fill="#F87171" opacity="0.35" />
        <ellipse cx="167" cy="86" rx="8" ry="4.5" fill="#F87171" opacity="0.35" />

        {/* 코 & 활짝 웃는 입 */}
        <path d="M138,76 L136,86 L141,87" fill="none" stroke="#181C20" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M120,94 Q138,112 156,94 Z"
          fill="#FFFFFF"
          stroke="#181C20"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
      </g>

      {/* ===== 오른쪽: 셀프바이어 에메랄드 대시보드 & 실시간 매장 매칭 ===== */}
      <g transform="translate(468, 174)">
        {/* 모니터/노트북 프레임 */}
        <rect x="0" y="0" width="388" height="236" rx="18" fill="url(#sfScreen)" stroke="#181C20" strokeWidth="3.5" />
        <rect x="14" y="14" width="360" height="208" rx="10" fill="#0B1320" stroke="#10B981" strokeWidth="2" />

        {/* 상단 미니바 */}
        <rect x="14" y="14" width="360" height="32" rx="8" fill="#132234" />
        <circle cx="32" cy="30" r="4.5" fill="#34D399" />
        <circle cx="46" cy="30" r="4.5" fill="#60A5FA" />
        <rect x="64" y="24" width="110" height="12" rx="6" fill="#1E3A4C" />
        <rect x="278" y="22" width="84" height="16" rx="8" fill="#10B981" />
        <text x="320" y="34" textAnchor="middle" fill="#052E16" fontSize="9.5" fontWeight="900" fontFamily="sans-serif">
          광고비 0원
        </text>

        {/* 좌측: 서울 권역 지도 핀 카드 */}
        <rect x="26" y="58" width="160" height="150" rx="10" fill="#112233" stroke="#1E3A5F" strokeWidth="1.5" />
        {/* 한강 곡선 */}
        <path d="M28,154 Q88,128 134,146 T184,136" fill="none" stroke="#38BDF8" strokeWidth="8" opacity="0.35" />
        {/* 연결선 */}
        <path d="M72,96 L118,124 L152,88" fill="none" stroke="#34D399" strokeWidth="2.5" strokeDasharray="4 4" />
        {/* 에메랄드 매장 핀 3개 */}
        {[
          { x: 72, y: 96 },
          { x: 118, y: 124 },
          { x: 152, y: 88 },
        ].map((pin, idx) => (
          <g key={idx} transform={`translate(${pin.x}, ${pin.y})`}>
            <circle r="13" fill="#10B981" opacity="0.22" />
            <circle r="7" fill="#10B981" stroke="#ECFDF5" strokeWidth="2" />
          </g>
        ))}
        <text x="106" y="194" textAnchor="middle" fill="#6EE7B7" fontSize="11" fontWeight="800" fontFamily="sans-serif">
          권역별 매장 실시간 노출
        </text>

        {/* 우측: 3개 식당 매칭 카드 */}
        {[
          { y: 58, label: "종로구 · 한식당", badge: "낙찰 완료" },
          { y: 110, label: "강남구 · 양식당", badge: "견적 접수" },
          { y: 162, label: "마포구 · 구이집", badge: "단가 매칭" },
        ].map((card, idx) => (
          <g key={idx} transform={`translate(198, ${card.y})`}>
            <rect
              width="164"
              height="44"
              rx="9"
              fill={idx === 0 ? "#064E3B" : "#152538"}
              stroke={idx === 0 ? "#34D399" : "#253D54"}
              strokeWidth="1.8"
            />
            <circle cx="18" cy="22" r="8" fill="#10B981" />
            <path d="M14,22 L17,25 L23,19" fill="none" stroke="#052E16" strokeWidth="2.4" strokeLinecap="round" />
            <text x="34" y="20" fill="#F8FAFC" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">
              {card.label}
            </text>
            <text x="34" y="34" fill="#6EE7B7" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
              {card.badge}
            </text>
          </g>
        ))}

        {/* 노트북 하판 받침 */}
        <path d="M-22,236 L410,236 L422,254 L-34,254 Z" fill="#CBD5E1" stroke="#181C20" strokeWidth="3.2" strokeLinejoin="round" />
      </g>

      {/* 테이블 위 신선 정육 박스 */}
      <g transform="translate(68, 378)">
        <rect x="0" y="14" width="110" height="58" rx="8" fill="#F8FAFC" stroke="#181C20" strokeWidth="3" />
        <rect x="0" y="14" width="110" height="16" rx="5" fill="#10B981" stroke="#181C20" strokeWidth="2.8" />
        <rect x="34" y="42" width="42" height="14" rx="4" fill="#D1FAE5" stroke="#181C20" strokeWidth="2" />
      </g>

      {/* 반짝이 스파클 이펙트 */}
      {[
        { x: 422, y: 168, s: 1 },
        { x: 888, y: 186, s: 0.9 },
        { x: 146, y: 204, s: 0.8 },
        { x: 892, y: 374, s: 0.85 },
      ].map((sp, i) => (
        <g key={i} transform={`translate(${sp.x}, ${sp.y}) scale(${sp.s})`}>
          <path
            d="M0,-16 L4,-4 L16,0 L4,4 L0,16 L-4,4 L-16,0 L-4,-4 Z"
            fill="#6EE7B7"
            stroke="#181C20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      ))}
    </svg>
  );
}

interface WebtoonStoryCarouselProps {
  variant: "buyer" | "supplier";
}

const AUTO_SLIDE_MS = 4500;

export function WebtoonStoryCarousel({ variant }: WebtoonStoryCarouselProps) {
  const isBuyer = variant === "buyer";
  const panels = isBuyer ? BUYER_PANELS : SUPPLIER_PANELS;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev === 0 ? panels.length - 1 : prev - 1));
  }, [panels.length]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev === panels.length - 1 ? 0 : prev + 1));
  }, [panels.length]);

  // 자동 슬라이드 (호버 중이거나 일시정지 상태에서는 멈춤)
  useEffect(() => {
    if (!isAutoPlaying || isHovered) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev === panels.length - 1 ? 0 : prev + 1));
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [isAutoPlaying, isHovered, panels.length]);

  const current = panels[activeIndex];

  const getBubbleStyle = (tone: ComicBubble["tone"]) => {
    switch (tone) {
      case "alert":
        return "bg-rose-50 text-rose-950 border-rose-500 shadow-[2px_3px_0_rgba(225,29,72,0.28)]";
      case "panic":
        return "bg-sky-50 text-slate-900 border-blue-600 shadow-[2px_3px_0_rgba(37,99,235,0.28)]";
      case "buyerWin":
        return "bg-blue-600 text-white border-slate-900 shadow-[2px_3px_0_rgba(15,23,42,0.35)]";
      case "supplierWin":
        return "bg-emerald-500 text-zinc-950 border-zinc-950 shadow-[2px_3px_0_rgba(0,0,0,0.45)]";
      default:
        return "bg-white text-slate-900 border-slate-900 shadow-[2px_3px_0_rgba(15,23,42,0.25)]";
    }
  };

  const getSpeakerStyle = (tone: ComicBubble["tone"]) => {
    switch (tone) {
      case "alert":
        return "text-rose-600";
      case "panic":
        return "text-blue-700";
      case "buyerWin":
        return "text-blue-100";
      case "supplierWin":
        return "text-emerald-950/80";
      default:
        return "text-slate-500";
    }
  };

  return (
    <div
      className="pt-4 border-t border-gray-100/80 space-y-3.5"
      style={{
        borderColor: isBuyer ? "rgb(243 244 246)" : "rgb(63 63 70)",
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 상단 웹툰 컨트롤 바: 컷 배지 + 자동재생 토글 + 페이지 카운트 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black tracking-tight ${
              current.isFinale
                ? isBuyer
                  ? "bg-blue-600 text-white"
                  : "bg-emerald-500 text-zinc-950"
                : isBuyer
                  ? "bg-slate-900 text-white"
                  : "bg-zinc-800 text-zinc-100 border border-zinc-600"
            }`}
          >
            {current.isFinale && <Sparkles className="w-3 h-3" />}
            <span>{current.tag}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAutoPlaying((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              isBuyer
                ? "bg-gray-100 hover:bg-gray-200 text-gray-600"
                : "bg-white/10 hover:bg-white/15 text-zinc-300"
            }`}
            title={isAutoPlaying ? "자동 넘김 일시정지" : "자동 넘김 재생"}
          >
            {isAutoPlaying ? (
              <>
                <Pause className="w-3 h-3" />
                <span>자동</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                <span>정지</span>
              </>
            )}
          </button>
          <span
            className={`text-xs font-black tabular-nums ${
              isBuyer ? "text-gray-500" : "text-zinc-400"
            }`}
          >
            {activeIndex + 1} / {panels.length}
          </span>
        </div>
      </div>

      {/* 메인 웹툰 카드 프레임 + 좌우 화살표 */}
      <div className="relative group">
        <div
          className={`relative rounded-2xl overflow-hidden border-2 transition-all duration-300 ${
            current.isFinale
              ? isBuyer
                ? "border-blue-600 shadow-lg shadow-blue-500/15 bg-white"
                : "border-emerald-400 shadow-lg shadow-emerald-500/15 bg-zinc-900"
              : isBuyer
                ? "border-slate-900 shadow-md bg-white"
                : "border-zinc-500/80 shadow-md bg-zinc-900"
          }`}
        >
          {/* 웹툰 일러스트 + 상단 만화 말풍선 영역 (16:9 프레임) */}
          <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
            {current.customScene === "supplier-finale" ? (
              <SupplierFinaleWebtoonSvg />
            ) : (
              <img
                key={`${variant}-${current.cut}`}
                src={current.imageSrc}
                alt={`${isBuyer ? "구매자" : "판매자"} 웹툰 ${current.cut}컷 - ${current.shortTitle}`}
                className="w-full h-full object-cover transition-opacity duration-300"
              />
            )}

            {/* 상단 24% 밴드에 정밀 배치된 한국어 만화 말풍선 */}
            <div className="absolute inset-x-0 top-0 h-[28%] px-2.5 sm:px-3.5 py-1.5 flex items-center justify-between gap-2 pointer-events-none">
              {current.bubbles.map((bubble, idx) => (
                <div
                  key={`${current.cut}-${idx}`}
                  className={`relative rounded-xl border-[1.8px] px-2.5 sm:px-3 py-1 sm:py-1.5 leading-snug ${getBubbleStyle(
                    bubble.tone
                  )} ${
                    bubble.align === "center"
                      ? "mx-auto max-w-[92%] text-center"
                      : current.bubbles.length > 1
                        ? "max-w-[49%]"
                        : "max-w-[85%]"
                  }`}
                >
                  <div
                    className={`text-[9px] sm:text-[10px] font-extrabold leading-none mb-0.5 ${getSpeakerStyle(
                      bubble.tone
                    )}`}
                  >
                    {bubble.speaker}
                  </div>
                  <p className="text-[10.5px] sm:text-xs font-black tracking-tight break-keep leading-tight">
                    {bubble.text}
                  </p>
                  {/* 만화 말풍선 꼬리 */}
                  <span
                    aria-hidden="true"
                    className={`absolute -bottom-[6px] w-2.5 h-2.5 rotate-45 border-r-[1.8px] border-b-[1.8px] ${
                      bubble.align === "left"
                        ? "left-5"
                        : bubble.align === "right"
                          ? "right-5"
                          : "left-1/2 -translate-x-1/2"
                    } ${
                      bubble.tone === "alert"
                        ? "bg-rose-50 border-rose-500"
                        : bubble.tone === "panic"
                          ? "bg-sky-50 border-blue-600"
                          : bubble.tone === "buyerWin"
                            ? "bg-blue-600 border-slate-900"
                            : bubble.tone === "supplierWin"
                              ? "bg-emerald-500 border-zinc-950"
                              : "bg-white border-slate-900"
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* 좌우 화살표 버튼 */}
            <button
              type="button"
              onClick={goPrev}
              aria-label="이전 웹툰 컷"
              className={`absolute left-2 sm:left-2.5 top-[60%] -translate-y-1/2 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border shadow-md transition-all cursor-pointer hover:scale-105 active:scale-95 ${
                isBuyer
                  ? "bg-white/95 hover:bg-white text-slate-900 border-slate-300"
                  : "bg-zinc-900/90 hover:bg-zinc-800 text-white border-zinc-500"
              }`}
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="다음 웹툰 컷"
              className={`absolute right-2 sm:right-2.5 top-[60%] -translate-y-1/2 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border shadow-md transition-all cursor-pointer hover:scale-105 active:scale-95 ${
                isBuyer
                  ? "bg-white/95 hover:bg-white text-slate-900 border-slate-300"
                  : "bg-zinc-900/90 hover:bg-zinc-800 text-white border-zinc-500"
              }`}
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          {/* 하단 웹툰 스토리 자막 박스 */}
          <div
            className={`px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-3 transition-colors ${
              current.isFinale
                ? isBuyer
                  ? "bg-blue-50 border-t border-blue-200"
                  : "bg-emerald-950/60 border-t border-emerald-500/40"
                : isBuyer
                  ? "bg-gray-50 border-t border-slate-200"
                  : "bg-zinc-900/95 border-t border-zinc-700"
            }`}
          >
            <div
              className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs mt-0.5 ${
                current.isFinale
                  ? isBuyer
                    ? "bg-blue-600 text-white"
                    : "bg-emerald-500 text-zinc-950"
                  : isBuyer
                    ? "bg-slate-900 text-white"
                    : "bg-zinc-700 text-zinc-100"
              }`}
            >
              {current.cut}
            </div>
            <p
              className={`text-xs sm:text-sm leading-relaxed break-keep ${
                current.isFinale
                  ? isBuyer
                    ? "text-blue-950 font-bold"
                    : "text-emerald-300 font-bold"
                  : isBuyer
                    ? "text-gray-800 font-semibold"
                    : "text-zinc-200 font-medium"
              }`}
            >
              {current.caption}
            </p>
          </div>
        </div>
      </div>

      {/* 하단 1·2·3·4 컷 퀵 셀렉터 (진행 상태 시각화) */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {panels.map((panel, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={panel.cut}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`relative text-left px-2 sm:px-2.5 py-2 rounded-xl border transition-all cursor-pointer overflow-hidden ${
                isActive
                  ? panel.isFinale
                    ? isBuyer
                      ? "bg-blue-600 border-blue-600 text-white shadow-sm"
                      : "bg-emerald-500 border-emerald-400 text-zinc-950 shadow-sm"
                    : isBuyer
                      ? "bg-slate-900 border-slate-900 text-white shadow-sm"
                      : "bg-zinc-700 border-zinc-400 text-white shadow-sm"
                  : isBuyer
                    ? "bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-600"
                    : "bg-white/5 hover:bg-white/10 border-white/10 text-zinc-400"
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-black opacity-80">
                  0{panel.cut}
                </span>
                <span className="text-[10.5px] sm:text-[11px] font-bold truncate">
                  {panel.shortTitle}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
