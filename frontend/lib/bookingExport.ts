import type { Booking, StatsOverview } from "@/types";
import { BOOKING_STATUS_META, formatDateVN, formatVnd } from "@/lib/bookingFormat";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getPaymentMeta(paymentStatus?: Booking["paymentStatus"]) {
  if (paymentStatus === "PAID") {
    return {
      label: "Đã thanh toán",
      dotClass: "bg-emerald-500",
      textClass: "text-emerald-700 dark:text-emerald-400",
    };
  }
  if (paymentStatus === "REFUNDED") {
    return {
      label: "Đã hoàn tiền",
      dotClass: "bg-sky-500",
      textClass: "text-sky-700 dark:text-sky-400",
    };
  }
  return {
    label: "Chưa thanh toán",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  };
}

export function exportBookingsToExcelCsv(bookings: Booking[], filename = "boobad-bookings.csv") {
  const headers = [
    "Mã đơn",
    "Khách hàng",
    "Số điện thoại",
    "Cơ sở",
    "Sân",
    "Ngày chơi",
    "Khung giờ",
    "Số giờ",
    "Tiền sân (VND)",
    "Giảm giá (VND)",
    "Phụ kiện (VND)",
    "Tổng tiền (VND)",
    "Trạng thái đơn",
    "Thanh toán",
    "Mã giao dịch",
  ];

  const rows = bookings.map((b) => {
    const facilityName = typeof b.facilityId === "object" && b.facilityId ? b.facilityId.name : "";
    const courtName = typeof b.courtId === "object" && b.courtId ? b.courtId.name : "";
    return [
      b.bookingCode,
      b.customerName,
      b.customerPhone,
      facilityName,
      courtName,
      formatDateVN(b.date),
      `${b.startTime} - ${b.endTime}`,
      b.durationHours,
      b.courtPrice,
      b.discountAmount,
      b.extras?.extrasTotal ?? 0,
      b.totalPrice,
      BOOKING_STATUS_META[b.status]?.label ?? b.status,
      getPaymentMeta(b.paymentStatus).label,
      b.paymentRef || "",
    ];
  });

  downloadCsvFile(filename, headers, rows);
}

export function exportStatsToExcelCsv(stats: StatsOverview, filename = "boobad-revenue-report.csv") {
  const headers = ["Ngày", "Doanh thu (VND)", "Số đơn tính doanh thu"];
  const rows: Array<Array<string | number>> = stats.revenueLast7Days.map((d) => [
    formatDateVN(d.date),
    d.revenue,
    d.bookingCount,
  ]);
  rows.push([]);
  rows.push(["TỔNG QUAN", "", ""]);
  rows.push(["Tổng doanh thu (CONFIRMED + COMPLETED)", stats.totalRevenue, stats.totalBookings]);
  rows.push([
    "Tỷ lệ lấp đầy hôm nay",
    `${stats.today.occupancyRate}%`,
    `${stats.today.bookedHours}/${stats.today.totalAvailableHours} giờ`,
  ]);
  if (stats.paymentSummary) {
    rows.push(["Đã thanh toán (PAID)", stats.paymentSummary.paidRevenue, stats.paymentSummary.paidCount]);
    rows.push(["Chưa thanh toán (UNPAID)", stats.paymentSummary.unpaidRevenue, stats.paymentSummary.unpaidCount]);
    rows.push(["Đã hoàn tiền (REFUNDED)", stats.paymentSummary.refundedAmount, stats.paymentSummary.refundedCount]);
  }
  downloadCsvFile(filename, headers, rows);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printBookingReceiptPdf(booking: Booking) {
  const courtName = typeof booking.courtId === "object" && booking.courtId ? booking.courtId.name : "Sân cầu lông";
  const facilityName =
    typeof booking.facilityId === "object" && booking.facilityId ? booking.facilityId.name : "BooBad Arena";
  const facilityAddr =
    typeof booking.facilityId === "object" && booking.facilityId && booking.facilityId.address
      ? booking.facilityId.address
      : "";
  const statusLabel = BOOKING_STATUS_META[booking.status]?.label ?? booking.status;
  const paymentLabel = getPaymentMeta(booking.paymentStatus).label;

  const win = window.open("", "_blank", "width=760,height=900");
  if (!win) return;

  win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phiếu đặt sân ${escapeHtml(booking.bookingCode)}</title>
  <style>
    @page { size: A5 portrait; margin: 14mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #15803d; padding-bottom: 12px; }
    .brand { font-size: 18px; font-weight: 800; color: #15803d; letter-spacing: -0.02em; }
    .code { font-family: Consolas, monospace; font-size: 14px; font-weight: 700; background: #f0fdf4; color: #166534; padding: 4px 10px; border-radius: 6px; border: 1px solid #bbf7d0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; margin: 16px 0; font-size: 13px; }
    .label { color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 2px; }
    .val { font-weight: 600; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    td { padding: 7px 0; border-bottom: 1px solid #e2e8f0; }
    .right { text-align: right; font-variant-numeric: tabular-nums; }
    .total td { border-top: 2px solid #0f172a; border-bottom: none; font-size: 16px; font-weight: 800; padding-top: 10px; color: #15803d; }
    .foot { margin-top: 20px; font-size: 11px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">BooBad — Phiếu đặt sân</div>
      <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(facilityName)}${facilityAddr ? " · " + escapeHtml(facilityAddr) : ""}</div>
    </div>
    <div class="code">${escapeHtml(booking.bookingCode)}</div>
  </div>
  <div class="grid">
    <div><div class="label">Khách hàng</div><div class="val">${escapeHtml(booking.customerName)}</div></div>
    <div><div class="label">Số điện thoại</div><div class="val">${escapeHtml(booking.customerPhone)}</div></div>
    <div><div class="label">Sân</div><div class="val">${escapeHtml(courtName)}</div></div>
    <div><div class="label">Ngày &amp; Giờ chơi</div><div class="val">${escapeHtml(formatDateVN(booking.date))} · ${escapeHtml(booking.startTime)}–${escapeHtml(booking.endTime)} (${booking.durationHours}h)</div></div>
    <div><div class="label">Trạng thái đơn</div><div class="val">${escapeHtml(statusLabel)}</div></div>
    <div><div class="label">Thanh toán</div><div class="val">${escapeHtml(paymentLabel)}${booking.paymentRef ? " (" + escapeHtml(booking.paymentRef) + ")" : ""}</div></div>
  </div>
  <table>
    <tr><td>Tiền sân (${booking.durationHours} giờ)</td><td class="right">${escapeHtml(formatVnd(booking.courtPrice))}</td></tr>
    ${booking.discountAmount > 0 ? `<tr><td>Giảm giá đặt từ 2 giờ (-10%)</td><td class="right">-${escapeHtml(formatVnd(booking.discountAmount))}</td></tr>` : ""}
    ${(booking.extras?.extrasTotal ?? 0) > 0 ? `<tr><td>Phụ kiện (${booking.extras.racketCount} vợt, ${booking.extras.shuttlecockTubes} ống cầu)</td><td class="right">${escapeHtml(formatVnd(booking.extras.extrasTotal))}</td></tr>` : ""}
    <tr class="total"><td>Tổng thanh toán</td><td class="right">${escapeHtml(formatVnd(booking.totalPrice))}</td></tr>
  </table>
  <div class="foot">Xuất từ hệ thống đặt sân BooBad · Vui lòng xuất trình mã đơn khi đến sân.</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
