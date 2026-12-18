"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  LogIn,
  MapPin,
  QrCode,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { Booking, BookingStatus, PaginatedResponse } from "@/types";
import { useAuthStore } from "@/store/useAuthStore";
import { getApiErrorMessage, getMyBookings } from "@/lib/bookingApi";
import { BOOKING_STATUS_META, formatDateVN, formatVnd } from "@/lib/bookingFormat";
import { getPaymentMeta, printBookingReceiptPdf } from "@/lib/bookingExport";
import { cancelBookingServerAction } from "@/app/actions/bookingActions";
import { VietQrPayDialog } from "@/components/booking/VietQrPayDialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

type StatusTab = "ALL" | BookingStatus;

const PAGE_LIMIT = 8;

const STATUS_TABS: ReadonlyArray<{ value: StatusTab; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ xác nhận" },
  { value: "CONFIRMED", label: "Đã xác nhận" },
  { value: "COMPLETED", label: "Hoàn thành" },
  { value: "CANCELLED", label: "Đã hủy" },
];

function getCourtName(booking: Booking): string {
  return typeof booking.courtId === "object" && booking.courtId
    ? booking.courtId.name
    : "Sân cầu lông";
}

function getFacilityLabel(booking: Booking): string {
  if (typeof booking.facilityId !== "object" || !booking.facilityId) return "";
  return [booking.facilityId.name, booking.facilityId.district].filter(Boolean).join(" · ");
}

function splitDateBadge(ymd: string): { day: string; month: string } {
  const parts = ymd.split("-");
  if (parts.length !== 3) return { day: ymd, month: "" };
  return { day: parts[2], month: `Th${Number(parts[1])}` };
}

