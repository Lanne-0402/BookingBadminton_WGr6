"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import toast from "react-hot-toast";
import axios from "axios";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Lock,
  LogIn,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import type { Booking, BookingHold, CourtStatus, TimeSlot } from "@/types";
import { useAuthStore } from "@/store/useAuthStore";
import {
  createBooking,
  createSlotHold,
  getApiErrorMessage,
  getBookingQuote,
  getCourtSlots,
  releaseSlotHold,
} from "@/lib/bookingApi";
import {
  MAX_ADVANCE_DAYS,
  MAX_BOOKING_HOURS,
  VN_PHONE_REGEX,
  addDaysVN,
  formatCountdown,
  formatDateVN,
  formatVnd,
  getTodayDateVN,
} from "@/lib/bookingFormat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { BorderBeam } from "@/components/ui/border-beam";
import { AnimatedShinyText } from "@/components/ui/animated-shiny-text";
import { cn } from "@/lib/utils";

export interface BookingWidgetProps {
  courtId: string;
  courtName: string;
  pricePerHour: number;
  peakPricePerHour: number;
  openTime: string;
  closeTime: string;
  status: CourtStatus;
}

const RACKET_UNIT_PRICE = 25000;
const SHUTTLECOCK_UNIT_PRICE = 220000;
const MAX_EXTRAS_QTY = 10;

const bookingFormSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Tên người đặt phải có ít nhất 2 ký tự")
    .max(100, "Tên người đặt tối đa 100 ký tự"),
  customerPhone: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ (VD: 0912345678)"),
  note: z.string().trim().max(300, "Ghi chú tối đa 300 ký tự").optional(),
});

type BookingFormValues = z.infer<typeof bookingFormSchema>;

function parseHour(timeStr: string): number {
  return parseInt(timeStr.split(":")[0] ?? "0", 10);
}

function nextHourLabel(startTime: string): string {
  return `${String(parseHour(startTime) + 1).padStart(2, "0")}:00`;
}

function formatCompactK(price: number): string {
  if (price >= 1000 && price % 1000 === 0) {
    return `${price / 1000}k`;
  }
  return formatVnd(price);
}

