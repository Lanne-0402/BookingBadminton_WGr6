"use client";

import type { CourtStatus } from "@/types";
import { courtStatusLabels, formatCourtPrice } from "@/lib/court-search";

export interface BookingWidgetProps {
  courtId: string;
  courtName: string;
  pricePerHour: number;
  peakPricePerHour: number;
  openTime: string;
  closeTime: string;
  status: CourtStatus;
}

/**
 * Hợp đồng giao diện giữa TV2 (trang /courts/[slug]) và TV3 (BookingWidget).
 * TODO (TV3): Hiện thực chọn ngày, lưới khung giờ (GET /api/courts/:courtId/slots),
 * báo giá realtime (POST /api/bookings/quote) và Form xác nhận đặt sân (Zod + React Hook Form).
 */
export default function BookingWidget({
  courtName,
  pricePerHour,
  peakPricePerHour,
  openTime,
  closeTime,
  status,
}: BookingWidgetProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 aria-label={"Đặt lịch sân " + courtName} className="text-lg font-bold text-slate-900">Đặt lịch sân</h2>
      <p className="mt-1 text-sm text-slate-500">
        Giờ mở cửa: {openTime} – {closeTime} · Trạng thái:{" "}
        <span className={status === "MAINTENANCE" ? "font-semibold text-amber-800" : "font-semibold text-emerald-700"}>
          {courtStatusLabels[status]}
        </span>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
        <div>
          <p className="text-slate-500">Giờ thường</p>
          <p className="font-semibold text-slate-900">{formatCourtPrice(pricePerHour)}/giờ</p>
        </div>
        <div>
          <p className="text-slate-500">Giờ cao điểm (17h–21h)</p>
          <p className="font-semibold text-amber-600">
            {formatCourtPrice(peakPricePerHour)}/giờ
          </p>
        </div>
      </div>
      <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
        {status === "MAINTENANCE" ? "Sân đang bảo trì." : "Chức năng chọn khung giờ đang được hoàn thiện."}
      </p>
    </div>
  );
}
