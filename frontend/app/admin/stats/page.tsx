"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  RefreshCw,
} from "lucide-react";
import { getApiErrorMessage, getStatsOverview } from "@/lib/bookingApi";
import { useAuthStore } from "@/store/useAuthStore";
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
import { NumberTicker } from "@/components/ui/number-ticker";
import { cn } from "@/lib/utils";

const revenueChartConfig = {
  revenue: {
    label: "Doanh thu",
    color: "#15803d",
  },
} satisfies ChartConfig;

function formatShortDay(ymd: string): string {
  const parts = ymd.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : ymd;
}

function formatAxisVnd(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return `${val}`;
}

export default function AdminStatsPage() {
  const user = useAuthStore((s) => s.user);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["stats-overview", user?._id ?? "guest"],
    queryFn: getStatsOverview,
    enabled: Boolean(user?._id),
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

  const highlightDate = useMemo(() => {
    if (last7ChartData.length === 0) return "";
    let best = last7ChartData[last7ChartData.length - 1];
    for (const row of last7ChartData) {
      if (row.revenue > best.revenue) best = row;
    }
    return best.revenue > 0 ? best.date : last7ChartData[last7ChartData.length - 1].date;
  }, [last7ChartData]);

  const maxCourtRevenue = useMemo(
    () => Math.max(1, ...(data?.topCourts ?? []).map((c) => c.revenue)),
    [data?.topCourts]
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-36" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-44 rounded-xl lg:col-span-5" />
          <Skeleton className="h-44 rounded-xl lg:col-span-4" />
          <Skeleton className="h-44 rounded-xl lg:col-span-3" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-xl lg:col-span-8" />
          <Skeleton className="h-80 rounded-xl lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="size-4" strokeWidth={1.5} />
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
  const occupancyPct = Math.min(100, Math.max(0, data.today.occupancyRate));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-foreground">
            Tổng quan vận hành và doanh thu
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ngày {formatDateVN(data.today.date)} · Tính từ đơn đã xác nhận và hoàn thành
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-2 px-3 text-xs font-medium"
            onClick={() => {
              exportStatsToExcelCsv(data);
              toast.success("Đã xuất báo cáo doanh thu CSV/Excel");
            }}
          >
            <Download className="size-4 text-muted-foreground" strokeWidth={1.5} />
            Xuất báo cáo
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 gap-2 px-3 text-xs font-medium text-muted-foreground"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={cn("size-4", isFetching && "animate-spin")}
              strokeWidth={1.5}
            />
            Làm mới
          </Button>
        </div>
      </div>

      {/* Row 1: Calm neutral stat cards with clear size rhythm (5 / 4 / 3) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* 5 cols: Primary Revenue Figure */}
        <div
          className="flex flex-col justify-between rounded-xl border border-border border-t-2 border-t-emerald-600 bg-card p-6 lg:col-span-5"
          data-testid="stats-total-revenue"
          data-value={data.totalRevenue}
          aria-label={`Tổng doanh thu ${formatVnd(data.totalRevenue)}`}
        >
          <div>
            <p className="text-sm text-muted-foreground">Tổng doanh thu ghi nhận</p>
            <div className="mt-2 flex items-baseline gap-1 text-4xl font-medium tracking-[-0.02em] tabular-nums text-foreground">
              {data.totalRevenue > 0 ? (
                <>
                  <NumberTicker value={data.totalRevenue} className="text-foreground" />
                  <span className="text-2xl text-muted-foreground">đ</span>
                </>
              ) : (
                <span>0đ</span>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">
              7 ngày gần nhất đóng góp{" "}
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {formatVnd(last7Total)}
              </span>
            </p>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4 text-xs">
            <div>
              <p className="text-muted-foreground">Đã thu QR</p>
              <p className="mt-1 font-mono font-medium tabular-nums text-foreground">
                {formatVnd(paidRevenue)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Chờ thu</p>
              <p className="mt-1 font-mono font-medium tabular-nums text-foreground">
                {formatVnd(unpaidRevenue)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Hoàn tiền</p>
              <p className="mt-1 font-mono font-medium tabular-nums text-muted-foreground">
                {formatVnd(refundedAmount)}
              </p>
            </div>
          </div>
        </div>

        {/* 4 cols: Today Occupancy (single goal = clean horizontal track, no second chart) */}
        <div
          className="flex flex-col justify-between rounded-xl border border-border bg-card p-6 lg:col-span-4"
          data-testid="stats-today-occupancy"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm text-muted-foreground">Tỷ lệ lấp đầy hôm nay</p>
              <div className="mt-2 text-3xl font-medium tracking-[-0.02em] tabular-nums text-foreground">
                {data.today.occupancyRate}%
              </div>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {data.today.bookedHours}/{data.today.totalAvailableHours} giờ
            </span>
          </div>

          <div className="mt-6 space-y-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Công suất sân đang hoạt động</span>
              <span className="font-mono tabular-nums">{formatDateVN(data.today.date)}</span>
            </div>
          </div>
        </div>

        {/* 3 cols: Stacked secondary stats */}
        <div className="grid gap-4 lg:col-span-3">
          <div
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            data-testid="stats-total-bookings"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm text-muted-foreground">Tổng số đơn</span>
              <span className="text-2xl font-medium tabular-nums text-foreground">
                {data.totalBookings}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
              {(["CONFIRMED", "COMPLETED", "PENDING", "CANCELLED"] as const).map((st) => (
                <span key={st} className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span className={cn("size-1.5 shrink-0 rounded-full", BOOKING_STATUS_META[st].dotClassName)} />
                    <span className="truncate">{BOOKING_STATUS_META[st].label}</span>
                  </span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    {data.bookingsByStatus[st] ?? 0}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <Link
            href="/admin/bookings"
            className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20 hover:bg-muted/30"
          >
            <div>
              <p className="text-xs text-muted-foreground">Cần xử lý</p>
              <p className="mt-1 text-lg font-medium tabular-nums text-foreground">
                {pendingCount} đơn chờ duyệt
              </p>
            </div>
            <ArrowUpRight
              className="size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
              strokeWidth={1.5}
            />
          </Link>
        </div>
      </div>

      {/* Row 2: ONE Main Moment Chart (8 cols) + Ranked Court List (4 cols) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div
          className="rounded-xl border border-border bg-card p-6 lg:col-span-8"
          data-testid="stats-revenue-chart"
        >
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-foreground">Doanh thu 7 ngày gần nhất</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cột nổi bật đánh dấu ngày có doanh thu cao nhất trong tuần
              </p>
            </div>
            <span className="font-mono text-sm font-medium tabular-nums text-foreground">
              {formatVnd(last7Total)}
            </span>
          </div>

          <ChartContainer config={revenueChartConfig} className="h-[296px] w-full">
            <BarChart data={last7ChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border/70" />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                className="font-mono text-xs"
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(v) => formatAxisVnd(Number(v))}
                className="font-mono text-xs tabular-nums"
              />
              <ChartTooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={
                  <ChartTooltipContent
                    formatter={(value, _name, item) => (
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono font-medium tabular-nums">
                          {formatVnd(Number(value))}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item?.payload?.bookingCount ?? 0} đơn ghi nhận
                        </span>
                      </div>
                    )}
                  />
                }
              />
              <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={44}>
                {last7ChartData.map((entry) => (
                  <Cell
                    key={entry.date}
                    fill={
                      entry.date === highlightDate
                        ? "#15803d"
                        : "color-mix(in srgb, var(--foreground) 16%, transparent)"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </div>

        {/* 4 cols: Top 5 Courts Ranked List */}
        <div className="rounded-xl border border-border bg-card p-6 lg:col-span-4">
          <div className="mb-5">
            <h2 className="text-base font-medium text-foreground">Top 5 sân doanh thu cao</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Xếp hạng theo tổng doanh thu ghi nhận</p>
          </div>

          {data.topCourts.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Chưa có dữ liệu doanh thu theo sân
            </p>
          ) : (
            <div className="space-y-4">
              {data.topCourts.map((court, idx) => {
                const pct = Math.max(6, Math.round((court.revenue / maxCourtRevenue) * 100));
                return (
                  <div key={court.courtId} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <div className="flex min-w-0 items-baseline gap-2.5">
                        <span className="w-5 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{court.courtName}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {court.facilityName ? `${court.facilityName} · ` : ""}
                            {court.bookingCount} đơn
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono font-medium tabular-nums text-foreground">
                        {formatVnd(court.revenue)}
                      </span>
                    </div>
                    <div className="ml-7 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          idx === 0 ? "bg-emerald-600" : "bg-foreground/20"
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
