import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import {
  ACCESS_TOKEN_COOKIE,
  HAS_REFRESH_COOKIE,
  decodeJwtPayload,
  isJwtExpired,
  type DecodedJwtPayload,
} from "@/lib/authCookie";

const AUTH_ONLY_PATHS = ["/my-bookings", "/profile"];
const ADMIN_PREFIX = "/admin";
const GUEST_ONLY_PATHS = ["/login", "/register"];

function normalizeCookieToken(rawToken?: string): string | null {
  if (!rawToken) return null;
  try {
    return rawToken.includes("%") ? decodeURIComponent(rawToken) : rawToken;
  } catch {
    return rawToken;
  }
}

/**
 * Xác thực chữ ký HS256 & thời hạn Access Token bằng `jose` khi có JWT_ACCESS_SECRET.
 * Chỉ fallback sang decode Base64 trong môi trường local dev khi chưa cấu hình secret ở frontend.
 */
async function resolveAccessToken(rawToken?: string): Promise<{
  payload: DecodedJwtPayload | null;
  hasValidAccess: boolean;
}> {
  const token = normalizeCookieToken(rawToken);
  if (!token) return { payload: null, hasValidAccess: false };

  const secret = process.env.JWT_ACCESS_SECRET?.trim();
  if (secret) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
        algorithms: ["HS256"],
      });
      if (
        typeof payload.id === "string" &&
        typeof payload.email === "string" &&
        (payload.role === "USER" || payload.role === "ADMIN")
      ) {
        return {
          payload: {
            id: payload.id,
            email: payload.email,
            role: payload.role,
            exp: payload.exp,
            iat: payload.iat,
          },
          hasValidAccess: true,
        };
      }
      return { payload: null, hasValidAccess: false };
    } catch {
      return { payload: null, hasValidAccess: false };
    }
  }

  if (process.env.NODE_ENV === "production") {
    return { payload: null, hasValidAccess: false };
  }

  const decoded = decodeJwtPayload(token);
  const valid = Boolean(decoded && !isJwtExpired(decoded));
  return { payload: valid ? decoded : null, hasValidAccess: valid };
}

/**
 * Next.js 16 Route Protection (proxy.ts — thay thế middleware.ts).
 * Lớp 1 (Server Gatekeeper): Xác thực JWT bằng `jose` và chặn sớm request chưa đăng nhập / sai vai trò.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const rawAccessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const hasRefresh = request.cookies.get(HAS_REFRESH_COOKIE)?.value === "1";

  const { payload, hasValidAccess } = await resolveAccessToken(rawAccessToken);
  const hasAnySession = hasValidAccess || hasRefresh;

  const isAdminRoute = pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`);
  const isAuthOnlyRoute = AUTH_ONLY_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isGuestOnlyRoute = GUEST_ONLY_PATHS.includes(pathname);

  // 1. Khu vực /admin/* bắt buộc có Access Token hợp lệ (chặn luôn khi thiếu token, sai chữ ký hoặc hết hạn)
  if (isAdminRoute) {
    if (!payload) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (payload.role !== "ADMIN") {
      const homeUrl = new URL("/", request.url);
      homeUrl.searchParams.set("error", "forbidden");
      return NextResponse.redirect(homeUrl);
    }
  }

  // 2. Trang cần đăng nhập (/my-bookings, /profile): chưa có phiên -> redirect /login?from=...
  if (isAuthOnlyRoute && !hasAnySession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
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
