import type { Booking, StatsOverview } from "@/types";
import { BOOKING_STATUS_META, formatDateVN, formatVnd } from "@/lib/bookingFormat";

function escapeCsvCell(value: string | number | null | undefined): string {
  let str = String(value ?? "");
  // Guard against spreadsheet formula injection (CWE-1236)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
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
    @page { size: A4 portrait; margin: 16mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: #ffffff;
      font-family: "Segoe UI", Arial, sans-serif;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 178mm;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      overflow: hidden;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 18px 24px;
      background: #052e16;
      color: #ffffff;
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { font-size: 12px; color: #bbf7d0; margin-top: 3px; }
    .code-box { text-align: right; }
    .code-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #86efac; }
    .code {
      margin-top: 2px;
      font-family: Consolas, monospace;
      font-size: 15px;
      font-weight: 700;
      color: #ffffff;
    }
    .body { padding: 22px 24px; }
    .highlight {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 12px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 18px;
    }
    .label { color: #64748b; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 3px; }
    .val { font-size: 13.5px; font-weight: 600; color: #0f172a; }
    .val-lg { font-size: 15px; font-weight: 700; color: #14532d; font-variant-numeric: tabular-nums; }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px 24px;
      padding-bottom: 18px;
      border-bottom: 1px dashed #cbd5e1;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13.5px; }
    th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      padding: 8px 0;
      border-bottom: 1px solid #cbd5e1;
    }
    td { padding: 10px 0; border-bottom: 1px solid #e2e8f0; }
    .right { text-align: right; font-variant-numeric: tabular-nums; }
    .discount td { color: #15803d; }
    .total td {
      border-top: 2px solid #0f172a;
      border-bottom: none;
      font-size: 17px;
      font-weight: 800;
      padding-top: 12px;
      color: #15803d;
    }
    .sign-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
      font-size: 12px;
      color: #475569;
    }
    .sign-box { text-align: center; }
    .sign-space { height: 48px; }
    .foot {
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      padding: 10px 24px;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="brand">BooBad — Phiếu xác nhận &amp; Hóa đơn đặt sân</div>
        <div class="sub">${escapeHtml(facilityName)}${facilityAddr ? " · " + escapeHtml(facilityAddr) : ""}</div>
      </div>
      <div class="code-box">
        <div class="code-label">Mã đơn</div>
        <div class="code">${escapeHtml(booking.bookingCode)}</div>
      </div>
    </div>

    <div class="body">
      <div class="highlight">
        <div>
          <div class="label">Ngày chơi</div>
          <div class="val-lg">${escapeHtml(formatDateVN(booking.date))}</div>
        </div>
        <div>
          <div class="label">Khung giờ</div>
          <div class="val-lg">${escapeHtml(booking.startTime)} – ${escapeHtml(booking.endTime)} (${booking.durationHours}h)</div>
        </div>
        <div>
          <div class="label">Sân thi đấu</div>
          <div class="val-lg">${escapeHtml(courtName)}</div>
        </div>
      </div>

      <div class="info-grid">
        <div><div class="label">Khách hàng</div><div class="val">${escapeHtml(booking.customerName)}</div></div>
        <div><div class="label">Số điện thoại</div><div class="val">${escapeHtml(booking.customerPhone)}</div></div>
        <div><div class="label">Trạng thái đơn</div><div class="val">${escapeHtml(statusLabel)}</div></div>
        <div><div class="label">Thanh toán</div><div class="val">${escapeHtml(paymentLabel)}${booking.paymentRef ? " · " + escapeHtml(booking.paymentRef) : ""}</div></div>
      </div>

      <table>
        <thead>
          <tr><th>Hạng mục</th><th class="right">Thành tiền</th></tr>
        </thead>
        <tbody>
          <tr><td>Tiền thuê sân (${booking.durationHours} giờ)</td><td class="right">${escapeHtml(formatVnd(booking.courtPrice))}</td></tr>
          ${booking.discountAmount > 0 ? `<tr class="discount"><td>Giảm giá đặt từ 2 giờ (-10%)</td><td class="right">-${escapeHtml(formatVnd(booking.discountAmount))}</td></tr>` : ""}
          ${(booking.extras?.extrasTotal ?? 0) > 0 ? `<tr><td>Phụ kiện (${booking.extras.racketCount} vợt, ${booking.extras.shuttlecockTubes} ống cầu)</td><td class="right">${escapeHtml(formatVnd(booking.extras.extrasTotal))}</td></tr>` : ""}
          <tr class="total"><td>Tổng thanh toán</td><td class="right">${escapeHtml(formatVnd(booking.totalPrice))}</td></tr>
        </tbody>
      </table>

      <div class="sign-row">
        <div class="sign-box">
          <strong>Khách hàng</strong>
          <div class="sign-space"></div>
          <div>${escapeHtml(booking.customerName)}</div>
        </div>
        <div class="sign-box">
          <strong>Xác nhận quầy sân</strong>
          <div class="sign-space"></div>
          <div>BooBad Arena</div>
        </div>
      </div>
    </div>

    <div class="foot">
      <span>Vui lòng xuất trình mã đơn ${escapeHtml(booking.bookingCode)} khi đến sân.</span>
      <span>Hệ thống đặt sân BooBad</span>
    </div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
