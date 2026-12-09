"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  DollarSign,
  Layers,
  RefreshCw,
  Trophy,
} from "lucide-react";
import type { BookingStatus } from "@/types";
import { getApiErrorMessage, getStatsOverview } from "@/lib/bookingApi";
import { BOOKING_STATUS_META, formatDateVN, formatVnd } from "@/lib/bookingFormat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BorderBeam } from "@/components/ui/border-beam";
import { NumberTicker } from "@/components/ui/number-ticker";
import { cn } from "@/lib/utils";

const STATUS_ORDER: BookingStatus[] = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"];

function formatShortDay(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

function formatCompactRevenue(amount: number): string {
  if (amount <= 0) return "0đ";
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return formatVnd(amount);
}

export default function AdminStatsPage() {
  const statsQuery = useQuery({
    queryKey: ["stats-overview"],
    queryFn: getStatsOverview,
  });

  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Thống kê hệ thống
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tổng quan doanh thu, tỷ lệ lấp đầy hôm nay và top sân có hiệu suất cao nhất.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={statsQuery.isFetching}
          onClick={() => void statsQuery.refetch()}
          className="w-fit border-green-200 hover:bg-green-50 dark:border-green-900 dark:hover:bg-green-950/60"
        >
          <RefreshCw className={cn("size-3.5", statsQuery.isFetching && "animate-spin")} />
          Làm mới số liệu
        </Button>
      </div>

      {/* Loading State */}
      {statsQuery.isLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Card
                key={idx}
                className="border border-green-100 bg-white dark:border-green-950 dark:bg-[#0f1c15]"
              >
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-28" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-8 w-36" />
                  <Skeleton className="h-3 w-40" />
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="border border-green-100 bg-white dark:border-green-950 dark:bg-[#0f1c15]">
            <CardHeader>
              <Skeleton className="h-5 w-48" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-52 w-full rounded-xl" />
            </CardContent>
          </Card>
          <Card className="border border-green-100 bg-white dark:border-green-950 dark:bg-[#0f1c15]">
            <CardHeader>
              <Skeleton className="h-5 w-44" />
            </CardHeader>
            <CardContent className="space-y-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-9 w-full" />
              ))}
            </CardContent>
          </Card>
        </div>
      ) : statsQuery.isError ? (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Không tải được dữ liệu thống kê</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>
              {getApiErrorMessage(statsQuery.error, "Vui lòng kiểm tra quyền quản trị hoặc thử lại")}
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void statsQuery.refetch()}
              className="w-fit"
            >
              <RefreshCw className="size-3" />
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      ) : stats ? (
        <>
          {/* 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* KPI 1: Total Revenue */}
            <Card className="relative overflow-hidden border border-green-200 bg-white shadow-xs dark:border-green-900 dark:bg-[#0f1c15]">
              <BorderBeam size={84} duration={7} colorFrom="#16a34a" colorTo="#34d399" />
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
                <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                  Tổng doanh thu
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400">
                  <DollarSign className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <div
                  data-testid="stats-total-revenue"
                  data-value={stats.totalRevenue}
                  aria-label={formatVnd(stats.totalRevenue)}
                  className="text-2xl font-bold tracking-tight tabular-nums text-green-700 dark:text-green-400"
                >
                  {stats.totalRevenue === 0 ? (
                    <span>0đ</span>
                  ) : (
                    <>
                      <NumberTicker
                        value={stats.totalRevenue}
                        className="tracking-normal text-green-700 dark:text-green-400"
                      />
                      <span>đ</span>
                    </>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tính từ đơn Đã xác nhận &amp; Hoàn thành
                </p>
              </CardContent>
            </Card>

            {/* KPI 2: Total Bookings */}
            <Card className="border border-green-100 bg-white shadow-xs dark:border-green-950 dark:bg-[#0f1c15]">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
                <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                  Tổng số đơn
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-green-50 text-green-700 dark:bg-green-950/70 dark:text-green-400">
                  <ClipboardList className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                  {stats.totalBookings === 0 ? (
                    <span>0</span>
                  ) : (
                    <NumberTicker
                      value={stats.totalBookings}
                      className="tracking-normal text-foreground dark:text-foreground"
                    />
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Toàn bộ đơn đặt trong hệ thống
                </p>
              </CardContent>
            </Card>

            {/* KPI 3: Today Occupancy */}
            <Card className="border border-green-100 bg-white shadow-xs dark:border-green-950 dark:bg-[#0f1c15]">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
                <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                  Lấp đầy hôm nay
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400">
                  <Activity className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <div
                  data-testid="stats-occupancy-rate"
                  className="text-2xl font-bold tracking-tight tabular-nums text-foreground"
                >
                  {stats.today.occupancyRate}%
                </div>
                <Progress
                  value={Math.min(100, Math.max(0, stats.today.occupancyRate))}
                  className="mt-2 h-2 bg-green-100 dark:bg-green-950"
                />
                <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
                  {stats.today.bookedHours} / {stats.today.totalAvailableHours} giờ ·{" "}
                  {formatDateVN(stats.today.date)}
                </p>
              </CardContent>
            </Card>

            {/* KPI 4: Status Breakdown */}
            <Card className="border border-green-100 bg-white shadow-xs dark:border-green-950 dark:bg-[#0f1c15]">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
                <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                  Phân bổ trạng thái
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-green-50 text-green-700 dark:bg-green-950/70 dark:text-green-400">
                  <Layers className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-1.5">
                  {STATUS_ORDER.map((statusKey) => {
                    const meta = BOOKING_STATUS_META[statusKey];
                    const count = stats.bookingsByStatus[statusKey] ?? 0;
                    return (
                      <Badge
                        key={statusKey}
                        variant="outline"
                        className={cn(
                          "h-auto w-full justify-between rounded-md px-2 py-1 text-[11px]",
                          meta.badgeClassName
                        )}
                      >
                        <span className="truncate">{meta.label}</span>
                        <span className="font-mono font-bold tabular-nums">{count}</span>
                      </Badge>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 7-Day Revenue Bar Chart */}
          <Card
            data-testid="stats-7day-chart"
            className="border border-green-100 bg-white shadow-xs dark:border-green-950 dark:bg-[#0f1c15]"
          >
            <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <BarChart3 className="size-4 text-green-600 dark:text-green-400" />
                  Doanh thu 7 ngày gần nhất
                </CardTitle>
                <CardDescription>
                  Thống kê theo ngày giờ Việt Nam (UTC+7), gồm đơn Đã xác nhận &amp; Hoàn thành.
                </CardDescription>
              </div>
              <span className="text-sm font-semibold tabular-nums text-green-700 dark:text-green-400">
                Tổng 7 ngày:{" "}
                {formatVnd(
                  stats.revenueLast7Days.reduce((acc, day) => acc + day.revenue, 0)
                )}
              </span>
            </CardHeader>

            <CardContent>
              {(() => {
                const maxRevenue = Math.max(
                  ...stats.revenueLast7Days.map((day) => day.revenue),
                  0
                );
                const chartHeight = 160;
                const barWidth = 44;
                const gap = 36;
                const padX = 24;
                const svgWidth =
                  padX * 2 +
                  stats.revenueLast7Days.length * barWidth +
                  Math.max(0, stats.revenueLast7Days.length - 1) * gap;

                return (
                  <div className="space-y-3">
                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox={`0 0 ${svgWidth} ${chartHeight + 56}`}
                        role="img"
                        aria-label="Biểu đồ doanh thu 7 ngày gần nhất"
                        className="h-56 w-full min-w-[480px]"
                      >
                        {/* Horizontal subtle grid lines */}
                        {[0.25, 0.5, 0.75, 1].map((ratio) => {
                          const y = 24 + chartHeight * (1 - ratio);
                          return (
                            <line
                              key={ratio}
                              x1={12}
                              x2={svgWidth - 12}
                              y1={y}
                              y2={y}
                              className="stroke-green-100 dark:stroke-green-950"
                              strokeDasharray="3 3"
                              strokeWidth={1}
                            />
                          );
                        })}

                        {/* Baseline */}
                        <line
                          x1={12}
                          x2={svgWidth - 12}
                          y1={24 + chartHeight}
                          y2={24 + chartHeight}
                          className="stroke-green-200 dark:stroke-green-900"
                          strokeWidth={1.5}
                        />

                        {stats.revenueLast7Days.map((day, index) => {
                          const x = padX + index * (barWidth + gap);
                          const hasRevenue = day.revenue > 0 && maxRevenue > 0;
                          const computedHeight = hasRevenue
                            ? Math.max(12, Math.round((day.revenue / maxRevenue) * (chartHeight - 8)))
                            : 4;
                          const y = 24 + chartHeight - computedHeight;

                          return (
                            <g key={day.date}>
                              <title>
                                {`${formatDateVN(day.date)}: ${formatVnd(day.revenue)} (${day.bookingCount} đơn)`}
                              </title>
                              {/* Bar */}
                              <rect
                                x={x}
                                y={y}
                                width={barWidth}
                                height={computedHeight}
                                rx={hasRevenue ? 6 : 2}
                                className={
                                  hasRevenue
                                    ? "fill-green-600 transition-opacity hover:opacity-85 dark:fill-green-500"
                                    : "fill-green-200/70 dark:fill-green-950"
                                }
                              />
                              {/* Value label */}
                              <text
                                x={x + barWidth / 2}
                                y={Math.max(14, y - 6)}
                                textAnchor="middle"
                                className="fill-foreground text-[11px] font-medium tabular-nums"
                              >
                                {formatCompactRevenue(day.revenue)}
                              </text>
                              {/* Date dd/MM */}
                              <text
                                x={x + barWidth / 2}
                                y={24 + chartHeight + 18}
                                textAnchor="middle"
                                className="fill-muted-foreground text-[11px] font-medium tabular-nums"
                              >
                                {formatShortDay(day.date)}
                              </text>
                              {/* Booking count */}
                              <text
                                x={x + barWidth / 2}
                                y={24 + chartHeight + 32}
                                textAnchor="middle"
                                className="fill-muted-foreground/80 text-[10px] tabular-nums"
                              >
                                {day.bookingCount} đơn
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* Top 5 Courts Table */}
          <Card className="overflow-hidden border border-green-100 bg-white shadow-xs dark:border-green-950 dark:bg-[#0f1c15]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <Trophy className="size-4 text-amber-500" />
                Top 5 sân nổi bật theo doanh thu
              </CardTitle>
              <CardDescription>
                Xếp hạng các sân mang lại doanh thu cao nhất từ đơn Đã xác nhận &amp; Hoàn thành.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table data-testid="stats-top-courts-table">
                <TableHeader className="bg-[#fafdfb] dark:bg-[#08110c]">
                  <TableRow className="border-green-100 hover:bg-transparent dark:border-green-950">
                    <TableHead className="w-14 px-4">#</TableHead>
                    <TableHead className="px-4">Sân</TableHead>
                    <TableHead className="px-4">Cơ sở</TableHead>
                    <TableHead className="px-4 text-right">Lượt đặt</TableHead>
                    <TableHead className="px-4 text-right">Doanh thu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.topCourts.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-8 text-center text-sm text-muted-foreground"
                      >
                        Chưa có dữ liệu doanh thu theo sân.
                      </TableCell>
                    </TableRow>
                  ) : (
                    stats.topCourts.map((court, idx) => (
                      <TableRow
                        key={court.courtId}
                        className="border-green-100/80 hover:bg-green-50/40 dark:border-green-950 dark:hover:bg-green-950/30"
                      >
                        <TableCell className="px-4 py-3 font-mono text-xs font-bold">
                          <span
                            className={cn(
                              "inline-flex size-6 items-center justify-center rounded-full",
                              idx === 0
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                : "bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-400"
                            )}
                          >
                            {idx + 1}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3 font-medium text-foreground">
                          {court.courtName}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-muted-foreground">
                          {court.facilityName || "—"}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                          {court.bookingCount}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right font-semibold tabular-nums text-green-700 dark:text-green-400">
                          {formatVnd(court.revenue)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
