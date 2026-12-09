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
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Flame,
  Loader2,
  Lock,
  LogIn,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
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
  getCourtSlotsStreamUrl,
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
import { getPaymentMeta, printBookingReceiptPdf } from "@/lib/bookingExport";
import { VietQrPayDialog } from "@/components/booking/VietQrPayDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { BorderBeam } from "@/components/ui/border-beam";
import { cn } from "@/lib/utils";

export interface BookingWidgetProps {
  courtId: string;
  courtName: string;
  pricePerHour: number;
  peakPricePerHour: number;
  openTime?: string;
  closeTime?: string;
  status?: CourtStatus;
}

const bookingFormSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Họ tên tối thiểu 2 ký tự")
    .max(80, "Họ tên tối đa 80 ký tự"),
  customerPhone: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ (VD: 0912345678)"),
  note: z.string().trim().max(300, "Ghi chú tối đa 300 ký tự").optional().default(""),
});

type BookingFormValues = z.input<typeof bookingFormSchema>;

const HOLD_TOTAL_MS = 5 * 60 * 1000;
const VN_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function parseHourNumber(hhmm: string): number {
  const [h] = hhmm.split(":");
  return Number.parseInt(h, 10);
}

function formatHourString(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatShortDayChip(dateStr: string, index: number): { weekday: string; dayMonth: string } {
  const [, m, d] = dateStr.split("-");
  if (index === 0) return { weekday: "Hôm nay", dayMonth: `${d}/${m}` };
  const dt = new Date(`${dateStr}T00:00:00Z`);
  return {
    weekday: VN_WEEKDAYS[dt.getUTCDay()] ?? "",
    dayMonth: `${d}/${m}`,
  };
}

function isSlotSelectable(slot: TimeSlot): boolean {
  return slot.status === "available" || (slot.status === "held" && Boolean(slot.heldByMe));
}

function groupSlotsByPeriod(slots: TimeSlot[]) {
  const morning: TimeSlot[] = [];
  const afternoon: TimeSlot[] = [];
  const evening: TimeSlot[] = [];
  for (const s of slots) {
    const h = parseHourNumber(s.startTime);
    if (h < 12) morning.push(s);
    else if (h < 17) afternoon.push(s);
    else evening.push(s);
  }
  return [
    { key: "morning", label: "Sáng", sub: "05:00 – 12:00", items: morning },
    { key: "afternoon", label: "Chiều", sub: "12:00 – 17:00", items: afternoon },
    { key: "evening", label: "Tối · Cao điểm", sub: "17:00 – 23:00", items: evening },
  ].filter((g) => g.items.length > 0);
}

export default function BookingWidget({
  courtId,
  courtName,
  pricePerHour,
  peakPricePerHour,
  openTime = "05:00",
  closeTime = "23:00",
  status = "ACTIVE",
}: BookingWidgetProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const todayVn = useMemo(() => getTodayDateVN(), []);
  const maxDateVn = useMemo(() => addDaysVN(todayVn, MAX_ADVANCE_DAYS), [todayVn]);
  const quickDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysVN(todayVn, i)),
    [todayVn]
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayVn);
  const [selectedHours, setSelectedHours] = useState<string[]>([]);
  const [racketCount, setRacketCount] = useState<number>(0);
  const [shuttlecockTubes, setShuttlecockTubes] = useState<number>(0);
  const [extrasOpen, setExtrasOpen] = useState<boolean>(false);
  const [activeHold, setActiveHold] = useState<BookingHold | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [vietQrOpen, setVietQrOpen] = useState<boolean>(false);
  const [liveConnected, setLiveConnected] = useState<boolean>(false);

  const activeHoldRef = useRef<BookingHold | null>(null);
  useEffect(() => {
    activeHoldRef.current = activeHold;
  }, [activeHold]);

  const {
    register,
    handleSubmit,
    reset: resetForm,
    setValue,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      customerName: user?.name ?? "",
      customerPhone: user?.phone ?? "",
      note: "",
    },
  });

  useEffect(() => {
    if (user?.name) setValue("customerName", user.name);
    if (user?.phone) setValue("customerPhone", user.phone);
  }, [user?.name, user?.phone, setValue]);

  const {
    data: slotsData,
    isLoading: slotsLoading,
    isError: slotsError,
    error: slotsQueryError,
    refetch: refetchSlots,
  } = useQuery({
    queryKey: ["court-slots", courtId, selectedDate],
    queryFn: () => getCourtSlots(courtId, selectedDate),
    enabled: Boolean(courtId && selectedDate),
    staleTime: 15_000,
    retry: 1,
  });

  // Realtime SSE subscription for live slot hold / booking updates
  useEffect(() => {
    if (!courtId || !selectedDate || typeof EventSource === "undefined") return;
    const url = getCourtSlotsStreamUrl(courtId, selectedDate);
    const source = new EventSource(url);

    source.addEventListener("connected", () => setLiveConnected(true));
    source.addEventListener("slot-changed", () => {
      void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
    });
    source.onerror = () => setLiveConnected(false);

    return () => {
      setLiveConnected(false);
      source.close();
    };
  }, [courtId, selectedDate, queryClient]);

  const effectiveStatus: CourtStatus = slotsData?.courtStatus ?? status;
  const effectiveOpenTime = slotsData?.openTime ?? openTime;
  const effectiveCloseTime = slotsData?.closeTime ?? closeTime;
  const holdEnabled = slotsData?.holdEnabled ?? true;
  const isMaintenance = effectiveStatus === "MAINTENANCE";

  const selectionRange = useMemo(() => {
    if (selectedHours.length === 0) return null;
    const sorted = [...selectedHours].sort((a, b) => parseHourNumber(a) - parseHourNumber(b));
    const startHour = parseHourNumber(sorted[0]);
    const endHour = parseHourNumber(sorted[sorted.length - 1]) + 1;
    return {
      startTime: formatHourString(startHour),
      endTime: formatHourString(endHour),
      durationHours: sorted.length,
    };
  }, [selectedHours]);

  const { data: quoteData, isFetching: quoteFetching } = useQuery({
    queryKey: [
      "booking-quote",
      courtId,
      selectionRange?.startTime ?? "",
      selectionRange?.endTime ?? "",
      racketCount,
      shuttlecockTubes,
    ],
    queryFn: () =>
      getBookingQuote({
        courtId,
        startTime: selectionRange!.startTime,
        endTime: selectionRange!.endTime,
        racketCount,
        shuttlecockTubes,
      }),
    enabled: Boolean(courtId && selectionRange),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });

  const releaseHoldBestEffort = useCallback(
    async (hold: BookingHold | null, showToast = false) => {
      if (!hold) return;
      activeHoldRef.current = null;
      setActiveHold(null);
      setRemainingMs(0);
      try {
        await releaseSlotHold(hold.holdId);
        if (showToast) toast.success("Đã hủy giữ chỗ");
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
      } catch {
        // Ignore already-expired holds
      }
    },
    [courtId, queryClient, selectedDate]
  );

  useEffect(() => {
    return () => {
      const pendingHold = activeHoldRef.current;
      if (pendingHold) {
        activeHoldRef.current = null;
        void releaseSlotHold(pendingHold.holdId).catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeHold) return;
    const expiresAtMs = Date.parse(activeHold.expiresAt);
    const timer = window.setInterval(() => {
      const diff = expiresAtMs - Date.now();
      if (diff <= 0) {
        window.clearInterval(timer);
        setRemainingMs(0);
        activeHoldRef.current = null;
        setActiveHold(null);
        toast.error("Phiên giữ chỗ 5 phút đã hết hạn, vui lòng chọn lại.");
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
        return;
      }
      setRemainingMs(diff);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeHold, courtId, queryClient, selectedDate]);

  const holdMutation = useMutation({
    mutationFn: createSlotHold,
    onSuccess: (hold) => {
      setActiveHold(hold);
      setRemainingMs(Math.max(0, Date.parse(hold.expiresAt) - Date.now()));
      toast.success("Đã khóa sân trong 5 phút");
      void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể giữ chỗ lúc này"));
      if (axios.isAxiosError(err) && (err.response?.status === 409 || err.response?.status === 503)) {
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
      }
    },
  });

  const bookingMutation = useMutation({
    mutationFn: createBooking,
    onSuccess: (booking) => {
      activeHoldRef.current = null;
      setActiveHold(null);
      setRemainingMs(0);
      setCreatedBooking(booking);
      setSelectedHours([]);
      setRacketCount(0);
      setShuttlecockTubes(0);
      setExtrasOpen(false);
      toast.success(`Đặt sân thành công (${booking.bookingCode})`);
      void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Đặt sân thất bại, vui lòng thử lại"));
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        activeHoldRef.current = null;
        setActiveHold(null);
        setRemainingMs(0);
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
      }
    },
  });

  const handleDateChange = (nextDate: string) => {
    if (!nextDate || nextDate === selectedDate) return;
    if (activeHold) void releaseHoldBestEffort(activeHold, false);
    setSelectedDate(nextDate);
    setSelectedHours([]);
  };

  const handleSlotClick = (slot: TimeSlot) => {
    if (isMaintenance || !isSlotSelectable(slot)) return;
    if (activeHold) void releaseHoldBestEffort(activeHold, false);

    const clickedHour = parseHourNumber(slot.startTime);
    const slotMap = new Map((slotsData?.slots ?? []).map((s) => [parseHourNumber(s.startTime), s]));

    if (selectedHours.length === 0) {
      setSelectedHours([slot.startTime]);
      return;
    }

    const sortedNums = selectedHours.map(parseHourNumber).sort((a, b) => a - b);
    const minH = sortedNums[0];
    const maxH = sortedNums[sortedNums.length - 1];

    if (selectedHours.includes(slot.startTime)) {
      if (sortedNums.length === 1) setSelectedHours([]);
      else if (clickedHour === minH) setSelectedHours(sortedNums.slice(1).map(formatHourString));
      else if (clickedHour === maxH) setSelectedHours(sortedNums.slice(0, -1).map(formatHourString));
      else setSelectedHours([slot.startTime]);
      return;
    }

    const rangeStart = Math.min(minH, clickedHour);
    const rangeEnd = Math.max(maxH, clickedHour);
    const span = rangeEnd - rangeStart + 1;

    if (span > MAX_BOOKING_HOURS) {
      toast.error(`Tối đa ${MAX_BOOKING_HOURS} giờ liên tiếp cho mỗi đơn`);
      setSelectedHours([slot.startTime]);
      return;
    }

    const candidate: string[] = [];
    for (let h = rangeStart; h <= rangeEnd; h++) {
      const target = slotMap.get(h);
      if (!target || !isSlotSelectable(target)) {
        setSelectedHours([slot.startTime]);
        return;
      }
      candidate.push(formatHourString(h));
    }
    setSelectedHours(candidate);
  };

  const handleRequestHold = () => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để giữ chỗ");
      return;
    }
    if (!selectionRange || isMaintenance) return;
    holdMutation.mutate({
      courtId,
      date: selectedDate,
      startTime: selectionRange.startTime,
      endTime: selectionRange.endTime,
    });
  };

  const onSubmitBooking = (values: BookingFormValues) => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để đặt sân");
      return;
    }
    if (!selectionRange) {
      toast.error("Vui lòng chọn khung giờ muốn đặt");
      return;
    }
    if (holdEnabled && !activeHold) {
      toast.error("Vui lòng nhấn Giữ chỗ 5 phút trước khi xác nhận đặt sân");
      return;
    }
    bookingMutation.mutate({
      courtId,
      date: selectedDate,
      startTime: selectionRange.startTime,
      endTime: selectionRange.endTime,
      customerName: values.customerName,
      customerPhone: values.customerPhone,
      racketCount,
      shuttlecockTubes,
      note: values.note?.trim() || undefined,
      holdId: activeHold?.holdId,
    });
  };

  const holdProgress = Math.min(100, Math.max(0, Math.round((remainingMs / HOLD_TOTAL_MS) * 100)));
  const canFillForm = Boolean(user && selectionRange && (!holdEnabled || activeHold));
  const slotGroups = useMemo(() => groupSlotsByPeriod(slotsData?.slots ?? []), [slotsData?.slots]);
  const extrasCount = racketCount + shuttlecockTubes;

  // Success Receipt State
  if (createdBooking) {
    const payMeta = getPaymentMeta(createdBooking.paymentStatus);
    const isPaid = createdBooking.paymentStatus === "PAID";

    return (
      <>
        <div
          className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
          data-testid="booking-success-card"
        >
          <div className="border-b border-border/80 bg-emerald-50/50 px-5 py-4 dark:bg-emerald-950/20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-5 shrink-0" />
                <span className="text-sm font-semibold">Đặt sân thành công</span>
              </div>
              <span className="font-mono text-xs font-semibold text-foreground">
                {createdBooking.bookingCode}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {courtName} · {formatDateVN(createdBooking.date)} ({createdBooking.startTime}–
              {createdBooking.endTime})
            </p>
          </div>

          <div className="divide-y divide-border/70 px-5 text-sm">
            <div className="flex items-center justify-between py-3">
              <span className="text-muted-foreground">Tổng thanh toán</span>
              <span className="text-lg font-bold tabular-nums text-foreground">
                {formatVnd(createdBooking.totalPrice)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5 text-xs">
              <span className="text-muted-foreground">Thanh toán</span>
              <span className={cn("inline-flex items-center gap-1.5 font-medium", payMeta.textClass)}>
                <span className={cn("size-1.5 rounded-full", payMeta.dotClass)} />
                {payMeta.label}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5 text-xs">
              <span className="text-muted-foreground">Người đặt</span>
              <span className="font-medium text-foreground">
                {createdBooking.customerName} · {createdBooking.customerPhone}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-border/80 p-5">
            {!isPaid && (
              <Button
                type="button"
                className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={() => setVietQrOpen(true)}
                data-testid="open-vietqr-btn"
              >
                <QrCode className="size-4" />
                Thanh toán ngay bằng VietQR
              </Button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => printBookingReceiptPdf(createdBooking)}
              >
                <FileText className="size-3.5" />
                In phiếu PDF
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/my-bookings">Đơn của tôi</Link>
              </Button>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full text-xs text-muted-foreground"
              onClick={() => {
                setCreatedBooking(null);
                resetForm({
                  customerName: user?.name ?? "",
                  customerPhone: user?.phone ?? "",
                  note: "",
                });
              }}
            >
              Đặt thêm khung giờ khác
            </Button>
          </div>
        </div>

        <VietQrPayDialog
          booking={createdBooking}
          open={vietQrOpen}
          onOpenChange={setVietQrOpen}
          onPaid={(updated) => setCreatedBooking(updated)}
        />
      </>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {/* Header: Pricing Focal Point + Live SSE dot */}
      <div className="border-b border-border/80 px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{courtName}</p>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {formatVnd(pricePerHour)}
              </span>
              <span className="text-xs text-muted-foreground">/ giờ</span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="inline-flex items-center gap-0.5 text-xs font-medium tabular-nums text-amber-600 dark:text-amber-400">
                <Flame className="size-3" />
                {formatVnd(peakPricePerHour)} cao điểm
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            {isMaintenance ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                <Wrench className="size-3" />
                Bảo trì
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"
                title={liveConnected ? "Đang đồng bộ trực tiếp qua SSE" : "Cập nhật tự động"}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    liveConnected ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/40"
                  )}
                />
                {liveConnected ? "Trực tiếp" : `${effectiveOpenTime}–${effectiveCloseTime}`}
              </span>
            )}
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Giảm 10% khi đặt ≥ 2h
            </span>
          </div>
        </div>
      </div>

      <div className="divide-y divide-border/70">
        {isMaintenance && (
          <div className="p-5">
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Sân đang bảo trì</AlertTitle>
              <AlertDescription>
                Sân hiện tạm ngưng nhận đặt lịch. Vui lòng chọn sân khác.
              </AlertDescription>
            </Alert>
          </div>
        )}

        {/* Section 1: Quick 7-day strip + native date picker */}
        <div className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="booking-date" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Chọn ngày
            </Label>
            <Input
              id="booking-date"
              type="date"
              value={selectedDate}
              min={todayVn}
              max={maxDateVn}
              disabled={isMaintenance}
              onChange={(e) => handleDateChange(e.target.value)}
              data-testid="booking-date-input"
              className="h-7 w-auto border-border/80 px-2 text-xs tabular-nums"
            />
          </div>

          <div className="grid grid-cols-7 gap-1">
            {quickDates.map((d, idx) => {
              const chip = formatShortDayChip(d, idx);
              const active = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={isMaintenance}
                  onClick={() => handleDateChange(d)}
                  className={cn(
                    "flex flex-col items-center rounded-lg border py-1.5 text-center transition active:scale-[0.97]",
                    active
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-transparent bg-muted/50 text-foreground hover:border-border hover:bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "text-[10px] font-medium",
                      active ? "text-emerald-50" : "text-muted-foreground"
                    )}
                  >
                    {idx === 0 ? "Nay" : chip.weekday}
                  </span>
                  <span className="mt-0.5 text-xs font-semibold tabular-nums">
                    {chip.dayMonth.split("/")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Grouped Time Slots */}
        <div className="space-y-3.5 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              2. Chọn khung giờ (1–{MAX_BOOKING_HOURS}h)
            </span>
            {selectionRange && (
              <span className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {selectionRange.startTime} – {selectionRange.endTime} ({selectionRange.durationHours}h)
              </span>
            )}
          </div>

          {slotsLoading ? (
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: 12 }).map((_, idx) => (
                <Skeleton key={idx} className="h-10 rounded-md" />
              ))}
            </div>
          ) : slotsError ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Không tải được khung giờ</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-2">
                <span>{getApiErrorMessage(slotsQueryError)}</span>
                <Button size="sm" variant="outline" onClick={() => refetchSlots()}>
                  <RefreshCw className="size-3.5" />
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-3">
              {slotGroups.map((group) => (
                <div key={group.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground/80">{group.label}</span>
                    <span className="tabular-nums">{group.sub}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {group.items.map((slot) => {
                      const isSelected = selectedHours.includes(slot.startTime);
                      const selectable = !isMaintenance && isSlotSelectable(slot);
                      const isHeldByMe = slot.status === "held" && Boolean(slot.heldByMe);
                      const isHeldByOther = slot.status === "held" && !slot.heldByMe;
                      const isBooked = slot.status === "booked";
                      const isPast = slot.status === "past";

                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!selectable}
                          onClick={() => handleSlotClick(slot)}
                          data-testid={`slot-btn-${slot.startTime}`}
                          title={`${slot.startTime} — ${formatVnd(slot.price)}${slot.isPeak ? " (Cao điểm)" : ""}`}
                          className={cn(
                            "relative flex flex-col items-center justify-center rounded-md border py-1.5 text-center transition active:scale-[0.97]",
                            isSelected &&
                              "border-emerald-600 bg-emerald-600 text-white shadow-2xs",
                            !isSelected &&
                              isHeldByMe &&
                              "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200",
                            !isSelected &&
                              slot.status === "available" &&
                              "border-border bg-background text-foreground hover:border-emerald-500/70 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20",
                            isHeldByOther &&
                              "cursor-not-allowed border-amber-200/70 bg-amber-50/40 text-amber-700/70 dark:border-amber-900/50 dark:bg-amber-950/20",
                            isBooked &&
                              "cursor-not-allowed border-transparent bg-muted/70 text-muted-foreground/60 line-through",
                            isPast &&
                              "cursor-not-allowed border-transparent bg-muted/30 text-muted-foreground/40"
                          )}
                        >
                          <span className="text-xs font-semibold tabular-nums leading-tight">
                            {slot.startTime}
                          </span>
                          <span
                            className={cn(
                              "text-[10px] tabular-nums leading-tight",
                              isSelected ? "text-emerald-100" : "text-muted-foreground"
                            )}
                          >
                            {isBooked
                              ? "Đã đặt"
                              : isHeldByOther
                                ? "Đang giữ"
                                : isHeldByMe
                                  ? "Đang giữ"
                                  : `${Math.round(slot.price / 1000)}k`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Simplified 3-state legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full border border-border bg-background" />
                  Trống
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-600" />
                  Đang chọn
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-amber-400" />
                  Đang giữ chỗ
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-muted-foreground/30" />
                  Đã kín
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Collapsible Extras (keeps widget compact by default) */}
        <Collapsible open={extrasOpen || extrasCount > 0} onOpenChange={setExtrasOpen}>
          <div className="px-5 py-3">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground hover:text-emerald-700"
              >
                <span>
                  Thuê thêm vợt / ống cầu
                  {extrasCount > 0 && (
                    <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {extrasCount} món
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 text-muted-foreground transition-transform",
                    (extrasOpen || extrasCount > 0) && "rotate-180"
                  )}
                />
              </button>
            </CollapsibleTrigger>

            <CollapsibleContent className="space-y-2.5 pt-3">
              <div className="flex items-center justify-between text-sm">
                <div>
                  <p className="text-xs font-medium text-foreground">Thuê vợt cầu lông</p>
                  <p className="text-[11px] text-muted-foreground">25.000đ / cây</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-7"
                    disabled={racketCount <= 0 || isMaintenance}
                    onClick={() => setRacketCount((v) => Math.max(0, v - 1))}
                    data-testid="racket-dec"
                    aria-label="Giảm số lượng vợt"
                  >
                    <Minus className="size-3" />
                  </Button>
                  <span className="w-5 text-center text-xs font-semibold tabular-nums">
                    {racketCount}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-7"
                    disabled={racketCount >= 10 || isMaintenance}
                    onClick={() => setRacketCount((v) => Math.min(10, v + 1))}
                    data-testid="racket-inc"
                    aria-label="Tăng số lượng vợt"
                  >
                    <Plus className="size-3" />
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between text-sm">
                <div>
                  <p className="text-xs font-medium text-foreground">Ống cầu lông</p>
                  <p className="text-[11px] text-muted-foreground">220.000đ / ống</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-7"
                    disabled={shuttlecockTubes <= 0 || isMaintenance}
                    onClick={() => setShuttlecockTubes((v) => Math.max(0, v - 1))}
                    data-testid="tube-dec"
                    aria-label="Giảm số lượng ống cầu"
                  >
                    <Minus className="size-3" />
                  </Button>
                  <span className="w-5 text-center text-xs font-semibold tabular-nums">
                    {shuttlecockTubes}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-7"
                    disabled={shuttlecockTubes >= 10 || isMaintenance}
                    onClick={() => setShuttlecockTubes((v) => Math.min(10, v + 1))}
                    data-testid="tube-inc"
                    aria-label="Tăng số lượng ống cầu"
                  >
                    <Plus className="size-3" />
                  </Button>
                </div>
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>

        {/* Section 4: Live Price Breakdown + Hold Focal Point + Form */}
        <div className="space-y-4 p-5">
          {selectionRange && quoteData && (
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>
                  Tiền sân ({quoteData.durationHours}h
                  {quoteData.breakdown.peakHours > 0
                    ? ` · ${quoteData.breakdown.peakHours}h cao điểm`
                    : ""}
                  )
                </span>
                <span className="tabular-nums text-foreground">
                  {formatVnd(quoteData.courtPrice)}
                </span>
              </div>
              {quoteData.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Giảm giá {quoteData.discountPercent}% (≥ 2h)</span>
                  <span className="tabular-nums">-{formatVnd(quoteData.discountAmount)}</span>
                </div>
              )}
              {quoteData.extrasTotal > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Phụ kiện</span>
                  <span className="tabular-nums text-foreground">
                    {formatVnd(quoteData.extrasTotal)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-border/70 pt-2">
                <span className="text-sm font-semibold text-foreground">Tổng cộng</span>
                <span
                  className={cn(
                    "text-xl font-bold tabular-nums text-foreground",
                    quoteFetching && "opacity-60"
                  )}
                  data-testid="booking-total-price"
                >
                  {formatVnd(quoteData.totalPrice)}
                </span>
              </div>
            </div>
          )}

          {!isMaintenance && (
            <>
              {!user ? (
                <Button asChild variant="outline" className="w-full gap-1.5">
                  <Link href="/login">
                    <LogIn className="size-4" />
                    Đăng nhập để giữ chỗ &amp; đặt sân
                  </Link>
                </Button>
              ) : !selectionRange ? (
                <p className="text-center text-xs text-muted-foreground">
                  Chạm vào khung giờ trống ở trên để bắt đầu đặt sân.
                </p>
              ) : (
                <>
                  {/* Active 5-minute Hold Strip — THE ONLY BorderBeam on this widget */}
                  {holdEnabled && activeHold && (
                    <div className="relative overflow-hidden rounded-lg border border-emerald-500/40 bg-emerald-50/60 p-3 dark:bg-emerald-950/30">
                      <BorderBeam
                        size={72}
                        duration={6}
                        colorFrom="#16a34a"
                        colorTo="#10b981"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="size-4 text-emerald-700 dark:text-emerald-400" />
                          <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                            Đang khóa sân {activeHold.startTime}–{activeHold.endTime}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
                            data-testid="hold-countdown"
                          >
                            {formatCountdown(remainingMs)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void releaseHoldBestEffort(activeHold, true)}
                            aria-label="Hủy giữ chỗ"
                            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <Progress value={holdProgress} className="mt-2 h-1" />
                    </div>
                  )}

                  {holdEnabled && !activeHold && (
                    <Button
                      type="button"
                      className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]"
                      disabled={holdMutation.isPending}
                      onClick={handleRequestHold}
                      data-testid="hold-slot-btn"
                    >
                      {holdMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Lock className="size-4" />
                      )}
                      Giữ chỗ 5 phút · {selectionRange.startTime}–{selectionRange.endTime}
                    </Button>
                  )}

                  {canFillForm && (
                    <form onSubmit={handleSubmit(onSubmitBooking)} className="space-y-3 pt-1">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="customerName" className="text-xs">
                            Họ tên *
                          </Label>
                          <Input
                            id="customerName"
                            placeholder="Nguyễn Văn A"
                            {...register("customerName")}
                            data-testid="customer-name-input"
                            className="h-9 text-sm"
                          />
                          {errors.customerName && (
                            <p className="text-[11px] text-destructive">
                              {errors.customerName.message}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="customerPhone" className="text-xs">
                            Số điện thoại *
                          </Label>
                          <Input
                            id="customerPhone"
                            placeholder="0912345678"
                            {...register("customerPhone")}
                            data-testid="customer-phone-input"
                            className="h-9 text-sm tabular-nums"
                          />
                          {errors.customerPhone && (
                            <p className="text-[11px] text-destructive">
                              {errors.customerPhone.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="bookingNote" className="text-xs">
                          Ghi chú (tuỳ chọn)
                        </Label>
                        <Textarea
                          id="bookingNote"
                          rows={2}
                          maxLength={300}
                          placeholder="VD: Cho mượn 2 vợt nhẹ..."
                          {...register("note")}
                          className="text-sm"
                        />
                        {errors.note && (
                          <p className="text-[11px] text-destructive">{errors.note.message}</p>
                        )}
                      </div>

                      <Button
                        type="submit"
                        disabled={bookingMutation.isPending}
                        data-testid="booking-submit-btn"
                        className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]"
                      >
                        {bookingMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                        Xác nhận đặt sân
                        {quoteData ? ` · ${formatVnd(quoteData.totalPrice)}` : ""}
                      </Button>
                    </form>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
