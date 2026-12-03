"use client";

import React from "react";
import { KakaoNotifyResult } from "@/lib/kakao-notify-client";
import { AlertTriangle, CheckCircle2, Loader2, MessageCircle, ExternalLink } from "lucide-react";

interface KakaoNotifyStatusBannerProps {
  loading?: boolean;
  result: KakaoNotifyResult | null;
  onRetry?: () => void;
}

export function KakaoNotifyStatusBanner({
  loading = false,
  result,
  onRetry,
}: KakaoNotifyStatusBannerProps) {
  if (loading) {
    return (
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
        <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
        <span className="font-bold">
          카카오톡 &lsquo;나에게 보내기&rsquo; 알림을 실제로 전송하는 중입니다...
        </span>
      </div>
    );
  }

  if (!result) return null;

  const targetLabel =
    result.recipientRole === "BUYER"
      ? "구매자 알림 (판매자 입찰 도착)"
      : "판매자 알림 (구매자 구매요청서 등록)";

  if (result.ok) {
    return (
      <div className="p-4 rounded-2xl bg-[#FEE500]/25 border border-[#E6CE00] text-slate-900 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 font-black text-slate-950">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <MessageCircle className="w-4 h-4 text-slate-900 shrink-0" />
            <span>카카오톡 &lsquo;나에게 보내기&rsquo; 전송 완료 · {targetLabel}</span>
          </div>
          {result.buttonTitle && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-[#FEE500] text-[10px] font-black">
              버튼: {result.buttonTitle}
            </span>
          )}
        </div>

        {result.sentText && (
          <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-700 bg-white/90 rounded-xl p-3 border border-amber-200/80 leading-relaxed">
            {result.sentText}
          </pre>
        )}

        {result.targetUrl && (
          <a
            href={result.targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-700 hover:underline"
          >
            <span>연결된 버튼 링크 확인: {result.targetUrl}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  }

  // 실패 시 보낸 척하지 않고 정확한 실패 원인을 그대로 노출
  return (
    <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 space-y-2 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-black text-rose-800">
              카카오톡 알림 전송 실패 · {targetLabel}
            </p>
            <p className="text-[11px] text-rose-700 mt-0.5 leading-relaxed break-words">
              <strong>실패 원인({result.stage || "ERROR"}):</strong>{" "}
              {result.error || "알 수 없는 오류가 발생했습니다."}
            </p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            재시도
          </button>
        )}
      </div>

      {result.kakaoError && (
        <pre className="whitespace-pre-wrap font-mono text-[10px] text-rose-800 bg-white/80 rounded-xl p-2.5 border border-rose-200 overflow-x-auto">
          {JSON.stringify(result.kakaoError, null, 2)}
        </pre>
      )}
    </div>
  );
}
