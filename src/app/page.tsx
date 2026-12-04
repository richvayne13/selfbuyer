"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useRole } from "@/contexts/RoleContext";
import { BuyerMainPage } from "@/components/buyer/BuyerMainPage";
import { SupplierMainPage } from "@/components/supplier/SupplierMainPage";
import { LandingServicePage } from "@/components/landing/LandingServicePage";

type ViewMode = "service" | "buyer" | "supplier";

function HomeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currentUser } = useRole();

  // 기본 상태 설정
  const [viewMode, setViewMode] = useState<ViewMode>("service");

  useEffect(() => {
    const viewParam = searchParams.get("view");
    const role = currentUser?.role;
    if (viewParam === "buyer") {
      // 공급사 로그인 중에는 바이어 모드 진입 차단
      setViewMode(role === "SUPPLIER" ? "supplier" : "buyer");
    } else if (viewParam === "supplier") {
      // 구매자 로그인 중에는 공급사 모드 진입 차단
      setViewMode(role === "RESTAURANT" ? "buyer" : "supplier");
    } else if (viewParam === "service") {
      setViewMode("service");
    } else {
      if (role === "SUPPLIER") {
        setViewMode("supplier");
      } else {
        setViewMode("service");
      }
    }
  }, [searchParams, currentUser]);

  const handleSwitchView = (newView: ViewMode) => {
    if (newView === "buyer" && currentUser?.role === "SUPPLIER") return;
    if (newView === "supplier" && currentUser?.role === "RESTAURANT") return;
    setViewMode(newView);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("view", newView);
      window.history.pushState({}, "", url.toString());
    }
  };

  if (viewMode === "buyer") {
    return <BuyerMainPage onSwitchView={handleSwitchView} />;
  }

  if (viewMode === "supplier") {
    return <SupplierMainPage onSwitchView={handleSwitchView} />;
  }

  return <LandingServicePage onSwitchView={handleSwitchView} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-gray-500 font-medium">
          화면을 불러오는 중입니다...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
