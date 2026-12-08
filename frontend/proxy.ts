import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_TOKEN_COOKIE,
  HAS_REFRESH_COOKIE,
  decodeJwtPayload,
  isJwtExpired,
} from "@/lib/authCookie";

const AUTH_ONLY_PATHS = ["/my-bookings", "/profile"];
const ADMIN_PREFIX = "/admin";
const GUEST_ONLY_PATHS = ["/login", "/register"];

/**
 * Next.js 16 Route Protection (proxy.ts — thay thế middleware.ts).
 * Lớp 1 (UX Gatekeeper tại Server): Chặn sớm request chưa đăng nhập / sai vai trò trước khi render.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const rawAccessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const hasRefresh = request.cookies.get(HAS_REFRESH_COOKIE)?.value === "1";

  const payload = rawAccessToken ? decodeJwtPayload(rawAccessToken) : null;
  const hasValidAccess = Boolean(payload && !isJwtExpired(payload));
  const hasAnySession = Boolean(payload) || hasRefresh;

  const isAdminRoute = pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`);
  const isAuthOnlyRoute = AUTH_ONLY_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isGuestOnlyRoute = GUEST_ONLY_PATHS.includes(pathname);

  // 1. Chưa đăng nhập mà vào trang cần Auth hoặc Admin -> redirect /login?from=...
  if ((isAuthOnlyRoute || isAdminRoute) && !hasAnySession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // 2. Vào /admin/* nhưng vai trò trong JWT không phải ADMIN -> chặn và chuyển về trang chủ
  if (isAdminRoute && payload && payload.role !== "ADMIN") {
    const homeUrl = new URL("/", request.url);
    homeUrl.searchParams.set("error", "forbidden");
    return NextResponse.redirect(homeUrl);
  }

  // 3. Đã có phiên hợp lệ mà mở lại /login hoặc /register -> đưa về trang phù hợp
  if (isGuestOnlyRoute && hasValidAccess && payload) {
    const target = payload.role === "ADMIN" ? "/admin/stats" : "/";
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/my-bookings/:path*",
    "/profile/:path*",
    "/admin/:path*",
    "/login",
    "/register",
  ],
};
