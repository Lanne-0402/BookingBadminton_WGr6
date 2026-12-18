"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import type { Booking, BookingStatus, PaymentMethod } from "@/types";

interface ActionResult<T> {
  success: boolean;
  data?: T;
  message?: string;
}

const API_BASE = (
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000/api"
).replace(/\/$/, "");

async function resolveBearerToken(explicitToken?: string): Promise<string | null> {
  if (explicitToken && explicitToken.trim()) return explicitToken.trim();
  const store = await cookies();
  const fromCookie =
    store.get("sb_access_token")?.value ||
    store.get("accessToken")?.value ||
    null;
  if (fromCookie) return decodeURIComponent(fromCookie);
  return null;
}

async function callBackend<T>(
  path: string,
  method: "POST" | "PATCH",
  body: Record<string, unknown>,
  explicitToken?: string,
  idempotencyKey?: string
): Promise<ActionResult<T>> {
  const token = await resolveBearerToken(explicitToken);
  if (!token) {
    return { success: false, message: "Phiên đăng nhập hết hạn, vui lòng đăng nhập lại" };
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: T;
      message?: string;
      errors?: Array<{ message?: string }>;
    } | null;

    if (!res.ok || !json?.success) {
      const msg =
        json?.errors?.find((e) => e?.message)?.message ||
        json?.message ||
        "Thao tác thất bại, vui lòng thử lại";
      return { success: false, message: msg };
    }

    return { success: true, data: json.data, message: json.message };
  } catch {
    return { success: false, message: "Không thể kết nối tới máy chủ" };
  }
}

export async function cancelBookingServerAction(input: {
  bookingId: string;
  cancelReason?: string;
  accessToken?: string;
}): Promise<ActionResult<Booking>> {
  const reason = input.cancelReason?.trim();
  const result = await callBackend<Booking>(
    `/bookings/${encodeURIComponent(input.bookingId)}/cancel`,
    "PATCH",
    reason ? { cancelReason: reason } : {},
    input.accessToken
  );

  if (result.success) {
    revalidatePath("/my-bookings");
    revalidatePath("/admin/bookings");
    revalidatePath("/admin/stats");
  }
  return result;
}

export async function updateAdminBookingStatusServerAction(input: {
  bookingId: string;
  status: BookingStatus;
  cancelReason?: string;
  accessToken?: string;
}): Promise<ActionResult<Booking>> {
  const reason = input.cancelReason?.trim();
  const result = await callBackend<Booking>(
    `/admin/bookings/${encodeURIComponent(input.bookingId)}/status`,
    "PATCH",
    reason ? { status: input.status, cancelReason: reason } : { status: input.status },
    input.accessToken
  );

  if (result.success) {
    revalidatePath("/admin/bookings");
    revalidatePath("/admin/stats");
    revalidatePath("/my-bookings");
  }
  return result;
}

export async function payBookingMockServerAction(input: {
  bookingId: string;
  paymentMethod?: PaymentMethod;
  accessToken?: string;
  idempotencyKey?: string;
}): Promise<ActionResult<Booking>> {
  const result = await callBackend<Booking>(
    `/bookings/${encodeURIComponent(input.bookingId)}/pay`,
    "POST",
    { paymentMethod: input.paymentMethod || "VIETQR" },
    input.accessToken,
    input.idempotencyKey
  );

  if (result.success) {
    revalidatePath("/my-bookings");
    revalidatePath("/admin/bookings");
    revalidatePath("/admin/stats");
  }
  return result;
}
