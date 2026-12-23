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
import type { Booking, BookingHold, CourtStatus, SlotsResponse, TimeSlot } from "@/types";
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
const HOLD_SYNC_DEBOUNCE_MS = 400;
const SSE_INVALIDATE_COALESCE_MS = 150;
const VN_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

type HoldSyncState = "idle" | "debouncing" | "syncing" | "held" | "released" | "expired" | "error";

interface DesiredHoldTarget {
  courtId: string;
  date: string;
  startTime: string;
  endTime: string;
  slots: string[];
}

function matchesActiveHold(
  hold: BookingHold | null,
  target: DesiredHoldTarget | null
): boolean {
  if (!hold || !target) return false;
  return (
    hold.courtId === target.courtId &&
    hold.date === target.date &&
    hold.startTime === target.startTime &&
    hold.endTime === target.endTime &&
    Date.parse(hold.expiresAt) > Date.now()
  );
}

function buildDesiredTarget(
  courtId: string,
  date: string,
  hours: string[]
): DesiredHoldTarget | null {
  if (hours.length === 0) return null;
  const sorted = [...hours].sort((a, b) => parseHourNumber(a) - parseHourNumber(b));
  const startHour = parseHourNumber(sorted[0]);
  const endHour = parseHourNumber(sorted[sorted.length - 1]) + 1;
  return {
    courtId,
    date,
    startTime: formatHourString(startHour),
    endTime: formatHourString(endHour),
    slots: sorted,
  };
}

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
  const [holdSyncState, setHoldSyncState] = useState<HoldSyncState>("idle");
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [isFlushingSubmit, setIsFlushingSubmit] = useState<boolean>(false);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [vietQrOpen, setVietQrOpen] = useState<boolean>(false);
  const [liveConnected, setLiveConnected] = useState<boolean>(false);

  const activeHoldRef = useRef<BookingHold | null>(null);
  const desiredHoldRef = useRef<DesiredHoldTarget | null>(null);
  const inFlightHoldRef = useRef<Promise<BookingHold | null> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const manualReleaseRef = useRef<boolean>(false);
  const liveConnectedRef = useRef<boolean>(false);
  const unmountedRef = useRef<boolean>(false);
  const userIdRef = useRef<string | null>(user?._id ?? null);
  const createIdempotencyRef = useRef<{ key: string; sig: string } | null>(null);

  useEffect(() => {
    activeHoldRef.current = activeHold;
  }, [activeHold]);

  useEffect(() => {
    liveConnectedRef.current = liveConnected;
  }, [liveConnected]);

  useEffect(() => {
    userIdRef.current = user?._id ?? null;
  }, [user?._id]);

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
    queryKey: ["court-slots", courtId, selectedDate, user?._id ?? "guest"],
    queryFn: () => getCourtSlots(courtId, selectedDate),
    enabled: Boolean(courtId && selectedDate),
    staleTime: 15_000,
    retry: 1,
    refetchInterval: (query) => {
      const hasOtherHold = query.state.data?.slots.some(
        (s) => s.status === "held" && !s.heldByMe
      );
      return hasOtherHold ? 15_000 : false;
    },
  });

  // Realtime SSE subscription for live slot hold / booking updates (coalesced 150ms)
  useEffect(() => {
    if (!courtId || !selectedDate || typeof EventSource === "undefined") return;
    const url = getCourtSlotsStreamUrl(courtId, selectedDate);
    const source = new EventSource(url);
    let invalidateTimer: number | null = null;

    source.addEventListener("connected", () => setLiveConnected(true));
    source.addEventListener("slot-changed", () => {
      if (invalidateTimer !== null) {
        window.clearTimeout(invalidateTimer);
      }
      invalidateTimer = window.setTimeout(() => {
        invalidateTimer = null;
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
      }, SSE_INVALIDATE_COALESCE_MS);
    });
    source.onerror = () => setLiveConnected(false);

    return () => {
      if (invalidateTimer !== null) {
        window.clearTimeout(invalidateTimer);
      }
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

  const clearHoldDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const patchLocalSlotsCache = useCallback(
    (nextHold: BookingHold | null, prevHold: BookingHold | null) => {
      const uid = userIdRef.current ?? "guest";
      if (prevHold && (!nextHold || prevHold.courtId !== nextHold.courtId || prevHold.date !== nextHold.date)) {
        const prevSet = new Set(prevHold.slots);
        queryClient.setQueryData<SlotsResponse>(
          ["court-slots", prevHold.courtId, prevHold.date, uid],
          (old) =>
            old
              ? {
                  ...old,
                  slots: old.slots.map((s) =>
                    prevSet.has(s.startTime) && s.status === "held" && s.heldByMe
                      ? { ...s, status: "available", heldByMe: undefined, holdExpiresAt: undefined }
                      : s
                  ),
                }
              : old
        );
      }

      if (nextHold) {
        const nextSet = new Set(nextHold.slots);
        const samePrevSet =
          prevHold && prevHold.courtId === nextHold.courtId && prevHold.date === nextHold.date
            ? new Set(prevHold.slots)
            : new Set<string>();
        queryClient.setQueryData<SlotsResponse>(
          ["court-slots", nextHold.courtId, nextHold.date, uid],
          (old) =>
            old
              ? {
                  ...old,
                  slots: old.slots.map((s) => {
                    if (nextSet.has(s.startTime)) {
                      return {
                        ...s,
                        status: "held",
                        heldByMe: true,
                        holdExpiresAt: nextHold.expiresAt,
                      };
                    }
                    if (samePrevSet.has(s.startTime) && s.status === "held" && s.heldByMe) {
                      return {
                        ...s,
                        status: "available",
                        heldByMe: undefined,
                        holdExpiresAt: undefined,
                      };
                    }
                    return s;
                  }),
                }
              : old
        );
      }
    },
    [queryClient]
  );

  // Single-flight hold synchronizer: serializes overlapping edits without eager DELETE gaps
  const pumpHoldSync = useCallback((): Promise<BookingHold | null> => {
    if (inFlightHoldRef.current) {
      return inFlightHoldRef.current;
    }

    const run = (async (): Promise<BookingHold | null> => {
      while (!unmountedRef.current) {
        if (debounceTimerRef.current !== null) {
          break;
        }

        const target = desiredHoldRef.current;
        const current = activeHoldRef.current;

        if (!target) {
          if (!current) {
            break;
          }
          setHoldSyncState("syncing");
          try {
            await releaseSlotHold(current.holdId);
          } catch {
            // Ignore already-expired holds
          }
          if (unmountedRef.current) return null;
          if (activeHoldRef.current?.holdId === current.holdId) {
            activeHoldRef.current = null;
            setActiveHold(null);
            setRemainingMs(0);
            patchLocalSlotsCache(null, current);
          }
          if (!liveConnectedRef.current) {
            void queryClient.invalidateQueries({
              queryKey: ["court-slots", current.courtId, current.date],
            });
          }
          if (!desiredHoldRef.current) {
            setHoldSyncState(manualReleaseRef.current ? "released" : "idle");
          }
          continue;
        }

        if (matchesActiveHold(current, target)) {
          setHoldSyncState("held");
          break;
        }

        setHoldSyncState("syncing");
        try {
          const nextHold = await createSlotHold({
            courtId: target.courtId,
            date: target.date,
            startTime: target.startTime,
            endTime: target.endTime,
          });

          if (unmountedRef.current) {
            void releaseSlotHold(nextHold.holdId).catch(() => undefined);
            return null;
          }

          const prevHold = activeHoldRef.current;
          const latestDesired = desiredHoldRef.current;

          if (
            !latestDesired ||
            latestDesired.courtId !== nextHold.courtId ||
            latestDesired.date !== nextHold.date
          ) {
            activeHoldRef.current = nextHold;
            continue;
          }

          activeHoldRef.current = nextHold;
          setActiveHold(nextHold);
          setRemainingMs(
            Math.min(HOLD_TOTAL_MS, Math.max(0, Date.parse(nextHold.expiresAt) - Date.now()))
          );
          patchLocalSlotsCache(nextHold, prevHold);
          if (!liveConnectedRef.current) {
            void queryClient.invalidateQueries({
              queryKey: ["court-slots", nextHold.courtId, nextHold.date],
            });
          }

          if (matchesActiveHold(nextHold, latestDesired)) {
            setHoldSyncState("held");
            break;
          }
        } catch (err) {
          if (unmountedRef.current) return null;

          const httpStatus = axios.isAxiosError(err) ? err.response?.status : undefined;
          toast.error(getApiErrorMessage(err, "Không thể giữ chỗ lúc này"));

          if (httpStatus === 409) {
            const prev = activeHoldRef.current;
            const prevStillValid =
              prev !== null &&
              prev.courtId === target.courtId &&
              prev.date === target.date &&
              Date.parse(prev.expiresAt) > Date.now();

            void queryClient.invalidateQueries({
              queryKey: ["court-slots", target.courtId, target.date],
            });

            const latest = desiredHoldRef.current;
            const stillSameTarget =
              latest !== null &&
              latest.courtId === target.courtId &&
              latest.date === target.date &&
              latest.startTime === target.startTime &&
              latest.endTime === target.endTime;

            if (stillSameTarget) {
              if (prevStillValid && prev) {
                desiredHoldRef.current = {
                  courtId: prev.courtId,
                  date: prev.date,
                  startTime: prev.startTime,
                  endTime: prev.endTime,
                  slots: [...prev.slots],
                };
                setSelectedHours([...prev.slots]);
                setHoldSyncState("held");
              } else {
                desiredHoldRef.current = null;
                setSelectedHours([]);
                setHoldSyncState("idle");
              }
              break;
            }
            continue;
          }

          if (httpStatus === 503) {
            desiredHoldRef.current = null;
            activeHoldRef.current = null;
            setActiveHold(null);
            setRemainingMs(0);
            setHoldSyncState("idle");
            void queryClient.invalidateQueries({
              queryKey: ["court-slots", target.courtId, target.date],
            });
            break;
          }

          setHoldSyncState(activeHoldRef.current ? "held" : "error");
          break;
        }
      }

      return activeHoldRef.current;
    })().finally(() => {
      inFlightHoldRef.current = null;
    });

    inFlightHoldRef.current = run;
    return run;
  }, [patchLocalSlotsCache, queryClient]);

  const scheduleHoldSync = useCallback(
    (target: DesiredHoldTarget | null, delayMs: number) => {
      clearHoldDebounce();
      desiredHoldRef.current = target;
      if (target) {
        manualReleaseRef.current = false;
      }

      if (!target) {
        if (activeHoldRef.current || inFlightHoldRef.current) {
          void pumpHoldSync();
        } else {
          setHoldSyncState(manualReleaseRef.current ? "released" : "idle");
        }
        return;
      }

      if (!user || !holdEnabled || isMaintenance) {
        return;
      }

      if (matchesActiveHold(activeHoldRef.current, target)) {
        setHoldSyncState("held");
        return;
      }

      if (delayMs <= 0) {
        void pumpHoldSync();
        return;
      }

      if (!activeHoldRef.current) {
        setHoldSyncState("debouncing");
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void pumpHoldSync();
      }, delayMs);
    },
    [clearHoldDebounce, holdEnabled, isMaintenance, pumpHoldSync, user]
  );

  const flushHoldSync = useCallback(
    async (target: DesiredHoldTarget): Promise<BookingHold | null> => {
      clearHoldDebounce();
      desiredHoldRef.current = target;

      if (inFlightHoldRef.current) {
        await inFlightHoldRef.current;
      }
      if (matchesActiveHold(activeHoldRef.current, desiredHoldRef.current)) {
        return activeHoldRef.current;
      }
      return pumpHoldSync();
    },
    [clearHoldDebounce, pumpHoldSync]
  );

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      desiredHoldRef.current = null;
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
        clearHoldDebounce();
        desiredHoldRef.current = null;
        activeHoldRef.current = null;
        setRemainingMs(0);
        setActiveHold(null);
        setHoldSyncState("expired");
        toast.error("Phiên giữ chỗ 5 phút đã hết hạn, vui lòng giữ chỗ lại.");
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
        return;
      }
      setRemainingMs(Math.min(HOLD_TOTAL_MS, diff));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeHold, clearHoldDebounce, courtId, queryClient, selectedDate]);

  const bookingMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createBooking>[0]) => {
      const sig = JSON.stringify(payload);
      if (!createIdempotencyRef.current || createIdempotencyRef.current.sig !== sig) {
        const key =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        createIdempotencyRef.current = { key, sig };
      }
      return createBooking(payload, createIdempotencyRef.current.key);
    },
    onSuccess: (booking) => {
      createIdempotencyRef.current = null;
      clearHoldDebounce();
      desiredHoldRef.current = null;
      activeHoldRef.current = null;
      setActiveHold(null);
      setHoldSyncState("idle");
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
      if (axios.isAxiosError(err) && err.response) {
        createIdempotencyRef.current = null;
      }
      toast.error(getApiErrorMessage(err, "Đặt sân thất bại, vui lòng thử lại"));
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        clearHoldDebounce();
        desiredHoldRef.current = null;
        activeHoldRef.current = null;
        setActiveHold(null);
        setHoldSyncState("expired");
        setRemainingMs(0);
        void queryClient.invalidateQueries({ queryKey: ["court-slots", courtId, selectedDate] });
      }
    },
  });

  const handleDateChange = (nextDate: string) => {
    if (!nextDate || nextDate === selectedDate) return;
    manualReleaseRef.current = false;
    setSelectedDate(nextDate);
    setSelectedHours([]);
    setHoldSyncState("idle");
    scheduleHoldSync(null, 0);
  };

  const handleSlotClick = (slot: TimeSlot) => {
    if (isMaintenance || !isSlotSelectable(slot)) return;

    const clickedHour = parseHourNumber(slot.startTime);
    const slotMap = new Map((slotsData?.slots ?? []).map((s) => [parseHourNumber(s.startTime), s]));

    let nextHours: string[];
    if (selectedHours.length === 0) {
      nextHours = [slot.startTime];
    } else {
      const sortedNums = selectedHours.map(parseHourNumber).sort((a, b) => a - b);
      const minH = sortedNums[0];
      const maxH = sortedNums[sortedNums.length - 1];

      if (selectedHours.includes(slot.startTime)) {
        if (sortedNums.length === 1) nextHours = [];
        else if (clickedHour === minH) nextHours = sortedNums.slice(1).map(formatHourString);
        else if (clickedHour === maxH) nextHours = sortedNums.slice(0, -1).map(formatHourString);
        else nextHours = [slot.startTime];
      } else {
        const rangeStart = Math.min(minH, clickedHour);
        const rangeEnd = Math.max(maxH, clickedHour);
        const span = rangeEnd - rangeStart + 1;

        if (span > MAX_BOOKING_HOURS) {
          toast.error(`Tối đa ${MAX_BOOKING_HOURS} giờ liên tiếp cho mỗi đơn`);
          nextHours = [slot.startTime];
        } else {
          const candidate: string[] = [];
          let blocked = false;
          for (let h = rangeStart; h <= rangeEnd; h++) {
            const target = slotMap.get(h);
            if (!target || !isSlotSelectable(target)) {
              blocked = true;
              break;
            }
            candidate.push(formatHourString(h));
          }
          nextHours = blocked ? [slot.startTime] : candidate;
        }
      }
    }

    setSelectedHours(nextHours);
    const nextTarget = buildDesiredTarget(courtId, selectedDate, nextHours);
    if (!nextTarget) {
      manualReleaseRef.current = false;
      setHoldSyncState("idle");
      scheduleHoldSync(null, 0);
    } else {
      scheduleHoldSync(nextTarget, HOLD_SYNC_DEBOUNCE_MS);
    }
  };

  const handleManualReleaseHold = () => {
    manualReleaseRef.current = true;
    setHoldSyncState("released");
    scheduleHoldSync(null, 0);
    toast.success("Đã hủy giữ chỗ");
  };

  const handleRequestHold = () => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để giữ chỗ");
      return;
    }
    const target = buildDesiredTarget(courtId, selectedDate, selectedHours);
    if (!target || isMaintenance) return;
    scheduleHoldSync(target, 0);
  };

  const onSubmitBooking = async (values: BookingFormValues) => {
    if (isFlushingSubmit || bookingMutation.isPending) return;
    if (!user) {
      toast.error("Vui lòng đăng nhập để đặt sân");
      return;
    }
    const target = buildDesiredTarget(courtId, selectedDate, selectedHours);
    if (!target) {
      toast.error("Vui lòng chọn khung giờ muốn đặt");
      return;
    }

    let syncedHold: BookingHold | null = activeHold;
    if (holdEnabled) {
      setIsFlushingSubmit(true);
      try {
        syncedHold = await flushHoldSync(target);
      } finally {
        setIsFlushingSubmit(false);
      }
      if (!matchesActiveHold(syncedHold, target)) {
        return;
      }
    }

    clearHoldDebounce();
    bookingMutation.mutate({
      courtId: target.courtId,
      date: target.date,
      startTime: target.startTime,
      endTime: target.endTime,
      customerName: values.customerName,
      customerPhone: values.customerPhone,
      racketCount,
      shuttlecockTubes,
      note: values.note?.trim() || undefined,
      holdId: holdEnabled ? syncedHold?.holdId : undefined,
    });
  };

  const holdProgress = Math.min(100, Math.max(0, Math.round((remainingMs / HOLD_TOTAL_MS) * 100)));
  const isHoldSyncing = holdSyncState === "syncing";
  const isResizingHold = Boolean(
    activeHold &&
      selectionRange &&
      (activeHold.startTime !== selectionRange.startTime ||
        activeHold.endTime !== selectionRange.endTime)
  );
  const canFillForm = Boolean(user && selectionRange);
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
              <span className="font-mono text-lg font-medium tabular-nums text-foreground">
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
      {/* Header: Quiet chrome + clear court pricing */}
      <div className="border-b border-border px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground">{courtName}</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums text-foreground">
                {formatVnd(pricePerHour)}
              </span>
              <span className="text-xs text-muted-foreground">/ giờ</span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                Cao điểm {formatVnd(peakPricePerHour)}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            {isMaintenance ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                <Wrench className="size-3.5" strokeWidth={1.5} />
                Bảo trì
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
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
            <span className="text-xs text-emerald-700 dark:text-emerald-400">
              Giảm 10% từ 2 giờ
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
            <Label htmlFor="booking-date" className="text-sm font-medium text-foreground">
              Chọn ngày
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
              className="h-8 w-auto border-border px-2 font-mono text-xs tabular-nums"
            />
          </div>

          <div className="grid grid-cols-7 gap-1.5">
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
                    "flex flex-col items-center rounded-lg border py-2 text-center transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]",
                    active
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-transparent bg-muted/50 text-foreground hover:border-border hover:bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "text-xs",
                      active ? "text-emerald-100" : "text-muted-foreground"
                    )}
                  >
                    {idx === 0 ? "Nay" : chip.weekday}
                  </span>
                  <span className="mt-0.5 font-mono text-xs font-medium tabular-nums">
                    {chip.dayMonth.split("/")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Grouped Time Slots */}
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">
              Chọn khung giờ (1–{MAX_BOOKING_HOURS}h)
            </span>
            {selectionRange && (
              <span className="font-mono text-xs font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                {selectionRange.startTime}–{selectionRange.endTime} ({selectionRange.durationHours}h)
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
            <div className="space-y-4">
              {slotGroups.map((group) => (
                <div key={group.key} className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-medium text-foreground/80">{group.label}</span>
                    <span className="font-mono tabular-nums">{group.sub}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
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
                            "flex flex-col items-center justify-center rounded-lg border py-2 text-center transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]",
                            isSelected &&
                              "border-emerald-700 bg-emerald-700 text-white",
                            !isSelected &&
                              isHeldByMe &&
                              "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200",
                            !isSelected &&
                              slot.status === "available" &&
                              "border-border bg-background text-foreground hover:border-emerald-600/60 hover:bg-muted/40",
                            isHeldByOther &&
                              "cursor-not-allowed border-amber-200/70 bg-amber-50/40 text-amber-700/70 dark:border-amber-900/50 dark:bg-amber-950/20",
                            isBooked &&
                              "cursor-not-allowed border-transparent bg-muted/70 text-muted-foreground/60 line-through",
                            isPast &&
                              "cursor-not-allowed border-transparent bg-muted/30 text-muted-foreground/40"
                          )}
                        >
                          <span className="font-mono text-xs font-medium tabular-nums leading-tight">
                            {slot.startTime}
                          </span>
                          <span
                            className={cn(
                              "mt-0.5 font-mono text-xs tabular-nums leading-tight",
                              isSelected ? "text-emerald-100" : "text-muted-foreground"
                            )}
                          >
                            {isBooked
                              ? "Kín"
                              : isHeldByOther
                                ? "Giữ"
                                : isHeldByMe
                                  ? "Giữ"
                                  : `${Math.round(slot.price / 1000)}k`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Simplified legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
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
          <div className="px-5 py-4">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between text-left text-sm font-medium text-foreground hover:text-emerald-700"
              >
                <span>
                  Thuê thêm vợt hoặc ống cầu
                  {extrasCount > 0 && (
                    <span className="ml-2 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                      ({extrasCount})
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 text-muted-foreground transition-transform duration-150",
                    (extrasOpen || extrasCount > 0) && "rotate-180"
                  )}
                  strokeWidth={1.5}
                />
              </button>
            </CollapsibleTrigger>

            <CollapsibleContent className="space-y-3 pt-3">
              <div className="flex items-center justify-between text-sm">
                <div>
                  <p className="text-xs font-medium text-foreground">Thuê vợt cầu lông</p>
                  <p className="font-mono text-xs text-muted-foreground">25.000đ / cây</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-8"
                    disabled={racketCount <= 0 || isMaintenance}
                    onClick={() => setRacketCount((v) => Math.max(0, v - 1))}
                    data-testid="racket-dec"
                    aria-label="Giảm số lượng vợt"
                  >
                    <Minus className="size-3.5" strokeWidth={1.5} />
                  </Button>
                  <span className="w-6 text-center font-mono text-xs font-medium tabular-nums">
                    {racketCount}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-8"
                    disabled={racketCount >= 10 || isMaintenance}
                    onClick={() => setRacketCount((v) => Math.min(10, v + 1))}
                    data-testid="racket-inc"
                    aria-label="Tăng số lượng vợt"
                  >
                    <Plus className="size-3.5" strokeWidth={1.5} />
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between text-sm">
                <div>
                  <p className="text-xs font-medium text-foreground">Ống cầu lông</p>
                  <p className="font-mono text-xs text-muted-foreground">220.000đ / ống</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-8"
                    disabled={shuttlecockTubes <= 0 || isMaintenance}
                    onClick={() => setShuttlecockTubes((v) => Math.max(0, v - 1))}
                    data-testid="tube-dec"
                    aria-label="Giảm số lượng ống cầu"
                  >
                    <Minus className="size-3.5" strokeWidth={1.5} />
                  </Button>
                  <span className="w-6 text-center font-mono text-xs font-medium tabular-nums">
                    {shuttlecockTubes}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-8"
                    disabled={shuttlecockTubes >= 10 || isMaintenance}
                    onClick={() => setShuttlecockTubes((v) => Math.min(10, v + 1))}
                    data-testid="tube-inc"
                    aria-label="Tăng số lượng ống cầu"
                  >
                    <Plus className="size-3.5" strokeWidth={1.5} />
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
              <div className="flex items-baseline justify-between border-t border-border/70 pt-3">
                <span className="text-sm font-medium text-foreground">Tổng cộng</span>
                <span
                  className={cn(
                    "font-mono text-xl font-medium tabular-nums text-foreground",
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
                <Button asChild variant="outline" className="w-full gap-2">
                  <Link href="/login">
                    <LogIn className="size-4 text-muted-foreground" strokeWidth={1.5} />
                    Đăng nhập để giữ chỗ và đặt sân
                  </Link>
                </Button>
              ) : !selectionRange ? (
                <p className="text-center text-xs text-muted-foreground">
                  Chạm khung giờ trống ở trên để bắt đầu đặt sân
                </p>
              ) : (
                <>
                  {/* Active 5-minute Hold Strip — seamless zero-gap auto-hold */}
                  {holdEnabled && activeHold && (
                    <div className="rounded-lg border border-emerald-600/30 bg-emerald-50/50 p-3 dark:bg-emerald-950/20">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {isResizingHold || isHoldSyncing ? (
                            <Loader2 className="size-4 shrink-0 animate-spin text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Clock
                              className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                              strokeWidth={1.5}
                            />
                          )}
                          <span className="truncate text-xs font-medium text-foreground">
                            {isResizingHold && selectionRange
                              ? `Đang cập nhật giữ chỗ ${selectionRange.startTime}–${selectionRange.endTime}`
                              : `Đang giữ chỗ ${activeHold.startTime}–${activeHold.endTime}`}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className="font-mono text-sm font-medium tabular-nums text-emerald-700 dark:text-emerald-400"
                            data-testid="hold-countdown"
                          >
                            {formatCountdown(remainingMs)}
                          </span>
                          <button
                            type="button"
                            onClick={handleManualReleaseHold}
                            aria-label="Hủy giữ chỗ"
                            className="rounded p-1 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                          >
                            <X className="size-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                      <Progress value={holdProgress} className="mt-2 h-1" />
                    </div>
                  )}

                  {holdEnabled &&
                    !activeHold &&
                    (holdSyncState === "debouncing" || holdSyncState === "syncing") && (
                      <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" />
                        <span>
                          {isHoldSyncing
                            ? "Đang giữ chỗ tự động trong 5 phút..."
                            : "Đang khóa khung giờ..."}
                        </span>
                      </div>
                    )}

                  {holdEnabled &&
                    !activeHold &&
                    (holdSyncState === "released" ||
                      holdSyncState === "expired" ||
                      holdSyncState === "error") && (
                      <div className="space-y-2">
                        {holdSyncState === "expired" && (
                          <p className="text-center text-xs text-amber-700 dark:text-amber-400">
                            Phiên giữ chỗ đã kết thúc. Bấm bên dưới hoặc xác nhận đặt sân để giữ chỗ lại.
                          </p>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full gap-1.5 active:scale-[0.99]"
                          disabled={isHoldSyncing}
                          onClick={handleRequestHold}
                          data-testid="hold-slot-btn"
                        >
                          {isHoldSyncing ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Lock className="size-4" />
                          )}
                          Giữ chỗ lại (5 phút) · {selectionRange.startTime}–{selectionRange.endTime}
                        </Button>
                      </div>
                    )}

                  {canFillForm && (
                    <form
                      onSubmit={(e) => {
                        void handleSubmit(onSubmitBooking)(e);
                      }}
                      className="space-y-3 pt-1"
                    >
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
                            <p className="text-xs text-destructive">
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
                            className="h-9 font-mono text-sm tabular-nums"
                          />
                          {errors.customerPhone && (
                            <p className="text-xs text-destructive">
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
                          placeholder="Ghi chú cho chủ sân"
                          {...register("note")}
                          className="text-sm"
                        />
                        {errors.note && (
                          <p className="text-xs text-destructive">{errors.note.message}</p>
                        )}
                      </div>

                      <Button
                        type="submit"
                        disabled={isFlushingSubmit || bookingMutation.isPending}
                        data-testid="booking-submit-btn"
                        className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]"
                      >
                        {(isFlushingSubmit || bookingMutation.isPending) && (
                          <Loader2 className="size-4 animate-spin" />
                        )}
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
