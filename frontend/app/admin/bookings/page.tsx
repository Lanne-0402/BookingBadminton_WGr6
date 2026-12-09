"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import type { Booking, BookingStatus } from "@/types";
import {
  getAdminBookings,
  getApiErrorMessage,
  getFacilitiesSafe,
  updateAdminBookingStatus,
} from "@/lib/bookingApi";
import {
  ADMIN_NEXT_STATUSES,
  BOOKING_STATUS_META,
  formatDateVN,
  formatVnd,
} from "@/lib/bookingFormat";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | BookingStatus;

const PAGE_LIMIT = 10;
const MAX_CANCEL_REASON_LEN = 300;

function getCourtName(booking: Booking): string {
  if (typeof booking.courtId === "object" && booking.courtId !== null) {
    return booking.courtId.name || "Sân cầu lông";
  }
  return "Sân cầu lông";
}

function getFacilityName(booking: Booking): string {
  if (typeof booking.facilityId === "object" && booking.facilityId !== null) {
    return [booking.facilityId.name, booking.facilityId.district].filter(Boolean).join(" · ");
  }
  return "";
}

function getStatusSuccessMessage(nextStatus: BookingStatus): string {
  switch (nextStatus) {
    case "CONFIRMED":
      return "Đã duyệt đơn đặt sân";
    case "COMPLETED":
      return "Đã đánh dấu hoàn thành đơn đặt sân";
    case "CANCELLED":
      return "Đã hủy đơn đặt sân";
    default:
      return "Cập nhật trạng thái đơn thành công";
  }
}