export default function BookingWidget({
  courtId,
  courtName,
  pricePerHour,
  peakPricePerHour,
  openTime: propOpenTime,
  closeTime: propCloseTime,
  status,
}: BookingWidgetProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);

  const todayDate = useMemo(() => getTodayDateVN(), []);
  const maxDate = useMemo(() => addDaysVN(todayDate, MAX_ADVANCE_DAYS), [todayDate]);

  const [date, setDate] = useState<string>(todayDate);
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [racketCount, setRacketCount] = useState<number>(0);
  const [shuttlecockTubes, setShuttlecockTubes] = useState<number>(0);
  const [activeHold, setActiveHold] = useState<BookingHold | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);

  const activeHoldIdRef = useRef<string | null>(null);
  const holdConsumedRef = useRef<boolean>(false);

  const slotsQuery = useQuery({
    queryKey: ["court-slots", courtId, date],
    queryFn: () => getCourtSlots(courtId, date),
    enabled: Boolean(courtId && date),
  });

  const slotsData = slotsQuery.data;
  const openTime = slotsData?.openTime || propOpenTime;
  const closeTime = slotsData?.closeTime || propCloseTime;
  const isMaintenance = status === "MAINTENANCE" || slotsData?.courtStatus === "MAINTENANCE";
  const holdEnabled = slotsData?.holdEnabled !== false;

  const startTime = selectedSlots[0] ?? "";
  const endTime = useMemo(() => {
    if (selectedSlots.length === 0) return "";
    const lastStart = selectedSlots[selectedSlots.length - 1];
    const matched = slotsData?.slots.find((slot) => slot.startTime === lastStart);
    return matched?.endTime ?? nextHourLabel(lastStart);
  }, [selectedSlots, slotsData?.slots]);

  const hasSelection = selectedSlots.length > 0 && Boolean(startTime && endTime);

  const quoteQuery = useQuery({
    queryKey: ["booking-quote", courtId, startTime, endTime, racketCount, shuttlecockTubes],
    queryFn: () =>
      getBookingQuote({
        courtId,
        startTime,
        endTime,
        racketCount,
        shuttlecockTubes,
      }),
    enabled: Boolean(courtId && hasSelection && !isMaintenance),
    placeholderData: (prev) => prev,
  });

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    reset,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      customerName: user?.name ?? "",
      customerPhone: user?.phone ?? "",
      note: "",
    },
  });

  // Auto-fill customer fields once auth store hydrates on the client
  useEffect(() => {
    if (!user) return;
    if (user.name && !getValues("customerName")) {
      setValue("customerName", user.name, { shouldValidate: false });
    }
    if (user.phone && !getValues("customerPhone")) {
      setValue("customerPhone", user.phone, { shouldValidate: false });
    }
  }, [user, getValues, setValue]);

  const releaseHoldBestEffort = useCallback(
    (options?: { silent?: boolean; targetDate?: string }) => {
      const holdId = activeHoldIdRef.current;
      if (!holdId || holdConsumedRef.current) return;

      activeHoldIdRef.current = null;
      setActiveHold(null);
      setRemainingMs(0);

      const invalidateDate = options?.targetDate ?? date;
      void releaseSlotHold(holdId)
        .catch(() => {
          // Best-effort cleanup: ignore 404 (expired/consumed) or transient errors
        })
        .finally(() => {
          void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, invalidateDate] });
        });

      if (!options?.silent) {
        toast("Đã hủy phiên giữ chỗ");
      }
    },
    [courtId, date, queryClient]
  );

  // Release unconsumed hold on unmount
  useEffect(() => {
    return () => {
      if (activeHoldIdRef.current && !holdConsumedRef.current) {
        const holdId = activeHoldIdRef.current;
        activeHoldIdRef.current = null;
        void releaseSlotHold(holdId).catch(() => {});
      }
    };
  }, []);

  // Countdown ticker while a hold is active
  useEffect(() => {
    if (!activeHold) return;
    const expiresAtMs = Date.parse(activeHold.expiresAt);
    const holdDate = activeHold.date;

    const timer = setInterval(() => {
      const left = Math.max(0, expiresAtMs - Date.now());
      if (left <= 0) {
        clearInterval(timer);
        activeHoldIdRef.current = null;
        setActiveHold(null);
        setRemainingMs(0);
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, holdDate] });
        toast.error("Phiên giữ chỗ 5 phút đã hết hạn. Vui lòng chọn và giữ chỗ lại.");
        return;
      }
      setRemainingMs(left);
    }, 1000);

    return () => clearInterval(timer);
  }, [activeHold, courtId, queryClient]);

  const holdMutation = useMutation({
    mutationFn: createSlotHold,
    onSuccess: (hold) => {
      holdConsumedRef.current = false;
      activeHoldIdRef.current = hold.holdId;
      setActiveHold(hold);
      setRemainingMs(Math.max(0, Date.parse(hold.expiresAt) - Date.now()));
      void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, date] });
      toast.success("Đã giữ chỗ thành công trong 5 phút!");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể giữ chỗ khung giờ này"));
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, date] });
      }
    },
  });

  const createBookingMutation = useMutation({
    mutationFn: createBooking,
    onSuccess: (booking) => {
      holdConsumedRef.current = true;
      activeHoldIdRef.current = null;
      setActiveHold(null);
      setRemainingMs(0);
      setCreatedBooking(booking);
      void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, date] });
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      toast.success(`Đặt sân thành công! Mã đơn: ${booking.bookingCode}`);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Đặt sân thất bại, vui lòng thử lại"));
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        activeHoldIdRef.current = null;
        setActiveHold(null);
        setRemainingMs(0);
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, date] });
      }
    },
  });

  const handleDateChange = (nextDate: string) => {
    if (!nextDate || nextDate === date) return;
    const prevDate = date;
    releaseHoldBestEffort({ silent: true, targetDate: prevDate });
    setDate(nextDate);
    setSelectedSlots([]);
  };

  const handleSlotClick = (slot: TimeSlot) => {
    if (isMaintenance) return;
    const isBlocked =
      slot.status === "past" ||
      slot.status === "booked" ||
      (slot.status === "held" && !slot.heldByMe);
    if (isBlocked) return;

    const clicked = slot.startTime;
    const clickedHour = parseHour(clicked);

    let nextSelection: string[];

    if (selectedSlots.length === 0) {
      nextSelection = [clicked];
    } else if (selectedSlots.includes(clicked)) {
      if (selectedSlots.length === 1) {
        nextSelection = [];
      } else if (selectedSlots[0] === clicked) {
        nextSelection = selectedSlots.slice(1);
      } else if (selectedSlots[selectedSlots.length - 1] === clicked) {
        nextSelection = selectedSlots.slice(0, -1);
      } else {
        nextSelection = [clicked];
      }
    } else {
      const firstHour = parseHour(selectedSlots[0]);
      const lastHour = parseHour(selectedSlots[selectedSlots.length - 1]);

      if (clickedHour === firstHour - 1 || clickedHour === lastHour + 1) {
        if (selectedSlots.length >= MAX_BOOKING_HOURS) {
          toast.error(`Mỗi đơn chỉ được đặt tối đa ${MAX_BOOKING_HOURS} giờ liên tiếp`);
          return;
        }
        nextSelection =
          clickedHour === firstHour - 1
            ? [clicked, ...selectedSlots]
            : [...selectedSlots, clicked];
      } else {
        nextSelection = [clicked];
      }
    }

    releaseHoldBestEffort({ silent: true });
    setSelectedSlots(nextSelection);
  };

  const handleAcquireHold = () => {
    if (!user || !hasSelection || isMaintenance) return;
    holdMutation.mutate({
      courtId,
      date,
      startTime,
      endTime,
    });
  };

  const onSubmitBooking = (values: BookingFormValues) => {
    if (!user || !hasSelection || isMaintenance) return;
    createBookingMutation.mutate({
      courtId,
      date,
      startTime,
      endTime,
      customerName: values.customerName,
      customerPhone: values.customerPhone,
      racketCount,
      shuttlecockTubes,
      note: values.note,
      ...(holdEnabled && activeHold ? { holdId: activeHold.holdId } : {}),
    });
  };

  const handleResetForNewBooking = () => {
    holdConsumedRef.current = false;
    activeHoldIdRef.current = null;
    setCreatedBooking(null);
    setSelectedSlots([]);
    setRacketCount(0);
    setShuttlecockTubes(0);
    setActiveHold(null);
    setRemainingMs(0);
    reset({
      customerName: user?.name ?? "",
      customerPhone: user?.phone ?? "",
      note: "",
    });
    void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, date] });
  };

  const totalHoldMs = (activeHold?.ttlSeconds ?? 300) * 1000;
  const holdProgress = activeHold
    ? Math.min(100, Math.max(0, (remainingMs / totalHoldMs) * 100))
    : 0;
  const showBookingForm =
    !isMaintenance && Boolean(user) && hasSelection && (holdEnabled ? Boolean(activeHold) : true);

  if (createdBooking) {
    return (
      <Card className="relative overflow-hidden border border-green-200 bg-white shadow-sm dark:border-green-900 dark:bg-[#0f1c15]">
        <BorderBeam size={96} duration={7} colorFrom="#16a34a" colorTo="#34d399" />
        <CardHeader className="pb-2 text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400">
            <CheckCircle2 className="size-6" />
          </div>
          <CardTitle className="text-lg font-semibold text-foreground">
            Đặt sân thành công!
          </CardTitle>
          <CardDescription>
            Đơn đặt của bạn đang chờ xác nhận từ quản trị viên.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-green-200/80 bg-[#fafdfb] p-3.5 text-center dark:border-green-900 dark:bg-[#08110c]">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Mã đơn đặt sân
            </p>
            <p
              data-testid="booking-success-code"
              className="mt-1 font-mono text-xl font-bold tracking-wide text-green-700 dark:text-green-400"
            >
              {createdBooking.bookingCode}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-green-100 bg-[#fafdfb] p-3.5 text-sm dark:border-green-950 dark:bg-[#08110c]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Sân</span>
              <span className="font-medium text-foreground">{courtName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Ngày chơi</span>
              <span className="font-medium tabular-nums text-foreground">
                {formatDateVN(createdBooking.date)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Khung giờ</span>
              <span className="font-medium tabular-nums text-foreground">
                {createdBooking.startTime} – {createdBooking.endTime} ({createdBooking.durationHours}h)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Người đặt</span>
              <span className="font-medium text-foreground">{createdBooking.customerName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Số điện thoại</span>
              <span className="font-mono text-foreground">{createdBooking.customerPhone}</span>
            </div>
            <Separator className="my-2 bg-green-100 dark:bg-green-950" />
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">Tổng thanh toán</span>
              <span className="text-base font-bold tabular-nums text-green-700 dark:text-green-400">
                {formatVnd(createdBooking.totalPrice)}
              </span>
            </div>
          </div>

          <div className="grid gap-2 pt-1">
            <Button asChild className="h-10 w-full bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400">
              <Link href="/my-bookings">Xem lịch đặt của tôi</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleResetForNewBooking}
              className="h-10 w-full border-green-200 hover:bg-green-50 dark:border-green-900 dark:hover:bg-green-950/60"
            >
              Đặt khung giờ khác
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="relative overflow-hidden border border-green-100 bg-white shadow-sm dark:border-green-950 dark:bg-[#0f1c15]">
      <CardHeader className="gap-2 border-b border-green-100 pb-4 dark:border-green-950">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate text-lg font-semibold text-foreground">
              Đặt lịch: {courtName}
            </CardTitle>
            <CardDescription className="mt-0.5 flex items-center gap-1.5 text-xs">
              <Clock className="size-3.5 text-green-600 dark:text-green-400" />
              <span>
                Giờ mở cửa: {openTime} – {closeTime}
              </span>
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={
              isMaintenance
                ? "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300"
                : "border-green-200 bg-green-100 text-green-800 dark:border-green-800/60 dark:bg-green-950/60 dark:text-green-300"
            }
          >
            {isMaintenance ? "Bảo trì" : "Sẵn sàng"}
          </Badge>
        </div>

        {/* Pricing summary strip */}
        <div className="mt-1 grid grid-cols-2 gap-2.5 rounded-xl border border-green-100 bg-[#fafdfb] p-3 text-xs dark:border-green-950 dark:bg-[#08110c]">
          <div>
            <p className="text-muted-foreground">Giờ thường</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {formatVnd(pricePerHour)}
              <span className="text-xs font-normal text-muted-foreground">/giờ</span>
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-muted-foreground">
              <Flame className="size-3 text-amber-500" />
              Cao điểm (17h–21h)
            </p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatVnd(peakPricePerHour)}
              <span className="text-xs font-normal text-muted-foreground">/giờ</span>
            </p>
          </div>
        </div>

        {/* >= 2h discount highlight */}
        <div className="flex items-center justify-center gap-1.5 rounded-lg border border-green-100 bg-green-50/70 px-2.5 py-1.5 text-xs dark:border-green-900/70 dark:bg-green-950/40">
          <Sparkles className="size-3.5 shrink-0 text-green-600 dark:text-green-400" />
          <AnimatedShinyText className="mx-0 font-medium text-green-800/90 dark:text-green-300/90">
            Đặt từ 2 giờ liên tiếp giảm ngay 10% tiền sân
          </AnimatedShinyText>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-1">
        {isMaintenance && (
          <Alert
            variant="destructive"
            className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Wrench className="size-4" />
            <AlertTitle>Sân đang bảo trì</AlertTitle>
            <AlertDescription className="text-amber-800/90 dark:text-amber-300/90">
              Sân hiện tạm ngưng nhận đặt lịch. Vui lòng chọn sân khác hoặc quay lại sau.
            </AlertDescription>
          </Alert>
        )}

        {/* Date picker */}
        <div className="space-y-1.5">
          <Label
            htmlFor="booking-date-input"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            <CalendarDays className="size-3.5 text-green-600 dark:text-green-400" />
            Chọn ngày chơi
          </Label>
          <Input
            id="booking-date-input"
            data-testid="booking-date-input"
            type="date"
            value={date}
            min={todayDate}
            max={maxDate}
            disabled={isMaintenance}
            onChange={(e) => handleDateChange(e.target.value)}
            className="h-9 border-green-200 bg-white tabular-nums dark:border-green-900 dark:bg-[#08110c]"
          />
          <p className="text-[11px] text-muted-foreground">
            Đặt trước tối đa {MAX_ADVANCE_DAYS} ngày · Tối đa {MAX_BOOKING_HOURS} giờ liên tiếp/đơn
          </p>
        </div>

        {/* Slots grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Khung giờ ({formatDateVN(date)})
            </span>
            {hasSelection && (
              <span className="font-mono text-xs font-medium text-green-700 dark:text-green-400">
                {startTime} – {endTime} ({selectedSlots.length}h)
              </span>
            )}
          </div>

          {slotsQuery.isLoading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 12 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 rounded-lg" />
              ))}
            </div>
          ) : slotsQuery.isError ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Không tải được lịch sân</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>{getApiErrorMessage(slotsQuery.error, "Vui lòng thử tải lại")}</span>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => void slotsQuery.refetch()}
                  className="w-fit"
                >
                  <RefreshCw className="size-3" />
                  Thử lại
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {(slotsData?.slots ?? []).map((slot) => {
                  const isSelected = selectedSlots.includes(slot.startTime);
                  const isHeldByOther = slot.status === "held" && !slot.heldByMe;
                  const isHeldByMe = slot.status === "held" && Boolean(slot.heldByMe);
                  const isDisabled =
                    isMaintenance ||
                    slot.status === "past" ||
                    slot.status === "booked" ||
                    isHeldByOther;

                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      data-testid={`slot-btn-${slot.startTime}`}
                      aria-pressed={isSelected}
                      disabled={isDisabled}
                      onClick={() => handleSlotClick(slot)}
                      className={cn(
                        "flex flex-col items-center justify-center rounded-lg border px-1.5 py-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected &&
                          "border-green-600 bg-green-600 text-white shadow-xs dark:border-green-500 dark:bg-green-500 dark:text-green-950",
                        !isSelected &&
                          slot.status === "available" &&
                          slot.isPeak &&
                          "border-amber-200 bg-amber-50/70 text-foreground hover:border-green-500 hover:bg-green-50 dark:border-amber-900/60 dark:bg-amber-950/25 dark:hover:border-green-500",
                        !isSelected &&
                          slot.status === "available" &&
                          !slot.isPeak &&
                          "border-green-100 bg-white text-foreground hover:border-green-500 hover:bg-green-50/70 dark:border-green-950 dark:bg-[#08110c] dark:hover:border-green-500",
                        !isSelected &&
                          isHeldByMe &&
                          "border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200",
                        isHeldByOther &&
                          "cursor-not-allowed border-orange-200 bg-orange-50/70 text-orange-700 opacity-75 dark:border-orange-900/50 dark:bg-orange-950/30 dark:text-orange-300",
                        slot.status === "booked" &&
                          "cursor-not-allowed border-border bg-muted text-muted-foreground line-through opacity-60",
                        slot.status === "past" &&
                          "cursor-not-allowed border-border/60 bg-muted/50 text-muted-foreground/60 opacity-50"
                      )}
                    >
                      <span className="flex items-center gap-0.5 text-xs font-semibold tabular-nums">
                        {slot.startTime}
                        {slot.isPeak && !isDisabled && (
                          <Flame
                            className={cn(
                              "size-2.5",
                              isSelected
                                ? "text-amber-200 dark:text-green-950"
                                : "text-amber-500"
                            )}
                          />
                        )}
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 text-[10px] tabular-nums",
                          isSelected
                            ? "text-green-50 dark:text-green-950/90"
                            : "text-muted-foreground"
                        )}
                      >
                        {slot.status === "booked"
                          ? "Đã đặt"
                          : isHeldByOther
                            ? "Đang giữ"
                            : slot.status === "past"
                              ? "Đã qua"
                              : formatCompactK(slot.price)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-xs border border-green-200 bg-white dark:border-green-900 dark:bg-[#08110c]" />
                  Trống
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-xs bg-green-600 dark:bg-green-500" />
                  Đang chọn
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-xs border border-amber-300 bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60" />
                  Cao điểm 17h–21h
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-xs border border-orange-300 bg-orange-100 dark:border-orange-800 dark:bg-orange-950/50" />
                  Đang giữ chỗ
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-xs bg-muted-foreground/30" />
                  Đã đặt
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-xs bg-muted-foreground/15" />
                  Đã qua
                </span>
              </div>
            </>
          )}
        </div>

        <Separator className="bg-green-100 dark:bg-green-950" />

        {/* Extras steppers */}
        <div className="space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Thuê phụ kiện thêm (tùy chọn)
          </span>
          <div className="space-y-2 rounded-xl border border-green-100 bg-[#fafdfb] p-3 dark:border-green-950 dark:bg-[#08110c]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-foreground">Thuê vợt cầu lông</p>
                <p className="text-xs text-muted-foreground">
                  {formatVnd(RACKET_UNIT_PRICE)}/chiếc
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="Giảm số lượng vợt"
                  disabled={isMaintenance || racketCount <= 0}
                  onClick={() => setRacketCount((c) => Math.max(0, c - 1))}
                >
                  <Minus className="size-3" />
                </Button>
                <span className="w-6 text-center text-sm font-semibold tabular-nums">
                  {racketCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="Tăng số lượng vợt"
                  disabled={isMaintenance || racketCount >= MAX_EXTRAS_QTY}
                  onClick={() => setRacketCount((c) => Math.min(MAX_EXTRAS_QTY, c + 1))}
                >
                  <Plus className="size-3" />
                </Button>
              </div>
            </div>

            <Separator className="bg-green-100/80 dark:bg-green-950" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-foreground">Ống cầu tiêu chuẩn</p>
                <p className="text-xs text-muted-foreground">
                  {formatVnd(SHUTTLECOCK_UNIT_PRICE)}/ống
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="Giảm số ống cầu"
                  disabled={isMaintenance || shuttlecockTubes <= 0}
                  onClick={() => setShuttlecockTubes((c) => Math.max(0, c - 1))}
                >
                  <Minus className="size-3" />
                </Button>
                <span className="w-6 text-center text-sm font-semibold tabular-nums">
                  {shuttlecockTubes}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="Tăng số ống cầu"
                  disabled={isMaintenance || shuttlecockTubes >= MAX_EXTRAS_QTY}
                  onClick={() => setShuttlecockTubes((c) => Math.min(MAX_EXTRAS_QTY, c + 1))}
                >
                  <Plus className="size-3" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Quote Card */}
        {hasSelection && !isMaintenance && (
          <div className="space-y-2 rounded-xl border border-green-200/80 bg-[#fafdfb] p-3.5 text-sm dark:border-green-900 dark:bg-[#08110c]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Báo giá dự kiến
              </span>
              {quoteQuery.isFetching && (
                <Loader2 className="size-3.5 animate-spin text-green-600 dark:text-green-400" />
              )}
            </div>

            {quoteQuery.isLoading && !quoteQuery.data ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-5 w-full" />
              </div>
            ) : quoteQuery.isError ? (
              <p className="text-xs text-destructive">
                {getApiErrorMessage(quoteQuery.error, "Không tính được báo giá")}
              </p>
            ) : quoteQuery.data ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>
                    Tiền sân ({quoteQuery.data.durationHours}h
                    {quoteQuery.data.breakdown.normalHours > 0
                      ? ` · ${quoteQuery.data.breakdown.normalHours}h thường`
                      : ""}
                    {quoteQuery.data.breakdown.peakHours > 0
                      ? ` · ${quoteQuery.data.breakdown.peakHours}h cao điểm`
                      : ""}
                    )
                  </span>
                  <span className="font-medium tabular-nums text-foreground">
                    {formatVnd(quoteQuery.data.courtPrice)}
                  </span>
                </div>

                {quoteQuery.data.discountPercent > 0 && (
                  <div className="flex items-center justify-between text-green-700 dark:text-green-400">
                    <span className="inline-flex items-center gap-1.5">
                      Ưu đãi đặt ≥ 2 giờ
                      <Badge
                        variant="outline"
                        className="h-4 border-green-200 bg-green-100 px-1.5 text-[10px] text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-300"
                      >
                        -{quoteQuery.data.discountPercent}%
                      </Badge>
                    </span>
                    <span className="font-medium tabular-nums">
                      -{formatVnd(quoteQuery.data.discountAmount)}
                    </span>
                  </div>
                )}

                {quoteQuery.data.extrasTotal > 0 && (
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Phụ kiện thuê thêm</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {formatVnd(quoteQuery.data.extrasTotal)}
                    </span>
                  </div>
                )}

                <Separator className="my-2 bg-green-100 dark:bg-green-950" />

                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-foreground">Tổng cộng</span>
                  <span className="text-base font-bold tabular-nums text-green-700 dark:text-green-400">
                    {formatVnd(quoteQuery.data.totalPrice)}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Auth gate / Hold gate / Booking Form */}
        {!isMaintenance && (
          <>
            {!user ? (
              <div className="space-y-3 rounded-xl border border-dashed border-green-200 bg-green-50/50 p-4 text-center dark:border-green-900 dark:bg-green-950/30">
                <p className="text-sm font-medium text-foreground">
                  Đăng nhập để giữ chỗ và đặt sân ngay
                </p>
                <p className="text-xs text-muted-foreground">
                  Hệ thống sẽ giữ khung giờ cho bạn trong 5 phút để điền thông tin đặt sân.
                </p>
                <Button
                  asChild
                  className="h-9 w-full bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
                >
                  <Link href="/login">
                    <LogIn className="size-4" />
                    Đăng nhập ngay
                  </Link>
                </Button>
              </div>
            ) : !hasSelection ? (
              <p className="rounded-xl border border-dashed border-green-200/80 bg-[#fafdfb] px-3 py-3 text-center text-xs text-muted-foreground dark:border-green-950 dark:bg-[#08110c]">
                Chọn ít nhất 1 khung giờ trống ở trên để bắt đầu đặt sân.
              </p>
            ) : (
              <div className="space-y-4">
                {/* 5-minute hold gate (hidden when holdEnabled === false) */}
                {holdEnabled && !activeHold && (
                  <Button
                    type="button"
                    data-testid="hold-slots-btn"
                    disabled={holdMutation.isPending}
                    onClick={handleAcquireHold}
                    className="h-10 w-full bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
                  >
                    {holdMutation.isPending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Đang giữ chỗ...
                      </>
                    ) : (
                      <>
                        <Lock className="size-4" />
                        Giữ chỗ (5 phút)
                      </>
                    )}
                  </Button>
                )}

                {holdEnabled && activeHold && (
                  <div className="relative overflow-hidden rounded-xl border border-green-300 bg-green-50/75 p-3.5 dark:border-green-800 dark:bg-green-950/40">
                    <BorderBeam size={72} duration={6} colorFrom="#16a34a" colorTo="#34d399" />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex size-7 items-center justify-center rounded-full bg-green-600/15 text-green-700 dark:bg-green-500/20 dark:text-green-300">
                          <Clock className="size-3.5" />
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-green-900 dark:text-green-200">
                            Đang giữ chỗ {activeHold.startTime} – {activeHold.endTime}
                          </p>
                          <p className="text-[11px] text-green-700/80 dark:text-green-300/80">
                            Hoàn tất thông tin trước khi hết giờ
                          </p>
                        </div>
                      </div>
                      <span
                        data-testid="hold-countdown"
                        className="rounded-md bg-white/90 px-2 py-1 font-mono text-sm font-bold tabular-nums text-green-700 shadow-2xs dark:bg-[#08110c] dark:text-green-400"
                      >
                        {formatCountdown(remainingMs)}
                      </span>
                    </div>

                    <Progress
                      value={holdProgress}
                      className="mt-2.5 h-1.5 bg-green-200/80 dark:bg-green-900"
                    />

                    <div className="mt-2 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        data-testid="release-hold-btn"
                        onClick={() => releaseHoldBestEffort()}
                        className="h-6 text-xs text-green-800 hover:bg-green-200/60 hover:text-green-950 dark:text-green-300 dark:hover:bg-green-900/60"
                      >
                        <X className="size-3" />
                        Hủy giữ chỗ
                      </Button>
                    </div>
                  </div>
                )}

                {/* Customer Booking Form */}
                {showBookingForm && (
                  <form onSubmit={handleSubmit(onSubmitBooking)} className="space-y-3" noValidate>
                    <div className="space-y-1.5">
                      <Label htmlFor="booking-customer-name" className="text-xs font-medium">
                        Họ và tên người đặt <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="booking-customer-name"
                        data-testid="booking-customer-name"
                        placeholder="Nguyễn Văn An"
                        aria-invalid={Boolean(errors.customerName)}
                        {...register("customerName")}
                        className="h-9 border-green-200 bg-white dark:border-green-900 dark:bg-[#08110c]"
                      />
                      {errors.customerName && (
                        <p className="text-xs text-destructive">{errors.customerName.message}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="booking-customer-phone" className="text-xs font-medium">
                        Số điện thoại liên hệ <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="booking-customer-phone"
                        data-testid="booking-customer-phone"
                        type="tel"
                        placeholder="0912345678"
                        aria-invalid={Boolean(errors.customerPhone)}
                        {...register("customerPhone")}
                        className="h-9 border-green-200 bg-white dark:border-green-900 dark:bg-[#08110c]"
                      />
                      {errors.customerPhone && (
                        <p className="text-xs text-destructive">{errors.customerPhone.message}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="booking-note" className="text-xs font-medium">
                        Ghi chú cho chủ sân (tùy chọn)
                      </Label>
                      <Textarea
                        id="booking-note"
                        data-testid="booking-note"
                        rows={2}
                        placeholder="VD: Chuẩn bị giúp 2 vợt nhẹ..."
                        aria-invalid={Boolean(errors.note)}
                        {...register("note")}
                        className="min-h-16 resize-none border-green-200 bg-white dark:border-green-900 dark:bg-[#08110c]"
                      />
                      {errors.note && (
                        <p className="text-xs text-destructive">{errors.note.message}</p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      data-testid="booking-submit-btn"
                      disabled={createBookingMutation.isPending}
                      className="h-10 w-full bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
                    >
                      {createBookingMutation.isPending ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Đang tạo đơn đặt sân...
                        </>
                      ) : (
                        <>
                          Xác nhận đặt sân
                          {quoteQuery.data ? ` · ${formatVnd(quoteQuery.data.totalPrice)}` : ""}
                        </>
                      )}
                    </Button>
                  </form>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
