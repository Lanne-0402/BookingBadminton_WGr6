"use client";

import { useState } from "react";
import { CheckCircle2, Copy, Loader2, QrCode } from "lucide-react";
import toast from "react-hot-toast";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { buildVietQrImageUrl, getVietQrConfig } from "@/lib/bookingApi";
import { formatVnd } from "@/lib/bookingFormat";
import { payBookingMockServerAction } from "@/app/actions/bookingActions";
import type { Booking } from "@/types";

interface VietQrPayDialogProps {
  booking: Booking | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaid: (updated: Booking) => void;
}

export function VietQrPayDialog({
  booking,
  open,
  onOpenChange,
  onPaid,
}: VietQrPayDialogProps) {
  const [submitting, setSubmitting] = useState(false);

  if (!booking) return null;

  const qrUrl = buildVietQrImageUrl(booking.totalPrice, booking.bookingCode);
  const { bank, account } = getVietQrConfig();
  const transferContent = `BOOBAD ${booking.bookingCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(transferContent);
      toast.success("Đã sao chép nội dung chuyển khoản");
    } catch {
      toast.error("Không thể sao chép");
    }
  };

  const handleConfirmPaid = async () => {
    setSubmitting(true);
    try {
      const hasAuthCookie =
        typeof document !== "undefined" && document.cookie.includes("sb_access_token=");
      const token =
        !hasAuthCookie && typeof window !== "undefined"
          ? localStorage.getItem("accessToken") || undefined
          : undefined;
      const result = await payBookingMockServerAction({
        bookingId: booking._id,
        paymentMethod: "VIETQR",
        accessToken: token,
        idempotencyKey: `pay:${booking._id}`,
      });

      if (!result.success || !result.data) {
        toast.error(result.message || "Thanh toán thất bại");
        return;
      }

      toast.success(
        result.data.status === "COMPLETED"
          ? "Thanh toán thành công, đơn đã hoàn thành"
          : "Thanh toán thành công, đơn đã được xác nhận"
      );
      onPaid(result.data);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-base">
            <QrCode className="size-4 text-emerald-600" />
            Thanh toán VietQR
          </AlertDialogTitle>
          <AlertDialogDescription>
            Quét mã QR hoặc chuyển khoản đúng nội dung để xác nhận đơn{" "}
            <span className="font-mono font-semibold text-foreground">{booking.bookingCode}</span>.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3 py-1">
          <div className="flex justify-center rounded-lg border bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              alt={`Mã VietQR cho đơn ${booking.bookingCode}`}
              className="h-56 w-56 object-contain"
            />
          </div>

          <div className="divide-y rounded-lg border bg-muted/30 text-sm">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">Số tiền</span>
              <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatVnd(booking.totalPrice)}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">Ngân hàng</span>
              <span className="font-mono text-xs font-medium">{bank} · {account}</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-muted-foreground">Nội dung CK</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground hover:text-emerald-700"
              >
                {transferContent}
                <Copy className="size-3.5" />
              </button>
            </div>
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Để sau</AlertDialogCancel>
          <Button
            type="button"
            disabled={submitting}
            onClick={handleConfirmPaid}
            data-testid="vietqr-confirm-btn"
            className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Tôi đã chuyển khoản (Mock)
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