export default function MyBookingsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);

  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [page, setPage] = useState<number>(1);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [payTarget, setPayTarget] = useState<Booking | null>(null);

  const queryKey = ["my-bookings", user?._id ?? "guest", statusTab, page] as const;

  useEffect(() => {
    if (hasHydrated && !user?._id) {
      queryClient.removeQueries({ queryKey: ["my-bookings"] });
    }
  }, [hasHydrated, user?._id, queryClient]);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () =>
      getMyBookings({
        status: statusTab === "ALL" ? undefined : statusTab,
        page,
        limit: PAGE_LIMIT,
      }),
    enabled: Boolean(hasHydrated && user?._id),
    staleTime: 15_000,
  });

  // Optimistic Cancel backed by Next.js Server Action
  const cancelMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) => {
      const hasAuthCookie =
        typeof document !== "undefined" && document.cookie.includes("sb_access_token=");
      const token =
        !hasAuthCookie && typeof window !== "undefined"
          ? localStorage.getItem("accessToken") || undefined
          : undefined;
      const result = await cancelBookingServerAction({
        bookingId: id,
        cancelReason: reason,
        accessToken: token,
      });
      if (!result.success || !result.data) {
        throw new Error(result.message || "Không thể hủy đơn đặt sân");
      }
      return result.data;
    },
    onMutate: async ({ id, reason }) => {
      await queryClient.cancelQueries({ queryKey: ["my-bookings"] });
      const previous = queryClient.getQueriesData<PaginatedResponse<Booking>>({
        queryKey: ["my-bookings"],
      });

      queryClient.setQueriesData<PaginatedResponse<Booking>>(
        { queryKey: ["my-bookings"] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((b) =>
              b._id === id
                ? {
                    ...b,
                    status: "CANCELLED" as BookingStatus,
                    paymentStatus: b.paymentStatus === "PAID" ? "REFUNDED" : b.paymentStatus,
                    cancelReason: reason?.trim() || b.cancelReason,
                  }
                : b
            ),
          };
        }
      );

      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        for (const [key, snapshot] of context.previous) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(getApiErrorMessage(err, "Không thể hủy đơn đặt sân"));
    },
    onSuccess: () => {
      toast.success("Đã hủy đơn đặt sân");
      setCancelTarget(null);
      setCancelReason("");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["court-slots"] });
    },
  });

  const bookings = useMemo(() => data?.data ?? [], [data?.data]);
  const pagination = data?.pagination;

  // Focal Hero: highlight the nearest upcoming active booking on page 1
  const { heroBooking, listBookings } = useMemo(() => {
    if (page !== 1 || statusTab === "COMPLETED" || statusTab === "CANCELLED") {
      return { heroBooking: null as Booking | null, listBookings: bookings };
    }
    const activeIdx = bookings.findIndex(
      (b) => b.status === "CONFIRMED" || b.status === "PENDING"
    );
    if (activeIdx === -1) return { heroBooking: null, listBookings: bookings };
    return {
      heroBooking: bookings[activeIdx],
      listBookings: bookings.filter((_, i) => i !== activeIdx),
    };
  }, [bookings, page, statusTab]);

  if (!hasHydrated) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <CalendarDays className="mx-auto size-8 text-emerald-600" />
        <h1 className="mt-3 text-xl font-medium tracking-[-0.01em] text-foreground">
          Đăng nhập để xem lịch đặt sân
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Theo dõi lịch sắp tới, thanh toán VietQR và xuất phiếu đặt sân PDF
        </p>
        <Button asChild className="mt-5 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700">
          <Link href="/login">
            <LogIn className="size-4" />
            Đăng nhập ngay
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-foreground sm:text-3xl">
            Lịch đặt sân của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý lịch chơi, thanh toán VietQR và in phiếu sân · Hủy miễn phí trước giờ chơi 2 tiếng
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 text-muted-foreground"
          >
            <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} />
            Làm mới
          </Button>
          <Button asChild size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700">
            <Link href="/courts">Đặt sân mới</Link>
          </Button>
        </div>
      </div>

      {/* Flat Underline Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border">
        {STATUS_TABS.map((tab) => {
          const active = tab.value === statusTab;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusTab(tab.value);
                setPage(1);
              }}
              className={cn(
                "relative whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600" />
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full rounded-xl" />
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        </div>
      ) : isError ? (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Không tải được danh sách đơn</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-2">
            <span>{getApiErrorMessage(error)}</span>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-14 text-center">
          <CalendarDays className="mx-auto size-8 text-muted-foreground/60" />
          <p className="mt-3 text-sm font-medium text-foreground">Chưa có đơn đặt sân nào</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Chọn cụm sân và giữ chỗ khung giờ đẹp chỉ trong 30 giây.
          </p>
          <Button asChild size="sm" className="mt-4 bg-emerald-600 text-white hover:bg-emerald-700">
            <Link href="/courts">Khám phá sân trống</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* FOCAL HERO TICKET: Nearest upcoming active booking */}
          {heroBooking && (() => {
            const meta = BOOKING_STATUS_META[heroBooking.status];
            const payMeta = getPaymentMeta(heroBooking.paymentStatus);
            const dateBadge = splitDateBadge(heroBooking.date);
            const canCancel =
              heroBooking.status === "PENDING" || heroBooking.status === "CONFIRMED";
            const canPay = heroBooking.paymentStatus !== "PAID" && canCancel;

            return (
              <section className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Lịch sắp tới
                </p>
                <div
                  data-testid="my-booking-card"
                  className="grid overflow-hidden rounded-xl border border-border border-l-2 border-l-emerald-600 bg-card sm:grid-cols-[156px_1fr_auto]"
                >
                  {/* Ticket Left Stub: Court Scoreboard Date & Time */}
                  <div className="flex flex-row items-center justify-between border-b border-dashed border-border bg-muted/40 px-5 py-4 sm:flex-col sm:justify-center sm:border-r sm:border-b-0">
                    <div className="text-left sm:text-center">
                      <span className="font-mono text-xs text-muted-foreground">
                        {dateBadge.month}
                      </span>
                      <div className="font-mono text-3xl font-medium leading-none tabular-nums text-foreground">
                        {dateBadge.day}
                      </div>
                    </div>
                    <div className="text-right sm:mt-2 sm:text-center">
                      <div className="font-mono text-sm font-medium tabular-nums text-foreground">
                        {heroBooking.startTime}–{heroBooking.endTime}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {heroBooking.durationHours} giờ
                      </span>
                    </div>
                  </div>

                  {/* Ticket Center Info */}
                  <div className="flex flex-col justify-between gap-3 p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="font-mono font-semibold text-foreground">
                          {heroBooking.bookingCode}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                          <span className={cn("size-1.5 rounded-full", meta.dotClassName)} />
                          {meta.label}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-medium",
                            payMeta.textClass
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full", payMeta.dotClass)} />
                          {payMeta.label}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-lg font-medium tracking-[-0.01em] text-foreground">
                        {getCourtName(heroBooking)}
                      </h2>
                      {getFacilityLabel(heroBooking) && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3.5 shrink-0" />
                          {getFacilityLabel(heroBooking)}
                        </p>
                      )}
                    </div>

                    {(heroBooking.extras.racketCount > 0 ||
                      heroBooking.extras.shuttlecockTubes > 0) && (
                      <p className="text-xs text-muted-foreground">
                        Phụ kiện:{" "}
                        {[
                          heroBooking.extras.racketCount > 0
                            ? `${heroBooking.extras.racketCount} vợt`
                            : null,
                          heroBooking.extras.shuttlecockTubes > 0
                            ? `${heroBooking.extras.shuttlecockTubes} ống cầu`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>

                  {/* Ticket Right Actions */}
                  <div className="flex flex-row items-center justify-between gap-3 border-t border-border/70 px-5 py-4 sm:flex-col sm:items-end sm:justify-between sm:border-t-0 sm:border-l">
                    <div className="sm:text-right">
                      <span className="text-xs text-muted-foreground">Tổng tiền</span>
                      <div className="font-mono text-xl font-medium tabular-nums text-foreground">
                        {formatVnd(heroBooking.totalPrice)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canPay && (
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                          onClick={() => setPayTarget(heroBooking)}
                        >
                          <QrCode className="size-3.5" />
                          Thanh toán
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs"
                        onClick={() => printBookingReceiptPdf(heroBooking)}
                      >
                        <FileText className="size-3.5" />
                        PDF
                      </Button>
                      {canCancel && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 gap-1 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => {
                            setCancelTarget(heroBooking);
                            setCancelReason("");
                          }}
                          data-testid="cancel-booking-btn"
                        >
                          <XCircle className="size-3.5" />
                          Hủy
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Compact Flat List for Remaining / Historical Bookings */}
          {listBookings.length > 0 && (
            <section className="space-y-2">
              {heroBooking && (
                <p className="text-sm font-medium text-muted-foreground">
                  Các đơn khác
                </p>
              )}
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {listBookings.map((booking) => {
                  const meta = BOOKING_STATUS_META[booking.status];
                  const payMeta = getPaymentMeta(booking.paymentStatus);
                  const canCancel = booking.status === "PENDING" || booking.status === "CONFIRMED";
                  const canPay = booking.paymentStatus !== "PAID" && canCancel;

                  return (
                    <div
                      key={booking._id}
                      data-testid="my-booking-card"
                      className="flex flex-col justify-between gap-3 px-4 py-3.5 transition hover:bg-muted/30 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-24 shrink-0">
                          <div className="text-xs font-semibold tabular-nums text-foreground">
                            {formatDateVN(booking.date)}
                          </div>
                          <div className="text-xs tabular-nums text-muted-foreground">
                            {booking.startTime}–{booking.endTime}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-foreground">
                              {getCourtName(booking)}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              {booking.bookingCode}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <span className={cn("size-1.5 rounded-full", meta.dotClassName)} />
                              {meta.label}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5",
                                payMeta.textClass
                              )}
                            >
                              <span className={cn("size-1.5 rounded-full", payMeta.dotClass)} />
                              {payMeta.label}
                            </span>
                            {booking.cancelReason && (
                              <span className="truncate text-destructive/80">
                                Lý do: {booking.cancelReason}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {formatVnd(booking.totalPrice)}
                        </span>
                        <div className="flex items-center gap-1">
                          {canPay && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 gap-1 px-2 text-xs text-emerald-700 dark:text-emerald-400"
                              onClick={() => setPayTarget(booking)}
                            >
                              <QrCode className="size-3" />
                              QR
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground"
                            onClick={() => printBookingReceiptPdf(booking)}
                            title="In phiếu PDF"
                          >
                            <FileText className="size-3.5" />
                          </Button>
                          {canCancel && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => {
                                setCancelTarget(booking);
                                setCancelReason("");
                              }}
                              data-testid="cancel-booking-btn"
                            >
                              Hủy
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Trang {pagination.page} / {pagination.totalPages} ({pagination.total} đơn)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="size-3.5" />
                  Trước
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 gap-1 text-xs"
                >
                  Sau
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Destructive Cancel Dialog */}
      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open && !cancelMutation.isPending) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận hủy đơn đặt sân?</AlertDialogTitle>
            <AlertDialogDescription>
              Đơn{" "}
              <span className="font-mono font-semibold text-foreground">
                {cancelTarget?.bookingCode}
              </span>{" "}
              ({cancelTarget ? `${formatDateVN(cancelTarget.date)} ${cancelTarget.startTime}–${cancelTarget.endTime}` : ""})
              sẽ bị hủy và giải phóng khung giờ. Nếu đã thanh toán, trạng thái sẽ tự chuyển sang Hoàn tiền.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-1">
            <Label htmlFor="cancel-reason" className="text-xs">
              Lý do hủy (tuỳ chọn)
            </Label>
            <Textarea
              id="cancel-reason"
              rows={2}
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="VD: Thay đổi kế hoạch..."
              data-testid="cancel-reason-input"
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelMutation.isPending}>Giữ lại</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelMutation.isPending}
              data-testid="confirm-cancel-btn"
              onClick={() => {
                if (!cancelTarget) return;
                cancelMutation.mutate({
                  id: cancelTarget._id,
                  reason: cancelReason.trim() || undefined,
                });
              }}
            >
              {cancelMutation.isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Xác nhận hủy
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* VietQR Mock Payment Dialog */}
      <VietQrPayDialog
        booking={payTarget}
        open={Boolean(payTarget)}
        onOpenChange={(open) => {
          if (!open) setPayTarget(null);
        }}
        onPaid={() => {
          void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
        }}
      />
    </div>
  );
}
