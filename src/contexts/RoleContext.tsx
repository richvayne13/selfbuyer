"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { UserRole } from "@/types/database";
import {
  UserAccount,
  DEFAULT_ACCOUNTS,
  getRegisteredUsers,
  getCurrentSession,
  setCurrentSession,
} from "@/lib/auth-storage";
import { createClient } from "@/lib/supabase/client";
import {
  hydrateUserFromSupabaseAuth,
  mirrorUserToLocalRegistry,
  signOutFromSupabase,
} from "@/lib/supabase-auth";

export type DemoUser = UserAccount;
export const DEMO_USERS = DEFAULT_ACCOUNTS;

interface RoleContextType {
  currentUser: UserAccount | null;
  setCurrentUser: (user: UserAccount | null) => void;
  switchRole: (role: UserRole) => void;
  logout: () => void;
  isLoggedIn: boolean;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    // 1. 현재 저장된 로컬 세션 먼저 복원
    const session = getCurrentSession();
    if (session) {
      setCurrentUser(session);
    }

    // 1-B. Supabase Auth 실제 로그인 세션 동기화 (getUser 서버 검증 + onAuthStateChange)
    const supabase = createClient();
    let isCancelled = false;

    void supabase.auth
      .getUser()
      .then(async ({ data }) => {
        if (isCancelled || !data?.user) return;
        const hydrated = await hydrateUserFromSupabaseAuth(data.user);
        if (isCancelled) return;
        mirrorUserToLocalRegistry(hydrated);
        setCurrentUser(hydrated);
        setCurrentSession(hydrated);
        localStorage.setItem("bidplate_demo_user", hydrated.id);
      })
      .catch(() => {
        // 오프라인/로컬 데모 세션 유지
      });

    const {
      data: { subscription: authSub },
    } = supabase.auth.onAuthStateChange(async (event, authSession) => {
      if (isCancelled) return;
      if (event === "PASSWORD_RECOVERY") {
        const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
        if (
          typeof window !== "undefined" &&
          !window.location.pathname.includes("/reset-password")
        ) {
          window.location.href = `${basePath}/reset-password/`;
        }
        return;
      }
      if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && authSession?.user) {
        const hydrated = await hydrateUserFromSupabaseAuth(authSession.user);
        if (isCancelled) return;
        mirrorUserToLocalRegistry(hydrated);
        setCurrentUser(hydrated);
        setCurrentSession(hydrated);
        localStorage.setItem("bidplate_demo_user", hydrated.id);
      } else if (event === "SIGNED_OUT") {
        setCurrentUser(null);
        setCurrentSession(null);
        localStorage.removeItem("bidplate_demo_user");
      }
    });

    // 2. 다른 탭/창에서 세션 변경 또는 중복 로그인 발생 감지
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "bidplate_current_session_v4" || e.key === "bidplate_active_session_tokens_v4") {
        const latestSession = getCurrentSession();
        if (!latestSession) {
          setCurrentUser(null);
        } else {
          setCurrentUser(latestSession);
        }
      }
    };

    // 3. 다른 탭에서 중복 로그인이 발생했을 때만 감지 (내 토큰과 활성 토큰 대조)
    const checkInterval = setInterval(() => {
      const current = getCurrentSession();
      if (current && current.email && (current as any).sessionToken) {
        const rawMap = localStorage.getItem("bidplate_active_session_tokens_v4");
        if (rawMap) {
          try {
            const map = JSON.parse(rawMap);
            const active = map[current.email.trim().toLowerCase()];
            // 활성 토큰이 존재하고, 명확히 다른 새로운 토큰으로 교체된 경우에만 중복 감지 알림
            if (
              active &&
              active.sessionToken &&
              (current as any).sessionToken &&
              active.sessionToken !== (current as any).sessionToken
            ) {
              setCurrentSession(null);
              setCurrentUser(null);
              console.warn("Concurrent login detected for:", current.email);
            }
          } catch (e) {}
        }
      }
    }, 6000);

    window.addEventListener("storage", handleStorageChange);
    return () => {
      isCancelled = true;
      authSub.unsubscribe();
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(checkInterval);
    };
  }, []);

  const handleSetUser = (user: UserAccount | null) => {
    setCurrentUser(user);
    setCurrentSession(user);
    if (user) {
      localStorage.setItem("bidplate_demo_user", user.id);
    } else {
      localStorage.removeItem("bidplate_demo_user");
    }
  };

  const switchRole = (role: UserRole) => {
    const users = getRegisteredUsers();
    const target =
      users.find((u) => u.role === role) ||
      DEFAULT_ACCOUNTS.find((u) => u.role === role);
    if (target) {
      handleSetUser(target);
    }
  };

  const logout = () => {
    void signOutFromSupabase();
    handleSetUser(null);
  };

  return (
    <RoleContext.Provider
      value={{
        currentUser,
        setCurrentUser: handleSetUser,
        switchRole,
        logout,
        isLoggedIn: Boolean(currentUser),
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error("useRole must be used within a RoleProvider");
  }
  return context;
}
