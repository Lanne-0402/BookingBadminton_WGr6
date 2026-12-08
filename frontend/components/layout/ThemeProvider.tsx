"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { registerUnauthorizedHandler } from "@/lib/api";
import { setAuthCookies } from "@/lib/authCookie";
import { useAuthStore } from "@/store/useAuthStore";
import { useThemeStore } from "@/store/useThemeStore";

/**
 * Đồng bộ class .dark lên <html>, giữ Cookie phiên khớp với Zustand store
 * và đăng ký SPA redirect handler cho Axios interceptor.
 */
export default function ThemeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const theme = useThemeStore((s) => s.theme);
  const accessToken = useAuthStore((s) => s.accessToken);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    if (hasHydrated && accessToken) {
      setAuthCookies(accessToken, Boolean(refreshToken));
    }
  }, [hasHydrated, accessToken, refreshToken]);

  useEffect(() => {
    registerUnauthorizedHandler((targetPath) => {
      router.replace(targetPath);
    });
  }, [router]);

  return <>{children}</>;
}
