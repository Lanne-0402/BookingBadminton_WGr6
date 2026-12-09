"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  LogIn,
  MapPin,
  Package,
  Phone,
  Plus,
  RefreshCw,
  User as UserIcon,
  XCircle,
} from "lucide-react";
import type { Booking, BookingStatus, PaginatedResponse } from "@/types";
import { useAuthStore } from "@/store/useAuthStore";
import { cancelBooking, getApiErrorMessage, getMyBookings } from "@/lib/bookingApi";
import { BOOKING_STATUS_META, formatDateVN, formatVnd } from "@/lib/bookingFormat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | BookingStatus;

const PAGE_LIMIT = 10;
const MAX_CANCEL_REASON_LEN = 300;

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: BOOKING_STATUS_META.PENDING.label },
  { value: "CONFIRMED", label: BOOKING_STATUS_META.CONFIRMED.label },
  { value: "COMPLETED", label: BOOKING_STATUS_META.COMPLETED.label },
  { value: "CANCELLED", label: BOOKING_STATUS_META.CANCELLED.label },
];

type BookingsSnapshot = Array<[readonly unknown[], PaginatedResponse<Booking> | undefined]>;

function getCourtDisplay(booking: Booking): { name: string; slug?: string } {
  if (typeof booking.courtId === "object" && booking.courtId !== null) {
    return {
      name: booking.courtId.name || "Sân cầu lông",
      slug: booking.courtId.slug || undefined,
    };
  }
  return { name: "Sân cầu lông" };
}

function getFacilityDisplay(booking: Booking): { name: string; district: string } {
  if (typeof booking.facilityId === "object" && booking.facilityId !== null) {
    return {
      name: booking.facilityId.name || "",
      district: booking.facilityId.district || "",
    };
  }
  return { name: "", district: "" };
}

function getExtrasSummary(booking: Booking): string {
  const parts: string[] = [];
  if (booking.extras?.racketCount > 0) {
    parts.push(`${booking.extras.racketCount} vợt`);
  }
  if (booking.extras?.shuttlecockTubes > 0) {
    parts.push(`${booking.extras.shuttlecockTubes} ống cầu`);
  }
  return parts.join(" · ");
}

