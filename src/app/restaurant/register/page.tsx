"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { BuyerOnboardingSignup } from "@/components/buyer/BuyerOnboardingSignup";

export default function RestaurantRegisterPage() {
  const router = useRouter();

  return (
    <BuyerOnboardingSignup
      onCompleteToDashboard={() => {
        router.push("/mypage");
      }}
    />
  );
}
