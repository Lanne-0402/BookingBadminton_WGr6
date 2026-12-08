import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/useAuthStore";
import type { ApiErrorBody, ApiResponse, AuthTokens } from "@/types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Tự động gắn Bearer JWT accessToken vào mọi request từ phía Client
api.interceptors.request.use((config) => {
  const token =
    useAuthStore.getState().accessToken ||
    (typeof window !== "undefined" ? localStorage.getItem("accessToken") : null);

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Singleton Promise cho Refresh Token Rotation:
 * Nếu nhiều API cùng nhận 401 tại một thời điểm, chỉ gửi đúng 1 request POST /api/auth/refresh
 * để tránh kích hoạt cơ chế chặn Reuse Attack trên Backend.
 */
let refreshPromise: Promise<string> | null = null;
let onUnauthorizedRedirect: ((targetPath: string) => void) | null = null;

/**
 * Đăng ký handler chuyển hướng SPA bằng Next.js useRouter() từ ThemeProvider
 */
export function registerUnauthorizedHandler(handler: (targetPath: string) => void) {
  onUnauthorizedRedirect = handler;
}

const requestNewAccessToken = async (): Promise<string> => {
  const refreshToken =
    useAuthStore.getState().refreshToken ||
    (typeof window !== "undefined" ? localStorage.getItem("refreshToken") : null);

  if (!refreshToken) {
    throw new Error("Không có refresh token");
  }

  const { data } = await axios.post<ApiResponse<AuthTokens>>(
    `${BASE_URL}/auth/refresh`,
    { refreshToken },
    { headers: { "Content-Type": "application/json" } }
  );

  const { accessToken, refreshToken: newRefreshToken } = data.data;
  useAuthStore.getState().setTokens(accessToken, newRefreshToken);
  return accessToken;
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url || "";

    const isAuthPublicRoute =
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/refresh");

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthPublicRoute) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = requestNewAccessToken().finally(() => {
            refreshPromise = null;
          });
        }

        const newAccessToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        useAuthStore.getState().clearAuth();
        if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
          toast.error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
          const from = encodeURIComponent(window.location.pathname);
          onUnauthorizedRedirect?.(`/login?from=${from}`);
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Helper trích xuất thông báo lỗi dễ đọc từ AxiosError (dùng chung cho cả 3 thành viên)
 */
export function getApiErrorMessage(error: unknown, fallback = "Có lỗi xảy ra, vui lòng thử lại"): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    return error.response?.data?.message || error.message || fallback;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}

export default api;
