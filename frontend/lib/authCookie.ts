import type { UserRole } from "@/types";

export const ACCESS_TOKEN_COOKIE = "sb_access_token";
export const HAS_REFRESH_COOKIE = "sb_has_refresh";

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

export interface DecodedJwtPayload {
  id: string;
  email: string;
  role: UserRole;
  exp?: number;
  iat?: number;
}

/**
 * Đồng bộ cookie phiên nhẹ phía client để Next.js 16 proxy.ts đọc được ở tầng Server.
 * Không lưu raw refreshToken vào cookie; chỉ lưu cờ sb_has_refresh=1.
 */
export function setAuthCookies(accessToken: string, hasRefresh = true) {
  if (typeof document === "undefined") return;
  const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${ACCESS_TOKEN_COOKIE}=${encodeURIComponent(accessToken)}; Path=/; Max-Age=${SEVEN_DAYS_SECONDS}; SameSite=Lax${secureAttr}`;
  if (hasRefresh) {
    document.cookie = `${HAS_REFRESH_COOKIE}=1; Path=/; Max-Age=${SEVEN_DAYS_SECONDS}; SameSite=Lax${secureAttr}`;
  }
}

export function clearAuthCookies() {
  if (typeof document === "undefined") return;
  document.cookie = `${ACCESS_TOKEN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  document.cookie = `${HAS_REFRESH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

/**
 * Giải mã payload JWT (Base64URL) không phụ thuộc thư viện ngoài — dùng chung cho proxy.ts và Client.
 * Lưu ý: Đây là bước đọc nhanh cho UX routing; chữ ký JWT luôn được xác thực thật ở Express Backend.
 */
export function decodeJwtPayload(token: string): DecodedJwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as DecodedJwtPayload;
  } catch {
    return null;
  }
}

export function isJwtExpired(payload: DecodedJwtPayload | null): boolean {
  if (!payload?.exp) return true;
  return payload.exp * 1000 <= Date.now();
}
