import axios from "axios";
import api from "@/lib/api";
import type {
  AdminBookingsQuery,
  AiAssistantResponse,
  AiChatPayload,
  ApiResponse,
  Booking,
  BookingHold,
  BookingQuote,
  BookingQuotePayload,
  CreateBookingPayload,
  CreateSlotHoldPayload,
  Facility,
  MyBookingsQuery,
  PaginatedResponse,
  PaymentMethod,
  ReleaseSlotHoldResponse,
  SlotsResponse,
  StatsOverview,
  UpdateBookingStatusPayload,
} from "@/types";

interface ApiErrorBody {
  success?: boolean;
  message?: string;
  errors?: Array<{ field?: string; message?: string }>;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Đã có lỗi xảy ra, vui lòng thử lại"
): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    const data = error.response?.data;
    const firstValidationMsg = data?.errors?.find(
      (item) => typeof item?.message === "string" && item.message.trim().length > 0
    )?.message;
    if (firstValidationMsg) return firstValidationMsg;

    if (typeof data?.message === "string" && data.message.trim().length > 0) {
      return data.message;
    }
    return fallback;
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
}

export async function getCourtSlots(courtId: string, date: string): Promise<SlotsResponse> {
  const { data } = await api.get<ApiResponse<SlotsResponse>>(
    `/courts/${encodeURIComponent(courtId)}/slots`,
    { params: { date } }
  );
  return data.data;
}

export async function getBookingQuote(payload: BookingQuotePayload): Promise<BookingQuote> {
  const { data } = await api.post<ApiResponse<BookingQuote>>("/bookings/quote", payload);
  return data.data;
}

export async function createSlotHold(payload: CreateSlotHoldPayload): Promise<BookingHold> {
  const { data } = await api.post<ApiResponse<BookingHold>>("/bookings/holds", payload);
  return data.data;
}

export async function releaseSlotHold(holdId: string): Promise<ReleaseSlotHoldResponse> {
  const { data } = await api.delete<ApiResponse<ReleaseSlotHoldResponse>>(
    `/bookings/holds/${encodeURIComponent(holdId)}`
  );
  return data.data;
}

export async function createBooking(
  payload: CreateBookingPayload,
  idempotencyKey?: string
): Promise<Booking> {
  const body: CreateBookingPayload = {
    courtId: payload.courtId,
    date: payload.date,
    startTime: payload.startTime,
    endTime: payload.endTime,
    customerName: payload.customerName.trim(),
    customerPhone: payload.customerPhone.trim(),
    ...(payload.racketCount !== undefined ? { racketCount: payload.racketCount } : {}),
    ...(payload.shuttlecockTubes !== undefined
      ? { shuttlecockTubes: payload.shuttlecockTubes }
      : {}),
    ...(payload.note?.trim() ? { note: payload.note.trim() } : {}),
    ...(payload.holdId?.trim() ? { holdId: payload.holdId.trim() } : {}),
  };

  const { data } = await api.post<ApiResponse<Booking>>(
    "/bookings",
    body,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return data.data;
}

export async function getMyBookings(
  query: MyBookingsQuery = {}
): Promise<PaginatedResponse<Booking>> {
  const params: Record<string, string | number> = {};
  if (query.status) params.status = query.status;
  if (query.page !== undefined) params.page = query.page;
  if (query.limit !== undefined) params.limit = query.limit;

  const { data } = await api.get<PaginatedResponse<Booking>>("/bookings/me", { params });
  return data;
}

export async function getBookingById(id: string): Promise<Booking> {
  const { data } = await api.get<ApiResponse<Booking>>(`/bookings/${encodeURIComponent(id)}`);
  return data.data;
}

export async function cancelBooking(id: string, cancelReason?: string): Promise<Booking> {
  const trimmedReason = typeof cancelReason === "string" ? cancelReason.trim() : "";
  const body = trimmedReason ? { cancelReason: trimmedReason } : {};

  const { data } = await api.patch<ApiResponse<Booking>>(
    `/bookings/${encodeURIComponent(id)}/cancel`,
    body
  );
  return data.data;
}

export async function getAdminBookings(
  query: AdminBookingsQuery = {}
): Promise<PaginatedResponse<Booking>> {
  const params: Record<string, string | number> = {};
  const trimmedQ = query.q?.trim();
  if (trimmedQ) params.q = trimmedQ;
  if (query.status) params.status = query.status;
  if (query.date) params.date = query.date;
  if (query.facilityId) params.facilityId = query.facilityId;
  if (query.page !== undefined) params.page = query.page;
  if (query.limit !== undefined) params.limit = query.limit;

  const { data } = await api.get<PaginatedResponse<Booking>>("/admin/bookings", { params });
  return data;
}

export async function updateAdminBookingStatus(
  id: string,
  payload: UpdateBookingStatusPayload
): Promise<Booking> {
  const trimmedReason =
    typeof payload.cancelReason === "string" ? payload.cancelReason.trim() : "";
  const body: UpdateBookingStatusPayload = trimmedReason
    ? { status: payload.status, cancelReason: trimmedReason }
    : { status: payload.status };

  const { data } = await api.patch<ApiResponse<Booking>>(
    `/admin/bookings/${encodeURIComponent(id)}/status`,
    body
  );
  return data.data;
}

export async function getStatsOverview(): Promise<StatsOverview> {
  const { data } = await api.get<ApiResponse<StatsOverview>>("/stats/overview");
  return data.data;
}

export async function getFacilitiesSafe(): Promise<Facility[]> {
  try {
    const { data } = await api.get<ApiResponse<Facility[]> | PaginatedResponse<Facility>>(
      "/facilities"
    );
    return Array.isArray(data?.data) ? data.data : [];
  } catch {
    return [];
  }
}

export async function payBookingMock(
  id: string,
  paymentMethod: PaymentMethod = "VIETQR",
  idempotencyKey?: string
): Promise<Booking> {
  const { data } = await api.post<ApiResponse<Booking>>(
    `/bookings/${encodeURIComponent(id)}/pay`,
    { paymentMethod },
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return data.data;
}

export function getCourtSlotsStreamUrl(courtId: string, date: string): string {
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api").replace(/\/$/, "");
  return `${base}/courts/${encodeURIComponent(courtId)}/slots/stream?date=${encodeURIComponent(date)}`;
}

export function getVietQrConfig() {
  return {
    bank: (process.env.NEXT_PUBLIC_VIETQR_BANK || "MB").trim(),
    account: (process.env.NEXT_PUBLIC_VIETQR_ACCOUNT || "7939040905").trim(),
    accountName: (
      process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NAME || "LAM QUOC TOAN"
    ).trim(),
  };
}

export function buildVietQrImageUrl(amount: number, bookingCode: string): string {
  const { bank, account, accountName } = getVietQrConfig();
  const addInfo = encodeURIComponent(`BOOBAD ${bookingCode}`);
  const encodedName = encodeURIComponent(accountName);
  return `https://img.vietqr.io/image/${encodeURIComponent(bank)}-${encodeURIComponent(account)}-compact2.png?amount=${Math.max(0, Math.round(amount))}&addInfo=${addInfo}&accountName=${encodedName}`;
}

export async function askAiBookingAssistant(payload: AiChatPayload): Promise<AiAssistantResponse> {
  const { data } = await api.post<ApiResponse<AiAssistantResponse>>("/ai/assistant", payload);
  return data.data;
}
