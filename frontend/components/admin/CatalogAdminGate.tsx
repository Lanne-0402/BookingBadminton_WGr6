"use client";

import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { useAuthStore } from "@/store/useAuthStore";

function subscribeToHydration(listener: () => void) {
  if (!useAuthStore.persist) return () => {};
  const unsubscribeStart = useAuthStore.persist.onHydrate(listener);
  const unsubscribeFinish = useAuthStore.persist.onFinishHydration(listener);
  return () => {
    unsubscribeStart();
    unsubscribeFinish();
  };
}

const isHydrated = () => useAuthStore.persist?.hasHydrated() ?? true;

export default function CatalogAdminGate({ title, children }: {
  title: string;
  children: (adminId: string) => ReactNode;
}) {
  const hydrated = useSyncExternalStore(subscribeToHydration, isHydrated, () => false);
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.accessToken);

  if (hydrated && user?.role === "ADMIN" && token) {
    return children(user._id);
  }

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {!hydrated ? (
        <p className="mt-4 text-sm text-muted-foreground" role="status">Đang kiểm tra phiên đăng nhập…</p>
      ) : (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-muted px-4 py-4">
          <LockKeyhole className="mt-0.5 size-5 shrink-0 text-green-800 dark:text-green-300" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-foreground">
              {user && token ? "Trang này dành cho quản trị viên." : "Cần đăng nhập bằng tài khoản quản trị."}
            </p>
            {(!user || !token) && <Link href="/login" className="mt-2 inline-block text-sm font-semibold text-green-800 dark:text-green-300 underline underline-offset-4">Đến trang đăng nhập</Link>}
          </div>
        </div>
      )}
    </section>
  );
}