export default function AdminBookingsPage() {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedQ, setDebouncedQ] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [facilityFilter, setFacilityFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);

  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState<string>("");

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQ) return;
    const timer = setTimeout(() => {
      setDebouncedQ(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedQ]);

  const facilitiesQuery = useQuery({
    queryKey: ["facilities-safe"],
    queryFn: getFacilitiesSafe,
    staleTime: 5 * 60 * 1000,
  });

  const bookingsQuery = useQuery({
    queryKey: [
      "admin-bookings",
      {
        q: debouncedQ,
        status: statusFilter,
        date: dateFilter,
        facilityId: facilityFilter,
        page,
      },
    ],
    queryFn: () =>
      getAdminBookings({
        q: debouncedQ || undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        date: dateFilter || undefined,
        facilityId: facilityFilter === "ALL" ? undefined : facilityFilter,
        page,
        limit: PAGE_LIMIT,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      bookingId,
      status,
      cancelReason,
    }: {
      bookingId: string;
      status: BookingStatus;
      cancelReason?: string;
    }) =>
      updateAdminBookingStatus(bookingId, {
        status,
        ...(cancelReason ? { cancelReason } : {}),
      }),
    onSuccess: (_updated, variables) => {
      toast.success(getStatusSuccessMessage(variables.status));
      void queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["stats-overview"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể cập nhật trạng thái đơn"));
    },
  });

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    statusFilter !== "ALL" ||
    dateFilter.length > 0 ||
    facilityFilter !== "ALL";

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedQ("");
    setStatusFilter("ALL");
    setDateFilter("");
    setFacilityFilter("ALL");
    setPage(1);
  };

  const handleDirectTransition = (bookingId: string, nextStatus: BookingStatus) => {
    statusMutation.mutate({ bookingId, status: nextStatus });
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

    statusMutation.mutate({
      bookingId,
      status: "CANCELLED",
      ...(trimmedReason ? { cancelReason: trimmedReason } : {}),
    });
  };

  const facilities = facilitiesQuery.data ?? [];
  const bookings = bookingsQuery.data?.data ?? [];
  const pagination = bookingsQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Quản lý Đơn đặt sân
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tra cứu, duyệt đơn, hoàn thành và hủy lịch theo quy trình trạng thái chặt chẽ.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={bookingsQuery.isFetching}
          onClick={() => void bookingsQuery.refetch()}
          className="w-fit border-green-200 hover:bg-green-50 dark:border-green-900 dark:hover:bg-green-950/60"
        >
          <RefreshCw className={cn("size-3.5", bookingsQuery.isFetching && "animate-spin")} />
          Làm mới
        </Button>
      </div>

      {/* Filter Bar */}
      <Card className="border border-green-100 bg-[#fafdfb] shadow-none dark:border-green-950 dark:bg-[#08110c]">
        <CardContent className="grid gap-3 pt-0 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-testid="admin-bookings-search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm mã BDM-..., tên, SĐT..."
              className="h-9 border-green-200 bg-white pl-8 dark:border-green-900 dark:bg-[#0f1c15]"
            />
          </div>

          <div className="lg:col-span-2">
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full border-green-200 bg-white dark:border-green-900 dark:bg-[#0f1c15]">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="PENDING">{BOOKING_STATUS_META.PENDING.label}</SelectItem>
                <SelectItem value="CONFIRMED">{BOOKING_STATUS_META.CONFIRMED.label}</SelectItem>
                <SelectItem value="COMPLETED">{BOOKING_STATUS_META.COMPLETED.label}</SelectItem>
                <SelectItem value="CANCELLED">{BOOKING_STATUS_META.CANCELLED.label}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <Input
              type="date"
              aria-label="Lọc theo ngày chơi"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 border-green-200 bg-white tabular-nums dark:border-green-900 dark:bg-[#0f1c15]"
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              value={facilityFilter}
              onValueChange={(value) => {
                setFacilityFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full border-green-200 bg-white dark:border-green-900 dark:bg-[#0f1c15]">
                <SelectValue placeholder="Tất cả cơ sở" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả cơ sở</SelectItem>
                {facilities.map((facility) => (
                  <SelectItem key={facility._id} value={facility._id}>
                    {facility.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center lg:col-span-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasActiveFilters}
              onClick={handleResetFilters}
              className="h-9 w-full border-green-200 bg-white hover:bg-green-50 dark:border-green-900 dark:bg-[#0f1c15] dark:hover:bg-green-950/60"
            >
              <RotateCcw className="size-3.5" />
              <span className="lg:sr-only">Đặt lại</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Error State */}
      {bookingsQuery.isError && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Không tải được danh sách đơn đặt</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>
              {getApiErrorMessage(bookingsQuery.error, "Vui lòng kiểm tra quyền quản trị hoặc thử lại")}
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
      )}

      {/* Bookings Table */}
      <Card className="overflow-hidden border border-green-100 bg-white py-0 shadow-none dark:border-green-950 dark:bg-[#0f1c15]">
        <Table>
          <TableHeader className="bg-[#fafdfb] dark:bg-[#08110c]">
            <TableRow className="border-green-100 hover:bg-transparent dark:border-green-950">
              <TableHead className="px-3">Mã đơn</TableHead>
              <TableHead className="px-3">Khách hàng</TableHead>
              <TableHead className="px-3">Sân / Cơ sở</TableHead>
              <TableHead className="px-3">Lịch chơi</TableHead>
              <TableHead className="px-3 text-right">Tổng tiền</TableHead>
              <TableHead className="px-3">Trạng thái</TableHead>
              <TableHead className="px-3 text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bookingsQuery.isLoading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <TableRow key={idx} className="border-green-100/80 dark:border-green-950">
                  <TableCell className="px-3 py-3">
                    <Skeleton className="h-4 w-28" />
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="mt-1 h-3 w-24" />
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="mt-1 h-3 w-28" />
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="mt-1 h-3 w-28" />
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <Skeleton className="ml-auto h-4 w-20" />
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <Skeleton className="h-5 w-24 rounded-full" />
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <Skeleton className="ml-auto h-7 w-28" />
                  </TableCell>
                </TableRow>
              ))
            ) : bookings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                  Không tìm thấy đơn đặt sân nào phù hợp với bộ lọc hiện tại.
                </TableCell>
              </TableRow>
            ) : (
              bookings.map((booking) => {
                const statusMeta = BOOKING_STATUS_META[booking.status];
                const nextStatuses = ADMIN_NEXT_STATUSES[booking.status];
                const isRowMutating =
                  statusMutation.isPending && statusMutation.variables?.bookingId === booking._id;
                const facilityName = getFacilityName(booking);

                return (
                  <TableRow
                    key={booking._id}
                    data-testid="admin-booking-row"
                    className="border-green-100/80 hover:bg-green-50/40 dark:border-green-950 dark:hover:bg-green-950/30"
                  >
                    <TableCell className="px-3 py-3 align-top">
                      <span className="font-mono text-xs font-semibold text-green-700 dark:text-green-400">
                        {booking.bookingCode}
                      </span>
                    </TableCell>

                    <TableCell className="px-3 py-3 align-top">
                      <p className="font-medium text-foreground">{booking.customerName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {booking.customerPhone}
                      </p>
                    </TableCell>

                    <TableCell className="max-w-52 px-3 py-3 align-top whitespace-normal">
                      <p className="font-medium text-foreground">{getCourtName(booking)}</p>
                      {facilityName && (
                        <p className="text-xs text-muted-foreground">{facilityName}</p>
                      )}
                    </TableCell>

                    <TableCell className="px-3 py-3 align-top tabular-nums">
                      <p className="font-medium text-foreground">{formatDateVN(booking.date)}</p>
                      <p className="text-xs text-muted-foreground">
                        {booking.startTime}–{booking.endTime} ({booking.durationHours}h)
                      </p>
                    </TableCell>

                    <TableCell className="px-3 py-3 text-right align-top tabular-nums">
                      <p className="font-semibold text-foreground">
                        {formatVnd(booking.totalPrice)}
                      </p>
                      {booking.extras?.extrasTotal > 0 && (
                        <p className="text-[11px] text-muted-foreground">
                          +{formatVnd(booking.extras.extrasTotal)} PK
                        </p>
                      )}
                    </TableCell>

                    <TableCell className="px-3 py-3 align-top">
                      <Badge
                        variant="outline"
                        className={cn("gap-1.5 font-medium", statusMeta.badgeClassName)}
                      >
                        <span className={cn("size-1.5 rounded-full", statusMeta.dotClassName)} />
                        {statusMeta.label}
                      </Badge>
                      {booking.status === "CANCELLED" && booking.cancelReason?.trim() && (
                        <p
                          title={booking.cancelReason}
                          className="mt-1 max-w-36 truncate text-[11px] text-muted-foreground"
                        >
                          {booking.cancelReason}
                        </p>
                      )}
                    </TableCell>

                    <TableCell className="px-3 py-3 text-right align-top">
                      {nextStatuses.length === 0 ? (
                        <span className="text-xs text-muted-foreground">Đã đóng</span>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          {nextStatuses.includes("CONFIRMED") && (
                            <Button
                              type="button"
                              size="xs"
                              data-testid="admin-approve-btn"
                              disabled={isRowMutating}
                              onClick={() => handleDirectTransition(booking._id, "CONFIRMED")}
                              className="bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
                            >
                              {isRowMutating &&
                              statusMutation.variables?.status === "CONFIRMED" ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Check className="size-3" />
                              )}
                              Duyệt
                            </Button>
                          )}

                          {nextStatuses.includes("COMPLETED") && (
                            <Button
                              type="button"
                              size="xs"
                              data-testid="admin-complete-btn"
                              disabled={isRowMutating}
                              onClick={() => handleDirectTransition(booking._id, "COMPLETED")}
                              className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400"
                            >
                              {isRowMutating &&
                              statusMutation.variables?.status === "COMPLETED" ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <CheckCheck className="size-3" />
                              )}
                              Hoàn thành
                            </Button>
                          )}

                          {nextStatuses.includes("CANCELLED") && (
                            <Button
                              type="button"
                              size="xs"
                              variant="destructive"
                              data-testid="admin-cancel-btn"
                              disabled={isRowMutating}
                              onClick={() => handleOpenCancelDialog(booking)}
                            >
                              <XCircle className="size-3" />
                              Hủy
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Pagination */}
      {pagination && pagination.total > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-green-100 bg-[#fafdfb] px-4 py-3 text-xs text-muted-foreground sm:flex-row dark:border-green-950 dark:bg-[#08110c]">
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
              className="border-green-200 bg-white dark:border-green-900 dark:bg-[#0f1c15]"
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
              className="border-green-200 bg-white dark:border-green-900 dark:bg-[#0f1c15]"
            >
              Trang sau
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Admin Cancel Confirmation AlertDialog */}
      <AlertDialog open={Boolean(cancelTarget)} onOpenChange={handleCloseCancelDialog}>
        <AlertDialogContent className="border border-green-100 bg-white sm:max-w-md dark:border-green-950 dark:bg-[#0f1c15]">
          <AlertDialogHeader>
            <AlertDialogTitle>Hủy đơn đặt sân này?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-1.5 text-sm text-muted-foreground">
                {cancelTarget && (
                  <p>
                    Đơn{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {cancelTarget.bookingCode}
                    </span>{" "}
                    của <strong className="text-foreground">{cancelTarget.customerName}</strong> (
                    {formatDateVN(cancelTarget.date)} · {cancelTarget.startTime}–
                    {cancelTarget.endTime}) sẽ chuyển sang trạng thái{" "}
                    <strong className="text-destructive">Đã hủy</strong> và giải phóng khung giờ.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="admin-cancel-reason" className="text-xs font-medium">
              Lý do hủy (tùy chọn)
            </Label>
            <Textarea
              id="admin-cancel-reason"
              rows={3}
              maxLength={MAX_CANCEL_REASON_LEN}
              value={cancelReasonInput}
              onChange={(e) => setCancelReasonInput(e.target.value)}
              placeholder="VD: Khách báo hủy qua điện thoại, sân bảo trì đột xuất..."
              className="resize-none border-green-200 bg-white dark:border-green-900 dark:bg-[#08110c]"
            />
            <p className="text-right text-[11px] tabular-nums text-muted-foreground">
              {cancelReasonInput.length}/{MAX_CANCEL_REASON_LEN}
            </p>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel>Đóng</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              data-testid="admin-confirm-cancel-btn"
              disabled={statusMutation.isPending}
              onClick={handleConfirmCancel}
            >
              Xác nhận hủy đơn
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
