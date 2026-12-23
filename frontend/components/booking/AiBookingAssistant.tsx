"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import {
  ArrowUpRight,
  Bot,
  CalendarDays,
  Clock,
  Loader2,
  MapPin,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import type {
  AiBookingSummary,
  AiIntentContext,
  AiRecommendation,
  AiRecommendationRef,
  Booking,
  BookingHold,
  SurfaceType,
} from "@/types";
import { useAuthStore } from "@/store/useAuthStore";
import {
  askAiBookingAssistant,
  createBooking,
  createSlotHold,
  getApiErrorMessage,
  releaseSlotHold,
} from "@/lib/bookingApi";
import {
  BOOKING_STATUS_META,
  VN_PHONE_REGEX,
  formatCountdown,
  formatDateVN,
  formatVnd,
} from "@/lib/bookingFormat";
import { getPaymentMeta } from "@/lib/bookingExport";
import { VietQrPayDialog } from "@/components/booking/VietQrPayDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "llm" | "smart-local" | "guard-blocked";
  recommendations?: AiRecommendation[];
  myBookings?: AiBookingSummary[];
  quickReplies?: string[];
}

const SURFACE_LABELS: Readonly<Record<SurfaceType, string>> = {
  THAM_PVC: "Thảm PVC",
  SAN_GO: "Sân gỗ",
  TIEU_CHUAN: "Tiêu chuẩn",
};

const AMENITY_SHORT_LABELS: Readonly<Record<string, string>> = {
  PARKING: "Giữ xe",
  CAR_PARKING: "Bãi ô tô",
  CANTEEN: "Căn tin",
  RACKET_RENTAL: "Thuê vợt",
  SHOWER: "Phòng tắm",
  WIFI: "Wifi",
  FREE_WATER: "Nước miễn phí",
  AC_LOUNGE: "Khu chờ máy lạnh",
  INDOOR: "Trong nhà",
};

const HOLD_TOTAL_MS = 5 * 60 * 1000;
let aiMsgSeq = 0;
function nextChatMessageId(prefix: string): string {
  aiMsgSeq += 1;
  return `${prefix}-${aiMsgSeq}`;
}

const STARTER_PROMPTS = [
  "Tìm sân tối mai 18h-20h",
  "Sân nào có bãi ô tô ngày mai?",
  "Chính sách hủy sân & giảm giá",
  "Xem lịch đặt sân của tôi",
] as const;

const toIntentContext = (intent: {
  date: string;
  startTime: string;
  durationHours: number;
  keyword: string;
  surfaceType: SurfaceType | null;
  amenities?: string[];
  maxPrice: number | null;
  racketCount: number;
  shuttlecockTubes: number;
}): AiIntentContext => ({
  date: intent.date,
  startTime: intent.startTime,
  durationHours: intent.durationHours,
  keyword: intent.keyword || undefined,
  surfaceType: intent.surfaceType ?? undefined,
  amenities: intent.amenities && intent.amenities.length > 0 ? intent.amenities : undefined,
  maxPrice: intent.maxPrice ?? undefined,
  racketCount: intent.racketCount,
  shuttlecockTubes: intent.shuttlecockTubes,
});

const toRecommendationRefs = (recs: AiRecommendation[]): AiRecommendationRef[] =>
  recs.slice(0, 3).map((r) => ({
    courtId: r.courtId,
    date: r.date,
    startTime: r.startTime,
    endTime: r.endTime,
  }));

export default function AiBookingAssistant() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return <AiBookingAssistantInner key={user?._id ?? "guest"} />;
}

