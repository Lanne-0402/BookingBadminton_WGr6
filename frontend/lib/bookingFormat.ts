import type { BookingStatus } from "@/types";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const MAX_BOOKING_HOURS = 4;
export const MAX_ADVANCE_DAYS = 30;
export const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat("vi-VN").format(safe)}đ`;
}

export function getTodayDateVN(nowMs: number = Date.now()): string {
  return new Date(nowMs + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDaysVN(dateStr: string, days: number): string {
  const baseMs = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) return dateStr;
  return new Date(baseMs + days * DAY_MS).toISOString().slice(0, 10);
}

export function formatDateVN(dateStr: string): string {
  const match = ISO_DATE_RE.exec(dateStr);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatCountdown(remainingMs: number): string {
  const safeMs = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0;
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export interface BookingStatusMeta {
  label: string;
  badgeClassName: string;
  dotClassName: string;
}

export const BOOKING_STATUS_META: Readonly<Record<BookingStatus, BookingStatusMeta>> = {
  PENDING: {
    label: "Chờ xác nhận",
    badgeClassName:
      "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300",
    dotClassName: "bg-amber-500",
  },
  CONFIRMED: {
    label: "Đã xác nhận",
    badgeClassName:
      "border-green-200 bg-green-100 text-green-800 dark:border-green-800/60 dark:bg-green-950/60 dark:text-green-300",
    dotClassName: "bg-green-600 dark:bg-green-400",
  },
  COMPLETED: {
    label: "Hoàn thành",
    badgeClassName:
      "border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300",
    dotClassName: "bg-emerald-600 dark:bg-emerald-400",
  },
  CANCELLED: {
    label: "Đã hủy",
    badgeClassName:
      "border-red-200 bg-red-100 text-red-800 dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300",
    dotClassName: "bg-red-500",
  },
};

export const ADMIN_NEXT_STATUSES: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};
