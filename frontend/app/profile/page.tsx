"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CalendarCheck, Heart, KeyRound, Loader2, Shield, User as UserIcon } from "lucide-react";
import { authService } from "@/lib/authService";
import { getApiErrorMessage } from "@/lib/api";
import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from "@/lib/validations/authSchema";
import { useAuthStore } from "@/store/useAuthStore";

type ProfileTab = "info" | "password";

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState<ProfileTab>("info");
  const queryClient = useQueryClient();
  const { user: storedUser, updateUser, setTokens } = useAuthStore();

  const { data: me, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: authService.getMe,
  });

  const currentUser = me || storedUser;

  // Form Tab 1: Thông tin cá nhân
  const profileForm = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      name: currentUser?.name || "",
      phone: currentUser?.phone || "",
      avatar: currentUser?.avatar || "",
    },
  });

  useEffect(() => {
    if (me) {
      updateUser(me);
      profileForm.reset({
        name: me.name || "",
        phone: me.phone || "",
        avatar: me.avatar || "",
      });
    }
  }, [me, updateUser, profileForm]);

  const updateProfileMutation = useMutation({
    mutationFn: authService.updateMe,
    onSuccess: (res) => {
      updateUser(res.data);
      queryClient.setQueryData(["auth", "me"], res.data);
      toast.success(res.message || "Cập nhật hồ sơ thành công");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể cập nhật hồ sơ"));
    },
  });

  // Form Tab 2: Đổi mật khẩu
  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values: ChangePasswordInput) =>
      authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }),
    onSuccess: (res) => {
      setTokens(res.data.accessToken, res.data.refreshToken);
      passwordForm.reset();
      toast.success(res.message || "Đổi mật khẩu thành công");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể đổi mật khẩu"));
    },
  });

  const initials = (currentUser?.name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight">Tài khoản của tôi</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Quản lý thông tin liên hệ đặt sân và bảo mật mật khẩu
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* Cột trái: Thẻ tóm tắt tài khoản */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col items-center text-center">
            {currentUser?.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="h-20 w-20 rounded-full object-cover ring-4 ring-emerald-100 dark:ring-emerald-950"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                {initials}
              </div>
            )}

            <h2 className="mt-4 text-lg font-bold">{currentUser?.name || "Đang tải..."}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">{currentUser?.email}</p>

            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Shield className="h-3.5 w-3.5" />
              {currentUser?.role === "ADMIN" ? "Quản trị viên (ADMIN)" : "Khách chơi (USER)"}
            </span>
          </div>

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-sm dark:border-slate-800">
            <Link
              href="/my-bookings"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition"
            >
              <CalendarCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Lịch đặt sân của tôi
            </Link>
            <Link
              href="/favorites"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition"
            >
              <Heart className="h-4 w-4 text-rose-500" />
              Danh sách sân yêu thích
            </Link>
          </div>
        </aside>

        {/* Cột phải: 2 Tab (Thông tin cá nhân & Đổi mật khẩu) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="flex gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("info")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "info"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <UserIcon className="h-4 w-4" />
              Thông tin cá nhân
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("password")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "password"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Đổi mật khẩu
            </button>
          </div>

          {isLoading && !currentUser ? (
            <div className="py-12 text-center text-sm text-slate-500">Đang tải hồ sơ...</div>
          ) : activeTab === "info" ? (
            <form
              onSubmit={profileForm.handleSubmit((values) => updateProfileMutation.mutate(values))}
              className="mt-6 space-y-4"
              noValidate
            >
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Email (không thể thay đổi)
                </label>
                <input
                  type="email"
                  disabled
                  value={currentUser?.email || ""}
                  className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
                />
              </div>

              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Họ và tên
                </label>
                <input
                  id="profile-name"
                  type="text"
                  {...profileForm.register("name")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
                {profileForm.formState.errors.name && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {profileForm.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="profile-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Số điện thoại (VN)
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  {...profileForm.register("phone")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
                {profileForm.formState.errors.phone && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {profileForm.formState.errors.phone.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="profile-avatar" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Đường dẫn ảnh đại diện (URL, tùy chọn)
                </label>
                <input
                  id="profile-avatar"
                  type="url"
                  placeholder="https://..."
                  {...profileForm.register("avatar")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
                {profileForm.formState.errors.avatar && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {profileForm.formState.errors.avatar.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={updateProfileMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition"
              >
                {updateProfileMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Lưu thay đổi
              </button>
            </form>
          ) : (
            <form
              onSubmit={passwordForm.handleSubmit((values) => changePasswordMutation.mutate(values))}
              className="mt-6 space-y-4"
              noValidate
            >
              <div>
                <label
                  htmlFor="currentPassword"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Mật khẩu hiện tại
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  {...passwordForm.register("currentPassword")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
                {passwordForm.formState.errors.currentPassword && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {passwordForm.formState.errors.currentPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="newPassword"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Mật khẩu mới
                </label>
                <input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Tối thiểu 6 ký tự, gồm chữ và số"
                  {...passwordForm.register("newPassword")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
                {passwordForm.formState.errors.newPassword && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirmNewPassword"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Xác nhận mật khẩu mới
                </label>
                <input
                  id="confirmNewPassword"
                  type="password"
                  autoComplete="new-password"
                  {...passwordForm.register("confirmNewPassword")}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
                {passwordForm.formState.errors.confirmNewPassword && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {passwordForm.formState.errors.confirmNewPassword.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition"
              >
                {changePasswordMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Cập nhật mật khẩu
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
