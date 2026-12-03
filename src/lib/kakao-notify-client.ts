"use client";

export type KakaoNotifyEventType = "SELLER_BID_SUBMITTED" | "BUYER_PR_CREATED";

export interface KakaoNotifyRequest {
  eventType: KakaoNotifyEventType;
  storeName: string;
  location: string;
  priceText: string;
  linkPath: string;
}

export interface KakaoNotifyResult {
  ok: boolean;
  recipientRole: "BUYER" | "SELLER";
  stage?: string;
  error?: string;
  buttonTitle?: string;
  targetUrl?: string;
  sentText?: string;
  kakaoError?: Record<string, unknown> | null;
}

const DEFAULT_LOCAL_ENDPOINT = "http://localhost:4100/api/kakao/notify";

function getNotifyEndpoint(): string {
  const configured = process.env.NEXT_PUBLIC_KAKAO_NOTIFY_API_URL?.trim();
  if (configured) return configured;
  return DEFAULT_LOCAL_ENDPOINT;
}

async function dispatchKakaoNotification(
  payload: KakaoNotifyRequest
): Promise<KakaoNotifyResult> {
  const recipientRole: "BUYER" | "SELLER" =
    payload.eventType === "SELLER_BID_SUBMITTED" ? "BUYER" : "SELLER";
  const endpoint = getNotifyEndpoint();

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        recipientRole,
        stage: data?.stage || `HTTP_${res.status}`,
        error:
          data?.error ||
          `카카오톡 알림 API 호출 실패 (HTTP ${res.status} ${res.statusText || ""})`,
        kakaoError: data?.kakaoError || null,
      };
    }

    return {
      ok: true,
      recipientRole,
      buttonTitle: data.buttonTitle,
      targetUrl: data.targetUrl,
      sentText: data.sentText,
    };
  } catch (err: any) {
    return {
      ok: false,
      recipientRole,
      stage: "NETWORK_UNREACHABLE",
      error: `카카오톡 알림 서버(${endpoint})에 연결할 수 없습니다. 프로젝트 폴더에서 'npm run kakao:server'를 실행했는지 확인해 주세요. (상세: ${
        err?.message || "Failed to fetch"
      })`,
    };
  }
}

/**
 * 1. 판매자가 입찰을 넣었을 때 → 구매자용 카카오톡 알림 발송 ('구매하러가기' 버튼)
 */
export async function notifyBuyerOnSellerBid(params: {
  supplierName: string;
  buyerStoreName?: string;
  location: string;
  priceText: string;
  rfqId: string;
}): Promise<KakaoNotifyResult> {
  const storeDisplay = params.buyerStoreName
    ? `${params.supplierName} → ${params.buyerStoreName}`
    : params.supplierName;

  return dispatchKakaoNotification({
    eventType: "SELLER_BID_SUBMITTED",
    storeName: storeDisplay,
    location: params.location || "위치 미지정",
    priceText: params.priceText,
    linkPath: `/rfq/${params.rfqId}/compare/`,
  });
}

/**
 * 2. 구매자가 구매요청서(PR)를 넣었을 때 → 판매자용 카카오톡 알림 발송 ('판매하러가기' 버튼)
 */
export async function notifySellerOnBuyerPr(params: {
  storeName: string;
  location: string;
  priceText: string;
  rfqId: string;
}): Promise<KakaoNotifyResult> {
  return dispatchKakaoNotification({
    eventType: "BUYER_PR_CREATED",
    storeName: params.storeName,
    location: params.location || "위치 미지정",
    priceText: params.priceText,
    linkPath: `/supplier/rfqs/${params.rfqId}/bid/`,
  });
}
