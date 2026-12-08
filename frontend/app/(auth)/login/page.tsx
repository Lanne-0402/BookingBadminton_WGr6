"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import BrandLogo from "@/components/layout/BrandLogo";
import { authService } from "@/lib/authService";
import { getApiErrorMessage } from "@/lib/api";
import { loginSchema, type LoginInput } from "@/lib/validations/authSchema";
import { useAuthStore } from "@/store/useAuthStore";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const setAuth = useAuthStore((s) => s.setAuth);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: (res) => {
      const { user, accessToken, refreshToken } = res.data;
      setAuth(user, accessToken, refreshToken);
      toast.success(`Chào mừng trở lại, ${user.name}!`);

      if (from && from.startsWith("/")) {
        router.replace(from);
      } else {
        router.replace(user.role === "ADMIN" ? "/admin/stats" : "/");
      }
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Đăng nhập thất bại"));
    },
  });

  const fillDemoAccount = (email: string, password: string) => {
    setValue("email", email, { shouldValidate: true });
    setValue("password", password, { shouldValidate: true });
  };

  const onSubmit = (values: LoginInput) => {
    loginMutation.mutate(values);
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:py-16">
      <div className="rounded-3xl border border-green-100 bg-white p-6 shadow-sm dark:border-green-950 dark:bg-[#0f1c15] sm:p-8">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo href="" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight">Đăng nhập tài khoản</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tiếp tục đặt sân và quản lý lịch chơi của bạn
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="ban@example.com"
              {...register("email")}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-500/20 dark:border-green-900/70 dark:bg-[#08110c] dark:text-slate-100"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Mật khẩu
            </label>
            <div className="relative mt-1.5">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                {...register("password")}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-500/20 dark:border-green-900/70 dark:bg-[#08110c] dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {errors.password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loginMutation.isPending}
            className="boobad-cta-gradient flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-green-500/20 disabled:cursor-not-allowed disabled:opacity-60 transition"
          >
            {loginMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {loginMutation.isPending ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
          Chưa có tài khoản?{" "}
          <Link
            href="/register"
            className="font-semibold text-green-600 hover:text-green-700 dark:text-green-400"
          >
            Đăng ký ngay
          </Link>
        </p>

        {/* Lối tắt điền nhanh tài khoản dùng thử (thu gọn tinh tế) */}
        <div className="mt-5 flex items-center justify-center gap-2 border-t border-green-100/80 pt-4 text-[11px] text-slate-400 dark:border-green-950">
          <span>Dùng thử:</span>
          <button
            type="button"
            onClick={() => fillDemoAccount("an.nguyen@ptit.edu.vn", "User@123")}
            className="rounded-full px-2.5 py-0.5 font-medium text-slate-500 hover:bg-green-50 hover:text-green-700 dark:text-slate-400 dark:hover:bg-green-950/60 dark:hover:text-green-300 transition"
          >
            Khách chơi
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={() => fillDemoAccount("admin@badminton.vn", "Admin@123")}
            className="rounded-full px-2.5 py-0.5 font-medium text-slate-500 hover:bg-green-50 hover:text-green-700 dark:text-slate-400 dark:hover:bg-green-950/60 dark:hover:text-green-300 transition"
          >
            Quản trị viên
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
          Đang tải trang đăng nhập...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
