"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type { Booking, BookingStatus } from "@/types";
import { useAuthStore } from "@/store/useAuthStore";
import {
  getAdminBookings,
  getApiErrorMessage,
  getFacilitiesSafe,
} from "@/lib/bookingApi";
import {
  ADMIN_NEXT_STATUSES,
  BOOKING_STATUS_META,
  formatDateVN,
  formatVnd,
} from "@/lib/bookingFormat";
import {
  exportBookingsToExcelCsv,
  getPaymentMeta,
  printBookingReceiptPdf,
} from "@/lib/bookingExport";
import { updateAdminBookingStatusServerAction } from "@/app/actions/bookingActions";
import { VietQrPayDialog } from "@/components/booking/VietQrPayDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | BookingStatus;
const PAGE_LIMIT = 10;

function getCourtName(booking: Booking): string {
  return typeof booking.courtId === "object" && booking.courtId ? booking.courtId.name : "—";
}

function getFacilityName(booking: Booking): string {
  return typeof booking.facilityId === "object" && booking.facilityId
    ? booking.facilityId.name
    : "";
}

export default function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedQ, setDebouncedQ] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [facilityFilter, setFacilityFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);

  const [detailBooking, setDetailBooking] = useState<Booking | null>(null);
  const [payTarget, setPayTarget] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextQ = searchInput.trim();
      setDebouncedQ((prev) => {
        if (prev !== nextQ) setPage(1);
        return nextQ;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data: facilities = [] } = useQuery({
    queryKey: ["facilities-safe"],
    queryFn: getFacilitiesSafe,
    staleTime: 5 * 60_000,
  });

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: [
      "admin-bookings",
      user?._id ?? "guest",
      debouncedQ,
      statusFilter,
      dateFilter,
      facilityFilter,
      page,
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
    enabled: Boolean(user?._id),
    staleTime: 10_000,
  });

  // Lightweight pending counter for top focal action chip
  const { data: pendingMeta } = useQuery({
    queryKey: ["admin-bookings-pending-count", user?._id ?? "guest"],
    queryFn: () => getAdminBookings({ status: "PENDING", page: 1, limit: 1 }),
    enabled: Boolean(user?._id),
    staleTime: 15_000,
  });

  // State machine mutation backed by Next.js Server Action
  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      reason,
    }: {
      id: string;
      status: BookingStatus;
      reason?: string;
    }) => {
      const hasAuthCookie =
        typeof document !== "undefined" && document.cookie.includes("sb_access_token=");
      const token =
        !hasAuthCookie && typeof window !== "undefined"
          ? localStorage.getItem("accessToken") || undefined
          : undefined;
      const result = await updateAdminBookingStatusServerAction({
        bookingId: id,
        status,
        cancelReason: reason,
        accessToken: token,
      });
      if (!result.success || !result.data) {
        throw new Error(result.message || "Không thể cập nhật trạng thái đơn");
      }
      return result.data;
    },
    onMutate: ({ id, status }) => {
      setPendingActionKey(`${id}:${status}`);
    },
    onSuccess: (updated, { status }) => {
      toast.success(`Đã chuyển đơn sang ${BOOKING_STATUS_META[status].label}`);
      setCancelTarget(null);
      setCancelReason("");
      if (detailBooking && detailBooking._id === updated._id) {
        setDetailBooking(updated);
      }
      void queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-bookings-pending-count"] });
      void queryClient.invalidateQueries({ queryKey: ["stats-overview"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Cập nhật trạng thái thất bại"));
    },
    onSettled: () => {
      setPendingActionKey(null);
    },
  });

  const bookings = useMemo(() => data?.data ?? [], [data?.data]);
  const pagination = data?.pagination;
  const pendingCount = pendingMeta?.pagination?.total ?? 0;

  const hasActiveFilters = Boolean(
    searchInput.trim() || statusFilter !== "ALL" || dateFilter || facilityFilter !== "ALL"
  );

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedQ("");
    setStatusFilter("ALL");
    setDateFilter("");
    setFacilityFilter("ALL");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header + Export + Pending Focal Chip */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-foreground">
            Quản lý đơn đặt sân
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Duyệt lịch, đối soát thanh toán và cập nhật trạng thái đơn
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter(statusFilter === "PENDING" ? "ALL" : "PENDING");
                setPage(1);
              }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition",
                statusFilter === "PENDING"
                  ? "border-amber-500 bg-amber-500 text-white"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
              )}
            >
              <AlertCircle className="size-3.5" />
              {pendingCount} đơn chờ duyệt
            </button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={bookings.length === 0}
            onClick={() => {
              exportBookingsToExcelCsv(bookings);
              toast.success("Đã xuất danh sách ra file CSV/Excel");
            }}
          >
            <Download className="size-3.5" />
            Xuất Excel/CSV
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-xs text-muted-foreground"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} />
            Làm mới
          </Button>
        </div>
      </div>

      {/* Single-row Flat Inline Toolbar (no heavy wrapper card) */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm mã đơn, khách, SĐT"
            data-testid="admin-search-input"
            className="h-9 border-transparent bg-muted/50 pl-8 text-xs focus-visible:border-border focus-visible:bg-background"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as StatusFilter);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-8 w-[148px] text-xs">
            <SelectValue placeholder="Trạng thái" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Mọi trạng thái</SelectItem>
            <SelectItem value="PENDING">Chờ xác nhận</SelectItem>
            <SelectItem value="CONFIRMED">Đã xác nhận</SelectItem>
            <SelectItem value="COMPLETED">Hoàn thành</SelectItem>
            <SelectItem value="CANCELLED">Đã hủy</SelectItem>
          </SelectContent>
        </Select>

        <Input
          type="date"
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc theo ngày chơi"
          className="h-8 w-[145px] text-xs tabular-nums"
        />

        {facilities.length > 0 && (
          <Select
            value={facilityFilter}
            onValueChange={(v) => {
              setFacilityFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[170px] text-xs">
              <SelectValue placeholder="Tất cả cơ sở" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả cơ sở</SelectItem>
              {facilities.map((f) => (
                <SelectItem key={f._id} value={f._id}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="h-8 gap-1 px-2 text-xs text-muted-foreground"
          >
            <RotateCcw className="size-3" />
            Đặt lại
          </Button>
        )}
      </div>

      {/* Table */}
      {isError ? (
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
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="text-xs">Đơn &amp; Khách hàng</TableHead>
                <TableHead className="text-xs">Sân &amp; Thời gian</TableHead>
                <TableHead className="text-xs">Thanh toán</TableHead>
                <TableHead className="text-right text-xs">Tổng tiền</TableHead>
                <TableHead className="text-xs">Trạng thái</TableHead>
                <TableHead className="text-right text-xs">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell colSpan={6}>
                      <Skeleton className="h-9 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : bookings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                    Không có đơn đặt sân nào khớp bộ lọc hiện tại.
                  </TableCell>
                </TableRow>
              ) : (
                bookings.map((booking) => {
                  const meta = BOOKING_STATUS_META[booking.status];
                  const payMeta = getPaymentMeta(booking.paymentStatus);
                  const nextStatuses = ADMIN_NEXT_STATUSES[booking.status];

                  return (
                    <TableRow
                      key={booking._id}
                      data-testid="admin-booking-row"
                      onClick={() => setDetailBooking(booking)}
                      className="cursor-pointer transition hover:bg-muted/30"
                    >
                      <TableCell>
                        <div className="font-mono text-xs font-semibold text-foreground">
                          {booking.bookingCode}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {booking.customerName} · {booking.customerPhone}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="text-xs font-medium text-foreground">
                          {getCourtName(booking)}
                        </div>
                        <div className="text-xs tabular-nums text-muted-foreground">
                          {formatDateVN(booking.date)} · {booking.startTime}–{booking.endTime} (
                          {booking.durationHours}h)
                        </div>
                      </TableCell>

                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 text-xs font-medium",
                            payMeta.textClass
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full", payMeta.dotClass)} />
                          {payMeta.label}
                        </span>
                      </TableCell>

                      <TableCell className="text-right text-xs font-semibold tabular-nums text-foreground">
                        {formatVnd(booking.totalPrice)}
                      </TableCell>

                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                          <span className={cn("size-1.5 rounded-full", meta.dotClassName)} />
                          {meta.label}
                        </span>
                      </TableCell>

                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {nextStatuses.length === 0 ? (
                          <span className="text-xs text-muted-foreground">Đã đóng</span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1">
                            {nextStatuses.includes("CONFIRMED") && (
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                                disabled={Boolean(pendingActionKey)}
                                data-testid="admin-confirm-btn"
                                onClick={() =>
                                  statusMutation.mutate({ id: booking._id, status: "CONFIRMED" })
                                }
                              >
                                {pendingActionKey === `${booking._id}:CONFIRMED` ? (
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
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1 px-2.5 text-xs text-emerald-700 dark:text-emerald-400"
                                disabled={Boolean(pendingActionKey)}
                                data-testid="admin-complete-btn"
                                onClick={() =>
                                  statusMutation.mutate({ id: booking._id, status: "COMPLETED" })
                                }
                              >
                                {pendingActionKey === `${booking._id}:COMPLETED` ? (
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
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                                disabled={Boolean(pendingActionKey)}
                                data-testid="admin-cancel-btn"
                                onClick={() => {
                                  setCancelTarget(booking);
                                  setCancelReason("");
                                }}
                              >
                                <X className="size-3.5" />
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
        </div>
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

      {/* Slide-over Sheet for Full Booking Detail */}
      <Sheet
        open={Boolean(detailBooking)}
        onOpenChange={(open) => {
          if (!open) setDetailBooking(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {detailBooking && (() => {
            const meta = BOOKING_STATUS_META[detailBooking.status];
            const payMeta = getPaymentMeta(detailBooking.paymentStatus);
            const nextStatuses = ADMIN_NEXT_STATUSES[detailBooking.status];

            return (
              <>
                <SheetHeader>
                  <SheetTitle className="font-mono text-base">
                    {detailBooking.bookingCode}
                  </SheetTitle>
                  <SheetDescription>
                    {getCourtName(detailBooking)}
                    {getFacilityName(detailBooking) ? ` · ${getFacilityName(detailBooking)}` : ""}
                  </SheetDescription>
                </SheetHeader>

                <div className="mt-6 space-y-5 px-4 pb-6 text-sm">
                  <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <span className={cn("size-2 rounded-full", meta.dotClassName)} />
                      {meta.label}
                    </span>
                    <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", payMeta.textClass)}>
                      <span className={cn("size-2 rounded-full", payMeta.dotClass)} />
                      {payMeta.label}
                    </span>
                  </div>

                  <div className="divide-y divide-border/70 text-xs">
                    <div className="flex justify-between py-2.5">
                      <span className="text-muted-foreground">Khách hàng</span>
                      <span className="font-medium text-foreground">{detailBooking.customerName}</span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-muted-foreground">Số điện thoại</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {detailBooking.customerPhone}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-muted-foreground">Ngày &amp; giờ chơi</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatDateVN(detailBooking.date)} · {detailBooking.startTime}–
                        {detailBooking.endTime} ({detailBooking.durationHours}h)
                      </span>
                    </div>
                    {detailBooking.paymentRef && (
                      <div className="flex justify-between py-2.5">
                        <span className="text-muted-foreground">Mã giao dịch</span>
                        <span className="font-mono font-medium text-foreground">
                          {detailBooking.paymentRef}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between py-2.5">
                      <span className="text-muted-foreground">Tiền sân</span>
                      <span className="tabular-nums">{formatVnd(detailBooking.courtPrice)}</span>
                    </div>
                    {detailBooking.discountAmount > 0 && (
                      <div className="flex justify-between py-2.5 text-emerald-700 dark:text-emerald-400">
                        <span>Giảm giá ≥ 2h</span>
                        <span className="tabular-nums">-{formatVnd(detailBooking.discountAmount)}</span>
                      </div>
                    )}
                    {(detailBooking.extras?.extrasTotal ?? 0) > 0 && (
                      <div className="flex justify-between py-2.5">
                        <span className="text-muted-foreground">
                          Phụ kiện ({detailBooking.extras.racketCount} vợt,{" "}
                          {detailBooking.extras.shuttlecockTubes} cầu)
                        </span>
                        <span className="tabular-nums">
                          {formatVnd(detailBooking.extras.extrasTotal)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between py-3 text-sm font-medium">
                      <span>Tổng cộng</span>
                      <span className="font-mono text-lg font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatVnd(detailBooking.totalPrice)}
                      </span>
                    </div>
                  </div>

                  {detailBooking.note && (
                    <div className="rounded-lg bg-muted/40 p-3 text-xs">
                      <p className="font-semibold text-muted-foreground">Ghi chú khách</p>
                      <p className="mt-1 text-foreground">{detailBooking.note}</p>
                    </div>
                  )}

                  {detailBooking.cancelReason && (
                    <div className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
                      <p className="font-semibold">Lý do hủy</p>
                      <p className="mt-1">{detailBooking.cancelReason}</p>
                    </div>
                  )}

                  <div className="space-y-2 pt-2">
                    {detailBooking.status !== "CANCELLED" &&
                      detailBooking.paymentStatus !== "PAID" && (
                        <Button
                          type="button"
                          size="sm"
                          className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                          onClick={() => setPayTarget(detailBooking)}
                        >
                          <QrCode className="size-3.5" />
                          {detailBooking.status === "CONFIRMED"
                            ? "Quét VietQR thanh toán & Hoàn thành"
                            : "Quét VietQR thanh toán & Xác nhận"}
                        </Button>
                      )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full gap-1.5"
                      onClick={() => printBookingReceiptPdf(detailBooking)}
                    >
                      <FileText className="size-3.5" />
                      In phiếu đặt sân (PDF)
                    </Button>
                    {nextStatuses.includes("CONFIRMED") && (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                        disabled={Boolean(pendingActionKey)}
                        onClick={() =>
                          statusMutation.mutate({ id: detailBooking._id, status: "CONFIRMED" })
                        }
                      >
                        <Check className="size-3.5" />
                        Duyệt đơn
                      </Button>
                    )}
                    {nextStatuses.includes("COMPLETED") && (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                        disabled={Boolean(pendingActionKey)}
                        onClick={() =>
                          statusMutation.mutate({ id: detailBooking._id, status: "COMPLETED" })
                        }
                      >
                        <CheckCheck className="size-3.5" />
                        Đánh dấu hoàn thành
                      </Button>
                    )}
                    {nextStatuses.includes("CANCELLED") && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="w-full"
                        disabled={Boolean(pendingActionKey)}
                        onClick={() => {
                          setCancelTarget(detailBooking);
                          setCancelReason("");
                        }}
                      >
                        Hủy đơn đặt sân
                      </Button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>

      {/* Admin Cancel Confirmation Dialog */}
      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open && !statusMutation.isPending) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hủy đơn đặt sân?</AlertDialogTitle>
            <AlertDialogDescription>
              Đơn{" "}
              <span className="font-mono font-semibold text-foreground">
                {cancelTarget?.bookingCode}
              </span>{" "}
              sẽ chuyển sang trạng thái Đã hủy và mở lại khung giờ cho khách khác.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-1">
            <Label htmlFor="admin-cancel-reason" className="text-xs">
              Lý do hủy (tuỳ chọn)
            </Label>
            <Textarea
              id="admin-cancel-reason"
              rows={2}
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="VD: Sân bảo trì khẩn cấp..."
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={statusMutation.isPending}>Đóng</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={statusMutation.isPending}
              data-testid="admin-confirm-cancel-btn"
              onClick={() => {
                if (!cancelTarget) return;
                statusMutation.mutate({
                  id: cancelTarget._id,
                  status: "CANCELLED",
                  reason: cancelReason.trim() || undefined,
                });
              }}
            >
              {statusMutation.isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Xác nhận hủy
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Admin VietQR Counter Payment Dialog */}
      <VietQrPayDialog
        booking={payTarget}
        open={Boolean(payTarget)}
        onOpenChange={(open) => {
          if (!open) setPayTarget(null);
        }}
        onPaid={(updated) => {
          if (detailBooking && detailBooking._id === updated._id) {
            setDetailBooking(updated);
          }
          void queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
          void queryClient.invalidateQueries({ queryKey: ["admin-bookings-pending-count"] });
          void queryClient.invalidateQueries({ queryKey: ["stats-overview"] });
        }}
      />
    </div>
  );
}
