"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { clearAuthCookies, setAuthCookies } from "@/lib/authCookie";
import type { User } from "@/types";

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  setAuth: (user: User, accessToken: string, refreshToken?: string) => void;
  setTokens: (accessToken: string, refreshToken?: string) => void;
  updateUser: (user: User) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      hasHydrated: false,
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
      setAuth: (user, accessToken, refreshToken) => {
        if (typeof window !== "undefined") {
          localStorage.setItem("accessToken", accessToken);
          if (refreshToken) localStorage.setItem("refreshToken", refreshToken);
        }
        setAuthCookies(accessToken, Boolean(refreshToken ?? get().refreshToken));
        set({
          user,
          accessToken,
          refreshToken: refreshToken ?? get().refreshToken,
        });
      },
      setTokens: (accessToken, refreshToken) => {
        const nextRefresh = refreshToken ?? get().refreshToken;
        if (typeof window !== "undefined") {
          localStorage.setItem("accessToken", accessToken);
          if (nextRefresh) localStorage.setItem("refreshToken", nextRefresh);
        }
        setAuthCookies(accessToken, Boolean(nextRefresh));
        set({
          accessToken,
          refreshToken: nextRefresh,
        });
      },
      updateUser: (user) => set({ user }),
      clearAuth: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
        }
        clearAuthCookies();
        set({ user: null, accessToken: null, refreshToken: null });
      },
    }),
    {
      name: "badminton-auth-storage",
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
