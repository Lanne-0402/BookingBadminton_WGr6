"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { getApiErrorMessage, getStatsOverview } from "@/lib/bookingApi";
import { BOOKING_STATUS_META, formatDateVN, formatVnd } from "@/lib/bookingFormat";
import { exportStatsToExcelCsv } from "@/lib/bookingExport";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { BorderBeam } from "@/components/ui/border-beam";
import { NumberTicker } from "@/components/ui/number-ticker";
import { cn } from "@/lib/utils";

const revenueChartConfig = {
  revenue: {
    label: "Doanh thu",
    color: "#16a34a",
  },
} satisfies ChartConfig;

const occupancyChartConfig = {
  occupancy: {
    label: "Lấp đầy",
    color: "#16a34a",
  },
} satisfies ChartConfig;

function formatShortDay(ymd: string): string {
  const parts = ymd.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : ymd;
}

function formatCompactVnd(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return `${val}`;
}

export default function AdminStatsPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["stats-overview"],
    queryFn: getStatsOverview,
    staleTime: 20_000,
  });

  const last7ChartData = useMemo(
    () =>
      (data?.revenueLast7Days ?? []).map((item) => ({
        date: item.date,
        day: formatShortDay(item.date),
        revenue: item.revenue,
        bookingCount: item.bookingCount,
      })),
    [data?.revenueLast7Days]
  );

  const last7Total = useMemo(
    () => last7ChartData.reduce((acc, row) => acc + row.revenue, 0),
    [last7ChartData]
  );

  const occupancyData = useMemo(
    () => [
      {
        name: "occupancy",
        value: Math.min(100, Math.max(0, data?.today.occupancyRate ?? 0)),
        fill: "#16a34a",
      },
    ],
    [data?.today.occupancyRate]
  );

  const maxCourtRevenue = useMemo(
    () => Math.max(1, ...(data?.topCourts ?? []).map((c) => c.revenue)),
    [data?.topCourts]
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-36" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-48 rounded-xl lg:col-span-5" />
          <Skeleton className="h-48 rounded-xl lg:col-span-4" />
          <Skeleton className="h-48 rounded-xl lg:col-span-3" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-xl lg:col-span-8" />
          <Skeleton className="h-72 rounded-xl lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="size-4" />
        <AlertTitle>Không tải được thống kê tổng quan</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-2">
          <span>{getApiErrorMessage(error)}</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Thử lại
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const paidRevenue = data.paymentSummary?.paidRevenue ?? 0;
  const unpaidRevenue = data.paymentSummary?.unpaidRevenue ?? 0;
  const refundedAmount = data.paymentSummary?.refundedAmount ?? 0;
  const pendingCount = data.bookingsByStatus.PENDING ?? 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Tổng quan vận hành &amp; Doanh thu
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Cập nhật ngày {formatDateVN(data.today.date)} · Doanh thu tính từ đơn Đã xác nhận &amp; Hoàn thành.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => {
              exportStatsToExcelCsv(data);
              toast.success("Đã xuất báo cáo doanh thu CSV/Excel");
            }}
          >
            <Download className="size-3.5" />
            Xuất báo cáo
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

      {/* ROW 1: Asymmetric 12-col Bento (5 Hero Revenue + 4 Radial Gauge + 3 Stacked Secondary) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* 5 cols: FOCAL HERO REVENUE CARD (only BorderBeam on page) */}
        <div
          className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-emerald-600/30 bg-gradient-to-br from-emerald-950 via-emerald-950 to-slate-950 p-6 text-white shadow-sm lg:col-span-5"
          data-testid="stats-total-revenue"
          data-value={data.totalRevenue}
          aria-label={`Tổng doanh thu ${formatVnd(data.totalRevenue)}`}
        >
          <BorderBeam size={110} duration={9} colorFrom="#22c55e" colorTo="#10b981" />
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-300/80">
              Tổng doanh thu ghi nhận
            </p>
            <div className="mt-2 flex items-baseline gap-1 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {data.totalRevenue > 0 ? (
                <>
                  <NumberTicker
                    value={data.totalRevenue}
                    className="text-white"
                  />
                  <span className="text-2xl font-semibold text-emerald-300">đ</span>
                </>
              ) : (
                <span>0đ</span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-emerald-200/75 tabular-nums">
              7 ngày qua đóng góp{" "}
              <span className="font-semibold text-white">{formatVnd(last7Total)}</span>
            </p>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-3.5 text-xs">
            <div>
              <p className="text-[11px] text-emerald-200/70">Đã thu (QR)</p>
              <p className="mt-0.5 font-semibold tabular-nums text-emerald-300">
                {formatCompactVnd(paidRevenue)}đ
              </p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-200/70">Chờ thu</p>
              <p className="mt-0.5 font-semibold tabular-nums text-amber-300">
                {formatCompactVnd(unpaidRevenue)}đ
              </p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-200/70">Hoàn tiền</p>
              <p className="mt-0.5 font-semibold tabular-nums text-slate-300">
                {formatCompactVnd(refundedAmount)}đ
              </p>
            </div>
          </div>
        </div>

        {/* 4 cols: FOCAL #2 TODAY OCCUPANCY RADIAL GAUGE */}
        <div
          className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 lg:col-span-4"
          data-testid="stats-today-occupancy"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tỷ lệ lấp đầy hôm nay
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatDateVN(data.today.date)}
              </p>
            </div>
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-foreground">
              {data.today.bookedHours}/{data.today.totalAvailableHours}h
            </span>
          </div>

          <div className="relative mx-auto my-1 h-32 w-full max-w-[190px]">
            <ChartContainer config={occupancyChartConfig} className="h-full w-full">
              <RadialBarChart
                data={occupancyData}
                startAngle={210}
                endAngle={-30}
                innerRadius={48}
                outerRadius={66}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="value" background={{ fill: "var(--muted)" }} cornerRadius={8} />
              </RadialBarChart>
            </ChartContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-2">
              <span className="text-2xl font-bold tabular-nums text-foreground">
                {data.today.occupancyRate}%
              </span>
              <span className="text-[11px] text-muted-foreground">công suất sân</span>
            </div>
          </div>
        </div>

        {/* 3 cols: SECONDARY STACKED METRICS */}
        <div className="grid gap-4 lg:col-span-3">
          <div
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-4"
            data-testid="stats-total-bookings"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tổng số đơn
              </span>
              <span className="text-2xl font-bold tabular-nums text-foreground">
                {data.totalBookings}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              {(["CONFIRMED", "COMPLETED", "PENDING", "CANCELLED"] as const).map((st) => (
                <span key={st} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <span className={cn("size-1.5 rounded-full", BOOKING_STATUS_META[st].dotClassName)} />
                    {BOOKING_STATUS_META[st].label}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {data.bookingsByStatus[st] ?? 0}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <Link
            href="/admin/bookings"
            className="group flex items-center justify-between rounded-xl border border-border bg-card p-4 transition hover:border-emerald-500/60 hover:bg-muted/30"
          >
            <div>
              <p className="text-xs font-medium text-muted-foreground">Cần xử lý ngay</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                {pendingCount} đơn chờ duyệt
              </p>
            </div>
            <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-600" />
          </Link>
        </div>
      </div>

      {/* ROW 2: 8-col Recharts Revenue Bar Chart + 4-col Top 5 Ranked Leaderboard */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div
          className="rounded-xl border border-border bg-card p-5 lg:col-span-8"
          data-testid="stats-revenue-chart"
        >
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Doanh thu 7 ngày gần nhất
              </h2>
              <p className="text-xs text-muted-foreground">
                Di chuột vào từng cột để xem doanh thu và số đơn trong ngày
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatVnd(last7Total)}
            </span>
          </div>

          <ChartContainer config={revenueChartConfig} className="h-[250px] w-full">
            <BarChart data={last7ChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border/70" />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                className="text-xs"
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={48}
                tickFormatter={(v) => formatCompactVnd(Number(v))}
                className="text-xs tabular-nums"
              />
              <ChartTooltip
                cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                content={
                  <ChartTooltipContent
                    formatter={(value, _name, item) => (
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold tabular-nums">
                          {formatVnd(Number(value))}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {item?.payload?.bookingCount ?? 0} đơn ghi nhận
                        </span>
                      </div>
                    )}
                  />
                }
              />
              <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ChartContainer>
        </div>

        {/* 4 cols: Top 5 Courts Ranked Leaderboard */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Top 5 sân doanh thu cao</h2>
            <Trophy className="size-4 text-amber-500" />
          </div>

          {data.topCourts.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Chưa có dữ liệu doanh thu theo sân.
            </p>
          ) : (
            <div className="space-y-3.5">
              {data.topCourts.map((court, idx) => {
                const pct = Math.max(6, Math.round((court.revenue / maxCourtRevenue) * 100));
                return (
                  <div key={court.courtId} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span
                          className={cn(
                            "inline-flex size-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold",
                            idx === 0
                              ? "bg-emerald-600 text-white"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{court.courtName}</p>
                          {court.facilityName && (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {court.facilityName} · {court.bookingCount} đơn
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        {formatCompactVnd(court.revenue)}đ
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          idx === 0 ? "bg-emerald-600" : "bg-emerald-500/60"
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
