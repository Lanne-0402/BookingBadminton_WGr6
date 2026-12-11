import { test, expect, type Page } from "@playwright/test";
import { ACCESS_TOKEN_COOKIE } from "../lib/authCookie";

const API_BASE = "http://localhost:5055/api";

interface SeedSession {
  user: {
    _id: string;
    name: string;
    email: string;
    phone: string;
    role: "USER" | "ADMIN";
  };
  accessToken: string;
}

interface SeedTokensResponse {
  data: {
    demoCourtId: string;
    admin: SeedSession;
    user: SeedSession;
  };
}

function futureVnDate(daysAhead: number): string {
  const vnNow = Date.now() + 7 * 60 * 60 * 1000;
  const dt = new Date(vnNow + daysAhead * 24 * 60 * 60 * 1000);
  return dt.toISOString().slice(0, 10);
}

async function fetchSeedTokens(page: Page): Promise<SeedTokensResponse["data"]> {
  const res = await page.request.get(`${API_BASE}/e2e/seed-tokens`);
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as SeedTokensResponse;
  return body.data;
}

async function injectAuth(page: Page, session: SeedSession, baseURL: string | undefined) {
  if (!baseURL) throw new Error("An application URL is required for the booking tests");
  await page.context().addCookies([{ name: ACCESS_TOKEN_COOKIE, value: session.accessToken, url: baseURL }]);
  await page.addInitScript((s: SeedSession) => {
    window.localStorage.setItem("accessToken", s.accessToken);
    window.localStorage.setItem(
      "badminton-auth-storage",
      JSON.stringify({ state: s, version: 0 })
    );
  }, session);
}

test.describe.serial("TV3 Booking, VietQR Payment, Cancel & Admin Stats E2E", () => {
  test("Flow 1: User holds 2 peak slots for 5m, creates booking, and pays via VietQR Server Action", async ({
    page, baseURL,
  }) => {
    const tokens = await fetchSeedTokens(page);
    await injectAuth(page, tokens.user, baseURL);

    const targetDate = futureVnDate(4);
    await Promise.all([
      page.waitForResponse((response) => response.url().includes("/slots?date=") && response.ok()),
      page.goto("/courts/san-1-e2e"),
    ]);

    const dateInput = page.getByTestId("booking-date-input");
    await Promise.all([
      page.waitForResponse((response) => response.url().includes(`/slots?date=${targetDate}`) && response.ok()),
      dateInput.fill(targetDate),
    ]);

    await page.getByTestId("slot-btn-17:00").click();
    await page.getByTestId("slot-btn-18:00").click();

    await expect(page.getByTestId("booking-total-price")).toContainText("216.000đ");

    await page.getByTestId("hold-slot-btn").click();
    await expect(page.getByTestId("hold-countdown")).toBeVisible();

    await page.getByTestId("customer-name-input").fill("Trần Minh Khôi");
    await page.getByTestId("customer-phone-input").fill("0912345678");
    await page.getByTestId("booking-submit-btn").click();

    const successCard = page.getByTestId("booking-success-card");
    await expect(successCard).toBeVisible();
    await expect(successCard).toContainText("BDM-");

    await page.getByTestId("open-vietqr-btn").click();
    await page.getByTestId("vietqr-confirm-btn").click();
    await expect(successCard).toContainText("Đã thanh toán");
  });

  test("Flow 2: User cancels an upcoming booking via Server Action with Optimistic Update", async ({
    page, baseURL,
  }) => {
    const tokens = await fetchSeedTokens(page);
    const targetDate = futureVnDate(5);

    const created = await page.request.post(`${API_BASE}/bookings`, {
      headers: { Authorization: `Bearer ${tokens.user.accessToken}` },
      data: {
        courtId: tokens.demoCourtId,
        date: targetDate,
        startTime: "09:00",
        endTime: "10:00",
        customerName: "Người chơi E2E",
        customerPhone: "0912345678",
      },
    });
    expect(created.status()).toBe(201);

    await injectAuth(page, tokens.user, baseURL);
    await page.goto("/my-bookings");

    const firstCard = page.getByTestId("my-booking-card").first();
    await expect(firstCard).toBeVisible();
    await firstCard.getByTestId("cancel-booking-btn").click();
    await page.getByTestId("cancel-reason-input").fill("Đổi lịch công tác");
    await page.getByTestId("confirm-cancel-btn").click();

    await expect(page.getByText("Đã hủy").first()).toBeVisible();
  });

  test("Flow 3: Admin approves & completes booking via Server Action and sees live Recharts stats", async ({
    page, baseURL,
  }) => {
    const tokens = await fetchSeedTokens(page);
    const targetDate = futureVnDate(6);

    const created = await page.request.post(`${API_BASE}/bookings`, {
      headers: { Authorization: `Bearer ${tokens.user.accessToken}` },
      data: {
        courtId: tokens.demoCourtId,
        date: targetDate,
        startTime: "10:00",
        endTime: "12:00",
        customerName: "Phạm Anh Tuấn",
        customerPhone: "0988777666",
      },
    });
    expect(created.status()).toBe(201);
    const { data: booking } = (await created.json()) as { data: { bookingCode: string } };

    await injectAuth(page, tokens.admin, baseURL);
    await page.goto("/admin/bookings");

    await page.getByTestId("admin-search-input").fill(booking.bookingCode);
    const row = page.getByTestId("admin-booking-row").first();
    await expect(row).toContainText(booking.bookingCode);

    await row.getByTestId("admin-confirm-btn").click();
    await expect(row.getByTestId("admin-complete-btn")).toBeVisible();

    await row.getByTestId("admin-complete-btn").click();
    await expect(row).toContainText("Hoàn thành");

    await page.goto("/admin/stats");
    const revenueCard = page.getByTestId("stats-total-revenue");
    await expect(revenueCard).toBeVisible();
    const revenueValue = Number(await revenueCard.getAttribute("data-value"));
    expect(revenueValue).toBeGreaterThan(0);
    await expect(page.getByTestId("stats-today-occupancy")).toBeVisible();
    await expect(page.getByTestId("stats-revenue-chart")).toBeVisible();
  });
});
