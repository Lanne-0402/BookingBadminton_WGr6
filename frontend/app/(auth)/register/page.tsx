"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import BrandLogo from "@/components/layout/BrandLogo";
import { authService } from "@/lib/authService";
import { getApiErrorMessage } from "@/lib/api";
import { registerSchema, type RegisterInput } from "@/lib/validations/authSchema";
import { useAuthStore } from "@/store/useAuthStore";

export default function RegisterPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
    },
  });

  const registerMutation = useMutation({
    mutationFn: (values: RegisterInput) =>
      authService.register({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
      }),
    onSuccess: (res) => {
      const { user, accessToken, refreshToken } = res.data;
      setAuth(user, accessToken, refreshToken);
      toast.success("Đăng ký tài khoản thành công!");
      router.replace("/courts");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Đăng ký thất bại"));
    },
  });

  const onSubmit = (values: RegisterInput) => {
    registerMutation.mutate(values);
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-14">
      <div className="rounded-3xl border border-green-100 bg-white p-6 shadow-sm dark:border-green-950 dark:bg-[#0f1c15] sm:p-8">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo href="" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight">Tạo tài khoản mới</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Đặt sân cầu lông và quản lý lịch chơi dễ dàng
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Họ và tên
            </label>
            <input
              id="name"
              type="text"
              placeholder="Nguyễn Văn An"
              {...register("name")}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-500/20 dark:border-green-900/70 dark:bg-[#08110c] dark:text-slate-100"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="an.nguyen@example.com"
              {...register("email")}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-500/20 dark:border-green-900/70 dark:bg-[#08110c] dark:text-slate-100"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Số điện thoại (VN)
            </label>
            <input
              id="phone"
              type="tel"
              placeholder="0912345678"
              {...register("phone")}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-500/20 dark:border-green-900/70 dark:bg-[#08110c] dark:text-slate-100"
            />
            {errors.phone && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.phone.message}</p>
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
                autoComplete="new-password"
                placeholder="Tối thiểu 6 ký tự (gồm chữ & số)"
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

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Xác nhận mật khẩu
            </label>
            <input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Nhập lại mật khẩu"
              {...register("confirmPassword")}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-500/20 dark:border-green-900/70 dark:bg-[#08110c] dark:text-slate-100"
            />
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={registerMutation.isPending}
            className="boobad-cta-gradient flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-green-500/20 disabled:cursor-not-allowed disabled:opacity-60 transition"
          >
            {registerMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {registerMutation.isPending ? "Đang tạo tài khoản..." : "Đăng ký"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
          Đã có tài khoản?{" "}
          <Link
            href="/login"
            className="font-semibold text-green-600 hover:text-green-700 dark:text-green-400"
          >
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