function AiBookingAssistantInner() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [lastIntent, setLastIntent] = useState<AiIntentContext | null>(null);
  const [lastRecommendations, setLastRecommendations] = useState<AiRecommendationRef[]>([]);

  const [activeHold, setActiveHold] = useState<BookingHold | null>(null);
  const [holdRemainingMs, setHoldRemainingMs] = useState(0);
  const [holdingKey, setHoldingKey] = useState<string | null>(null);

  const [draftKey, setDraftKey] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [vietQrOpen, setVietQrOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const bookingIdemRef = useRef<{ key: string; sig: string } | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, draftKey]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  useEffect(() => {
    if (!activeHold) return;
    const targetMs = Date.parse(activeHold.expiresAt);
    const timer = window.setInterval(() => {
      const left = Math.min(HOLD_TOTAL_MS, Math.max(0, targetMs - Date.now()));
      setHoldRemainingMs(left);
      if (left === 0) {
        setActiveHold(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeHold]);

  const cardKeyOf = (msgId: string, rec: AiRecommendation) =>
    `${msgId}:${rec.courtId}:${rec.date}:${rec.startTime}:${rec.endTime}`;

  const isCardHeld = (rec: AiRecommendation) =>
    Boolean(
      activeHold &&
        activeHold.courtId === rec.courtId &&
        activeHold.date === rec.date &&
        activeHold.startTime === rec.startTime &&
        activeHold.endTime === rec.endTime &&
        holdRemainingMs > 0
    );

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || loading || cooldownSec > 0) return;

    const recentUserHistory = messages
      .filter((m) => m.role === "user")
      .slice(-6)
      .map((m) => ({ role: "user" as const, content: m.content }));

    const userMsg: ChatMessageItem = {
      id: nextChatMessageId("u"),
      role: "user",
      content: text,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const ctx: {
        lastIntent?: AiIntentContext;
        lastRecommendations?: AiRecommendationRef[];
      } = {};
      if (lastIntent) ctx.lastIntent = lastIntent;
      if (lastRecommendations.length > 0) ctx.lastRecommendations = lastRecommendations;

      const data = await askAiBookingAssistant({
        message: text,
        history: recentUserHistory.length > 0 ? recentUserHistory : undefined,
        context: Object.keys(ctx).length > 0 ? ctx : undefined,
      });

      if (
        data.mode !== "guard-blocked" &&
        data.intent &&
        (data.intent.action === "search" ||
          data.intent.action === "quote" ||
          data.intent.action === "book_draft" ||
          data.intent.action === "compare" ||
          data.intent.action === "explain_availability")
      ) {
        setLastIntent(toIntentContext(data.intent));
      }

      if (data.recommendations.length > 0) {
        setLastRecommendations(toRecommendationRefs(data.recommendations));
      }

      const assistantMsg: ChatMessageItem = {
        id: nextChatMessageId("a"),
        role: "assistant",
        content: data.reply,
        mode: data.mode,
        recommendations: data.recommendations,
        myBookings: data.myBookings,
        quickReplies: data.quickReplies,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg = getApiErrorMessage(err, "Trợ lý AI tạm bận, vui lòng thử lại");
      if (axios.isAxiosError<{ retryAfterSeconds?: number }>(err) && err.response?.status === 429) {
        const retrySec = Number(err.response.data?.retryAfterSeconds);
        const boundedSec = Number.isFinite(retrySec) && retrySec > 0 ? Math.min(120, Math.ceil(retrySec)) : 15;
        setCooldownSec(boundedSec);
      }
      // Preserve user's draft in input box if they haven't typed a new one
      setInput((cur) => (cur.trim() ? cur : text));
      toast.error(errMsg);
      setMessages((prev) => [
        ...prev,
        {
          id: nextChatMessageId("e"),
          role: "assistant",
          content: errMsg,
          quickReplies: [text],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleHoldRecommendation = async (msgId: string, rec: AiRecommendation) => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để giữ chỗ 5 phút");
      setOpen(false);
      router.push("/login");
      return;
    }

    const key = cardKeyOf(msgId, rec);
    if (isCardHeld(rec) && activeHold) {
      setHoldingKey(key);
      try {
        await releaseSlotHold(activeHold.holdId);
        setActiveHold(null);
        setHoldRemainingMs(0);
        void queryClient.invalidateQueries({ queryKey: ["court-slots", rec.courtId, rec.date] });
        toast.success("Đã nhả giữ chỗ");
      } catch (err) {
        toast.error(getApiErrorMessage(err, "Không thể hủy giữ chỗ"));
      } finally {
        setHoldingKey(null);
      }
      return;
    }

    setHoldingKey(key);
    try {
      const hold = await createSlotHold({
        courtId: rec.courtId,
        date: rec.date,
        startTime: rec.startTime,
        endTime: rec.endTime,
      });
      setActiveHold(hold);
      setHoldRemainingMs(Math.min(HOLD_TOTAL_MS, Math.max(0, hold.ttlSeconds * 1000)));
      void queryClient.invalidateQueries({ queryKey: ["court-slots", rec.courtId, rec.date] });
      toast.success("Đã giữ chỗ 5 phút");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể giữ chỗ khung giờ này"));
    } finally {
      setHoldingKey(null);
    }
  };

  const handleOpenBookingDraft = (msgId: string, rec: AiRecommendation) => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để đặt sân");
      setOpen(false);
      router.push("/login");
      return;
    }

    const key = cardKeyOf(msgId, rec);
    if (draftKey === key) {
      setDraftKey(null);
      return;
    }
    setCustomerName(user.name || "");
    setCustomerPhone(user.phone || "");
    setDraftKey(key);
  };

  const handleConfirmBooking = async (rec: AiRecommendation) => {
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    if (cleanName.length < 2) {
      toast.error("Họ tên tối thiểu 2 ký tự");
      return;
    }
    if (!VN_PHONE_REGEX.test(cleanPhone)) {
      toast.error("Số điện thoại Việt Nam không hợp lệ (VD: 0912345678)");
      return;
    }

    setSubmittingBooking(true);
    try {
      const matchingHoldId = isCardHeld(rec) && activeHold ? activeHold.holdId : undefined;
      const payload = {
        courtId: rec.courtId,
        date: rec.date,
        startTime: rec.startTime,
        endTime: rec.endTime,
        customerName: cleanName,
        customerPhone: cleanPhone,
        racketCount: rec.extras.racketCount,
        shuttlecockTubes: rec.extras.shuttlecockTubes,
        holdId: matchingHoldId,
        note: "Đặt qua Trợ lý AI BooBad",
      };
      const sig = JSON.stringify(payload);
      if (!bookingIdemRef.current || bookingIdemRef.current.sig !== sig) {
        const key =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `ai-bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        bookingIdemRef.current = { key, sig };
      }
      const booking = await createBooking(payload, bookingIdemRef.current.key);
      bookingIdemRef.current = null;

      setActiveHold(null);
      setHoldRemainingMs(0);
      setDraftKey(null);
      setCreatedBooking(booking);
      setVietQrOpen(true);

      void queryClient.invalidateQueries({ queryKey: ["court-slots"] });
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      toast.success(`Đặt sân thành công (${booking.bookingCode})`);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response) {
        bookingIdemRef.current = null;
      }
      toast.error(getApiErrorMessage(err, "Đặt sân thất bại, vui lòng thử lại"));
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleResetChat = () => {
    setMessages([]);
    setLastIntent(null);
    setLastRecommendations([]);
    setDraftKey(null);
    setCooldownSec(0);
  };

  const handleSheetOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
    }
  };

  return (
    <>
      <Button
        type="button"
        onClick={() => handleSheetOpenChange(true)}
        data-testid="ai-assistant-trigger"
        className="fixed bottom-5 right-5 z-40 h-11 gap-2 rounded-full bg-emerald-600 px-4 text-sm font-medium text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
      >
        <Sparkles className="size-4" />
        <span>Trợ lý AI</span>
      </Button>

      <Sheet open={open} onOpenChange={handleSheetOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b border-slate-200 px-4 py-3.5 pr-11 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Bot className="size-4" />
                </span>
                <div>
                  <SheetTitle className="text-sm font-semibold">
                    Trợ lý đặt sân BooBad
                  </SheetTitle>
                  <SheetDescription className="text-xs">
                    Tìm sân trống, báo giá & giữ chỗ nhanh
                  </SheetDescription>
                </div>
              </div>
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetChat}
                  className="h-7 gap-1 px-2 text-xs text-slate-500"
                >
                  <RotateCcw className="size-3" />
                  Làm mới
                </Button>
              )}
            </div>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  Chào {user ? user.name : "bạn"}, hãy nhắn ngày giờ hoặc khu vực muốn chơi. Hệ thống sẽ kiểm tra lịch trống và báo giá trực tiếp từ máy chủ.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={loading || cooldownSec > 0}
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-800 dark:bg-slate-950 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => {
              const isLatest = idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "space-y-2.5",
                    msg.role === "user" ? "flex flex-col items-end" : "flex flex-col items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                      msg.role === "user"
                        ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                        : msg.mode === "guard-blocked"
                          ? "border border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
                          : "border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                    )}
                  >
                    <p className="whitespace-pre-line">{msg.content}</p>
                    {msg.mode && msg.role === "assistant" && (
                      <div
                        className={cn(
                          "mt-1.5 flex items-center gap-1 text-[11px]",
                          msg.mode === "guard-blocked"
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-slate-400"
                        )}
                      >
                        {msg.mode === "guard-blocked" ? (
                          <>
                            <ShieldAlert className="size-3 shrink-0" />
                            <span>Bảo vệ phạm vi BooBad</span>
                          </>
                        ) : msg.mode === "llm" ? (
                          "Gemini AI · Dữ liệu thật"
                        ) : (
                          "Tìm sân thông minh · Dữ liệu thật"
                        )}
                      </div>
                    )}
                  </div>

                  {msg.recommendations && msg.recommendations.length > 0 && (
                    <div className="w-full space-y-2.5">
                      {msg.recommendations.map((rec) => {
                        const key = cardKeyOf(msg.id, rec);
                        const held = isCardHeld(rec);
                        const draftOpen = draftKey === key;

                        return (
                          <div
                            key={key}
                            className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {rec.courtName}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                  <MapPin className="size-3 shrink-0" />
                                  <span>
                                    {rec.facilityName} · {rec.district}
                                  </span>
                                </div>
                              </div>
                              <Badge variant="outline" className="shrink-0 text-[11px]">
                                {SURFACE_LABELS[rec.surfaceType]}
                              </Badge>
                            </div>

                            {rec.amenities && rec.amenities.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {rec.amenities.slice(0, 4).map((am) => (
                                  <span
                                    key={am}
                                    className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    {am}
                                  </span>
                                ))}
                                {rec.availableCount > 0 && (
                                  <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                                    Còn {rec.availableCount} khung trống
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs dark:bg-slate-950/60">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                                  <CalendarDays className="size-3.5 text-emerald-600" />
                                  <span>
                                    {formatDateVN(rec.date)} · {rec.startTime}–{rec.endTime} ({rec.durationHours}h)
                                  </span>
                                </div>
                                {!rec.requestedMatched && (
                                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                    Gợi ý khung trống gần nhất
                                  </div>
                                )}
                              </div>

                              <div className="text-right">
                                <div className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                  {formatVnd(rec.quote.totalPrice)}
                                </div>
                                {rec.quote.discountAmount > 0 && (
                                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                    Đã giảm 10% (-{formatVnd(rec.quote.discountAmount)})
                                  </div>
                                )}
                              </div>
                            </div>

                            {(rec.extras.racketCount > 0 || rec.extras.shuttlecockTubes > 0) && (
                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                                <span>
                                  Phụ kiện: {rec.extras.racketCount > 0 ? `${rec.extras.racketCount} vợt` : ""}
                                  {rec.extras.racketCount > 0 && rec.extras.shuttlecockTubes > 0 ? " · " : ""}
                                  {rec.extras.shuttlecockTubes > 0 ? `${rec.extras.shuttlecockTubes} ống cầu` : ""}
                                </span>
                                <span className="font-mono">
                                  Sân {formatVnd(rec.quote.courtPrice - rec.quote.discountAmount)} + PK{" "}
                                  {formatVnd(rec.quote.extrasTotal)}
                                </span>
                              </div>
                            )}

                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {rec.holdEnabled && (
                                <Button
                                  type="button"
                                  variant={held ? "secondary" : "outline"}
                                  size="sm"
                                  disabled={holdingKey === key}
                                  onClick={() => void handleHoldRecommendation(msg.id, rec)}
                                  className="h-7 gap-1 px-2.5 text-xs"
                                >
                                  {holdingKey === key ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <Timer className="size-3" />
                                  )}
                                  {held
                                    ? `Đang giữ (${formatCountdown(holdRemainingMs)})`
                                    : "Giữ chỗ 5p"}
                                </Button>
                              )}

                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleOpenBookingDraft(msg.id, rec)}
                                className="h-7 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                              >
                                Đặt ngay
                              </Button>

                              <Link
                                href={`/courts/${rec.courtSlug}`}
                                onClick={() => setOpen(false)}
                                className="ml-auto inline-flex items-center gap-0.5 text-xs font-medium text-slate-600 hover:text-emerald-700 dark:text-slate-300"
                              >
                                Chi tiết
                                <ArrowUpRight className="size-3" />
                              </Link>
                            </div>

                            {draftOpen && (
                              <div className="mt-3 space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                                <div className="grid grid-cols-2 gap-2">
                                  <div className="space-y-1">
                                    <Label className="text-[11px]">Họ tên *</Label>
                                    <Input
                                      value={customerName}
                                      onChange={(e) => setCustomerName(e.target.value)}
                                      placeholder="Nguyễn Văn A"
                                      className="h-8 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-[11px]">Số điện thoại *</Label>
                                    <Input
                                      value={customerPhone}
                                      onChange={(e) => setCustomerPhone(e.target.value)}
                                      placeholder="0912345678"
                                      className="h-8 text-xs"
                                    />
                                  </div>
                                </div>
                                <div className="flex justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDraftKey(null)}
                                    className="h-7 text-xs"
                                  >
                                    Hủy
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={submittingBooking}
                                    onClick={() => void handleConfirmBooking(rec)}
                                    className="h-7 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                                  >
                                    {submittingBooking && <Loader2 className="size-3 animate-spin" />}
                                    Xác nhận · {formatVnd(rec.quote.totalPrice)}
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.myBookings && msg.myBookings.length > 0 && (
                    <div className="w-full space-y-1.5">
                      {msg.myBookings.map((b) => {
                        const meta = BOOKING_STATUS_META[b.status];
                        const payMeta = getPaymentMeta(b.paymentStatus);
                        return (
                          <Link
                            key={b._id}
                            href="/my-bookings"
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs transition hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                                {b.courtName} ({b.bookingCode})
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                                <Clock className="size-3 shrink-0" />
                                <span>
                                  {formatDateVN(b.date)} · {b.startTime}–{b.endTime}
                                </span>
                                <span className={cn("font-medium", payMeta.textClass)}>
                                  · {payMeta.label}
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {formatVnd(b.totalPrice)}
                              </div>
                              <span className={cn("inline-block rounded-full border px-1.5 py-0.5 text-[10px]", meta.badgeClassName)}>
                                {meta.label}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}

                  {isLatest && msg.quickReplies && msg.quickReplies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.quickReplies.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          disabled={loading || cooldownSec > 0}
                          onClick={() => void sendMessage(qr)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                <Loader2 className="size-3.5 animate-spin text-emerald-600" />
                <span>Đang kiểm tra lịch trống và báo giá...</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {lastIntent && (
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/90 px-3 py-1.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
              <span className="truncate">
                Đang nhớ:{" "}
                {[
                  lastIntent.date ? formatDateVN(lastIntent.date) : null,
                  lastIntent.startTime
                    ? `${lastIntent.startTime} (${lastIntent.durationHours ?? 2}h)`
                    : null,
                  lastIntent.surfaceType ? SURFACE_LABELS[lastIntent.surfaceType] : null,
                  lastIntent.amenities && lastIntent.amenities.length > 0
                    ? lastIntent.amenities.map((c) => AMENITY_SHORT_LABELS[c] || c).join(", ")
                    : null,
                  lastIntent.maxPrice ? `≤ ${formatVnd(lastIntent.maxPrice)}` : null,
                  lastIntent.racketCount ? `${lastIntent.racketCount} vợt` : null,
                  lastIntent.shuttlecockTubes ? `${lastIntent.shuttlecockTubes} ống cầu` : null,
                  lastIntent.keyword || null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLastIntent(null);
                  setLastRecommendations([]);
                }}
                aria-label="Xóa ngữ cảnh đang nhớ"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="size-3" />
              </button>
            </div>
          )}

          {cooldownSec > 0 && (
            <div className="border-t border-amber-200 bg-amber-50/80 px-3 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              Đang tạm giới hạn tốc độ gửi tin · thử lại sau {cooldownSec}s
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950"
          >
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="VD: Tìm sân có bãi ô tô tối mai 18h-20h..."
              disabled={loading || cooldownSec > 0}
              maxLength={500}
              data-testid="ai-chat-input"
              className="h-9 text-sm"
            />
            <Button
              type="submit"
              size="icon"
              disabled={loading || cooldownSec > 0 || !input.trim()}
              data-testid="ai-chat-send"
              className="h-9 w-9 shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
              aria-label="Gửi câu hỏi"
            >
              <Send className="size-4" />
            </Button>
          </form>
        </SheetContent>
      </Sheet>

      <VietQrPayDialog
        booking={createdBooking}
        open={vietQrOpen}
        onOpenChange={setVietQrOpen}
        onPaid={(updated) => {
          setCreatedBooking(updated);
          void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
        }}
      />
    </>
  );
}