export default function MyBookingsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);

  const [statusTab, setStatusTab] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState<number>(1);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState<string>("");

  const bookingsQuery = useQuery({
    queryKey: ["my-bookings", statusTab, page],
    queryFn: () =>
      getMyBookings({
        status: statusTab === "ALL" ? undefined : statusTab,
        page,
        limit: PAGE_LIMIT,
      }),
    enabled: Boolean(user),
  });

  const cancelMutation = useMutation<
    Booking,
    unknown,
    { bookingId: string; cancelReason?: string },
    { previousQueries: BookingsSnapshot }
  >({
    mutationFn: ({ bookingId, cancelReason }) => cancelBooking(bookingId, cancelReason),
    onMutate: async ({ bookingId, cancelReason }) => {
      await queryClient.cancelQueries({ queryKey: ["my-bookings"] });
      const previousQueries = queryClient.getQueriesData<PaginatedResponse<Booking>>({
        queryKey: ["my-bookings"],
      });

      for (const [queryKey, oldData] of previousQueries) {
        if (!oldData) continue;
        const nextItems = oldData.data.map((item) =>
          item._id === bookingId
            ? {
                ...item,
                status: "CANCELLED" as const,
                ...(cancelReason ? { cancelReason } : {}),
              }
            : item
        );
        queryClient.setQueryData<PaginatedResponse<Booking>>(queryKey, {
          ...oldData,
          data: nextItems,
        });
      }

      return { previousQueries };
    },
    onError: (err, _variables, context) => {
      if (context?.previousQueries) {
        for (const [queryKey, oldData] of context.previousQueries) {
          queryClient.setQueryData(queryKey, oldData);
        }
      }
      toast.error(getApiErrorMessage(err, "Không thể hủy đơn đặt sân"));
    },
    onSuccess: () => {
      toast.success("Hủy đơn đặt sân thành công");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
    },
  });

  const handleTabChange = (nextValue: string) => {
    setStatusTab(nextValue as StatusFilter);
    setPage(1);
  };

  const handleOpenCancelDialog = (booking: Booking) => {
    setCancelTarget(booking);
    setCancelReasonInput("");
  };

  const handleCloseCancelDialog = (open: boolean) => {
    if (!open) {
      setCancelTarget(null);
      setCancelReasonInput("");
    }
  };

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    const trimmedReason = cancelReasonInput.trim();
    const bookingId = cancelTarget._id;

    setCancelTarget(null);
    setCancelReasonInput("");

    cancelMutation.mutate({
      bookingId,
      ...(trimmedReason ? { cancelReason: trimmedReason } : {}),
    });
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
        <Card className="border border-green-100 bg-white text-center shadow-sm dark:border-green-950 dark:bg-[#0f1c15]">
          <CardHeader className="pb-2">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400">
              <LogIn className="size-6" />
            </div>
            <CardTitle className="text-xl font-semibold">Đăng nhập để xem lịch đặt sân</CardTitle>
            <CardDescription>
              Theo dõi trạng thái đơn đặt, xem mã đặt sân và hủy lịch trực tuyến nhanh chóng.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center gap-2 pt-2 sm:flex-row">
            <Button
              asChild
              className="h-10 bg-green-600 px-6 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
            >
              <Link href="/login">
                <LogIn className="size-4" />
                Đăng nhập ngay
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-10 border-green-200 hover:bg-green-50 dark:border-green-900 dark:hover:bg-green-950/60"
            >
              <Link href="/courts">Xem danh sách sân</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const bookings = bookingsQuery.data?.data ?? [];
  const pagination = bookingsQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Lịch đặt sân của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý các khung giờ đã đặt, theo dõi trạng thái xác nhận và hủy lịch trước giờ chơi.
          </p>
        </div>
        <Button
          asChild
          className="h-9 w-fit bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
        >
          <Link href="/courts">
            <Plus className="size-4" />
            Đặt sân mới
          </Link>
        </Button>
      </div>

      {/* Status Filter Tabs */}
      <div className="mt-6">
        <Tabs value={statusTab} onValueChange={handleTabChange}>
          <div className="overflow-x-auto pb-1">
            <TabsList className="h-10 w-full min-w-max border border-green-100 bg-green-50/70 p-1 sm:w-auto dark:border-green-950 dark:bg-[#0f1c15]">
              {STATUS_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="px-3 text-xs font-medium data-active:bg-white data-active:text-green-700 dark:data-active:bg-green-950/80 dark:data-active:text-green-300 sm:text-sm"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
      </div>

      {/* Content */}
      <div className="mt-5 space-y-4">
        {bookingsQuery.isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card
                key={idx}
                className="border border-green-100 bg-white dark:border-green-950 dark:bg-[#0f1c15]"
              >
                <CardContent className="space-y-3 py-1">
                  <div className="flex items-center justify-between gap-2">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-5 w-24 rounded-full" />
                  </div>
                  <Skeleton className="h-5 w-60" />
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                  <Separator className="bg-green-100 dark:bg-green-950" />
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-6 w-28" />
                    <Skeleton className="h-8 w-24" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : bookingsQuery.isError ? (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertTitle>Không tải được danh sách lịch đặt</AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
              <span>
                {getApiErrorMessage(bookingsQuery.error, "Đã có lỗi xảy ra khi tải dữ liệu")}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void bookingsQuery.refetch()}
                className="w-fit"
              >
                <RefreshCw className="size-3" />
                Thử lại
              </Button>
            </AlertDescription>
          </Alert>
        ) : bookings.length === 0 ? (
          <Card className="border border-dashed border-green-200 bg-white py-10 text-center dark:border-green-900 dark:bg-[#0f1c15]">
            <CardContent className="flex flex-col items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-full bg-green-50 text-green-600 dark:bg-green-950/60 dark:text-green-400">
                <CalendarX2 className="size-6" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-semibold text-foreground">
                  {statusTab === "ALL"
                    ? "Bạn chưa có đơn đặt sân nào"
                    : `Không có đơn đặt nào ở trạng thái "${BOOKING_STATUS_META[statusTab].label}"`}
                </p>
                <p className="text-sm text-muted-foreground">
                  Chọn ngay một khung giờ trống để ra sân cùng bạn bè.
                </p>
              </div>
              <Button
                asChild
                className="mt-1 h-9 bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
              >
                <Link href="/courts">Khám phá sân cầu lông</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="space-y-4">
              {bookings.map((booking) => {
                const court = getCourtDisplay(booking);
                const facility = getFacilityDisplay(booking);
                const extrasSummary = getExtrasSummary(booking);
                const statusMeta = BOOKING_STATUS_META[booking.status];
                const canCancel = booking.status === "PENDING" || booking.status === "CONFIRMED";

                return (
                  <Card
                    key={booking._id}
                    data-testid="my-booking-card"
                    className="border border-green-100 bg-white shadow-xs transition-shadow hover:shadow-sm dark:border-green-950 dark:bg-[#0f1c15]"
                  >
                    <CardHeader className="gap-2 border-b border-green-100/80 pb-3 dark:border-green-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-green-200/80 bg-[#fafdfb] px-2 py-0.5 font-mono text-xs font-semibold text-green-700 dark:border-green-900 dark:bg-[#08110c] dark:text-green-400">
                            {booking.bookingCode}
                          </span>
                          <Badge
                            variant="outline"
                            data-testid="booking-status-badge"
                            className={cn("gap-1.5 font-medium", statusMeta.badgeClassName)}
                          >
                            <span className={cn("size-1.5 rounded-full", statusMeta.dotClassName)} />
                            {statusMeta.label}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1 font-medium text-foreground">
                            <CalendarDays className="size-3.5 text-green-600 dark:text-green-400" />
                            {formatDateVN(booking.date)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium text-foreground">
                            <Clock className="size-3.5 text-green-600 dark:text-green-400" />
                            {booking.startTime} – {booking.endTime} ({booking.durationHours} giờ)
                          </span>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 pt-1">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 space-y-1.5">
                          <h2 className="text-base font-semibold text-foreground">
                            {court.slug ? (
                              <Link
                                href={`/courts/${court.slug}`}
                                className="hover:text-green-700 hover:underline dark:hover:text-green-400"
                              >
                                {court.name}
                              </Link>
                            ) : (
                              court.name
                            )}
                          </h2>

                          {(facility.name || facility.district) && (
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <MapPin className="size-3.5 shrink-0 text-green-600 dark:text-green-400" />
                              <span>
                                {[facility.name, facility.district].filter(Boolean).join(" · ")}
                              </span>
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <UserIcon className="size-3.5" />
                              {booking.customerName}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="size-3.5" />
                              {booking.customerPhone}
                            </span>
                            {extrasSummary && (
                              <span className="inline-flex items-center gap-1 text-foreground">
                                <Package className="size-3.5 text-green-600 dark:text-green-400" />
                                {extrasSummary}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Price breakdown */}
                        <div className="shrink-0 rounded-xl border border-green-100 bg-[#fafdfb] px-3.5 py-2.5 text-xs sm:min-w-52 dark:border-green-950 dark:bg-[#08110c]">
                          <div className="flex items-center justify-between gap-4 text-muted-foreground">
                            <span>Tiền sân</span>
                            <span className="tabular-nums text-foreground">
                              {formatVnd(booking.courtPrice)}
                            </span>
                          </div>
                          {booking.discountAmount > 0 && (
                            <div className="mt-1 flex items-center justify-between gap-4 text-green-700 dark:text-green-400">
                              <span>Giảm giá ≥ 2h</span>
                              <span className="tabular-nums">
                                -{formatVnd(booking.discountAmount)}
                              </span>
                            </div>
                          )}
                          {booking.extras?.extrasTotal > 0 && (
                            <div className="mt-1 flex items-center justify-between gap-4 text-muted-foreground">
                              <span>Phụ kiện</span>
                              <span className="tabular-nums text-foreground">
                                {formatVnd(booking.extras.extrasTotal)}
                              </span>
                            </div>
                          )}
                          <Separator className="my-1.5 bg-green-100 dark:bg-green-950" />
                          <div className="flex items-center justify-between gap-4 text-sm font-semibold">
                            <span className="text-foreground">Tổng cộng</span>
                            <span className="tabular-nums text-green-700 dark:text-green-400">
                              {formatVnd(booking.totalPrice)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {booking.note?.trim() && (
                        <p className="rounded-lg border border-green-100/80 bg-[#fafdfb] px-3 py-2 text-xs text-muted-foreground dark:border-green-950 dark:bg-[#08110c]">
                          <span className="font-medium text-foreground">Ghi chú: </span>
                          {booking.note}
                        </p>
                      )}

                      {booking.cancelReason?.trim() && (
                        <p className="rounded-lg border border-red-200/80 bg-red-50/70 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                          <span className="font-medium">Lý do hủy: </span>
                          {booking.cancelReason}
                        </p>
                      )}

                      {canCancel && (
                        <>
                          <Separator className="bg-green-100/80 dark:bg-green-950" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Info className="size-3.5 text-green-600 dark:text-green-400" />
                              Hỗ trợ hủy miễn phí trước giờ chơi tối thiểu 2 tiếng
                            </span>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              data-testid="cancel-booking-btn"
                              disabled={
                                cancelMutation.isPending &&
                                cancelMutation.variables?.bookingId === booking._id
                              }
                              onClick={() => handleOpenCancelDialog(booking)}
                            >
                              <XCircle className="size-3.5" />
                              Hủy lịch
                            </Button>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Pagination */}
            {pagination && pagination.total > 0 && (
              <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-green-100 bg-white px-4 py-3 text-xs text-muted-foreground sm:flex-row dark:border-green-950 dark:bg-[#0f1c15]">
                <span className="tabular-nums">
                  Trang <strong className="text-foreground">{pagination.page}</strong> /{" "}
                  <strong className="text-foreground">{totalPages}</strong> · Tổng{" "}
                  <strong className="text-foreground">{pagination.total}</strong> đơn
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="border-green-200 dark:border-green-900"
                  >
                    <ChevronLeft className="size-4" />
                    Trang trước
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="border-green-200 dark:border-green-900"
                  >
                    Trang sau
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Destructive Cancel Confirmation AlertDialog */}
      <AlertDialog open={Boolean(cancelTarget)} onOpenChange={handleCloseCancelDialog}>
        <AlertDialogContent className="border border-green-100 bg-white sm:max-w-md dark:border-green-950 dark:bg-[#0f1c15]">
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận hủy đơn đặt sân?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                {cancelTarget && (
                  <p>
                    Bạn sắp hủy đơn{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {cancelTarget.bookingCode}
                    </span>{" "}
                    ({getCourtDisplay(cancelTarget).name} · {formatDateVN(cancelTarget.date)}{" "}
                    {cancelTarget.startTime}–{cancelTarget.endTime}).
                  </p>
                )}
                <p className="rounded-md border border-amber-200/80 bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                  Chỉ được hủy lịch trước giờ chơi tối thiểu 2 tiếng.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason-input" className="text-xs font-medium">
              Lý do hủy (tùy chọn)
            </Label>
            <Textarea
              id="cancel-reason-input"
              data-testid="cancel-reason-input"
              rows={3}
              maxLength={MAX_CANCEL_REASON_LEN}
              value={cancelReasonInput}
              onChange={(e) => setCancelReasonInput(e.target.value)}
              placeholder="VD: Bận việc đột xuất, đổi lịch chơi sang hôm khác..."
              className="resize-none border-green-200 bg-white dark:border-green-900 dark:bg-[#08110c]"
            />
            <p className="text-right text-[11px] tabular-nums text-muted-foreground">
              {cancelReasonInput.length}/{MAX_CANCEL_REASON_LEN}
            </p>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel>Giữ lại đơn</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              data-testid="confirm-cancel-btn"
              disabled={cancelMutation.isPending}
              onClick={handleConfirmCancel}
            >
              Xác nhận hủy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
