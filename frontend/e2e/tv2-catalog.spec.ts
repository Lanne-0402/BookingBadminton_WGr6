import { expect, test } from "@playwright/test";
import { seedCatalogCourts } from "./catalog-fixtures";

const keyword = "san tv2 tim kiem";
const district = "Quận 7";
const facility = "Cơ sở TV2 tìm kiếm";

test("searches from home, keeps filters while paging and opens the matching court", async ({ page, request, baseURL }) => {
  const courts = Array.from({ length: 10 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      name: `Sân TV2 tìm kiếm ${number}`,
      slug: `san-tv2-tim-kiem-${number}`,
      surfaceType: "THAM_PVC" as const,
      pricePerHour: 80000,
    };
  });
  await seedCatalogCourts(request, { name: facility, slug: "co-so-tv2-tim-kiem", district }, [
    ...courts,
    { name: "Sân TV2 tìm kiếm 00 sàn gỗ", slug: "san-tv2-tim-kiem-go", surfaceType: "SAN_GO", pricePerHour: 80000 },
    { name: "Sân TV2 tìm kiếm 00 giá thấp", slug: "san-tv2-tim-kiem-gia-thap", surfaceType: "THAM_PVC", pricePerHour: 40000 },
  ]);
  await page.goto("/");
  await page.getByPlaceholder("Tìm tên sân, cụm sân...").fill(keyword);
  await page.getByLabel("Chọn khu vực").selectOption(district);
  await page.getByRole("button", { name: "Tìm sân trống" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/courts" &&
    url.searchParams.get("q") === keyword && url.searchParams.get("district") === district);
  await expect(page.getByRole("heading", { name: "Sân TV2 tìm kiếm 00 sàn gỗ", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sân TV2 tìm kiếm 00 giá thấp", exact: true })).toBeVisible();

  await page.getByLabel("Mặt sân").selectOption("THAM_PVC");
  await page.getByLabel("Giá tối thiểu").fill("70000");
  await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page.getByRole("heading", { name: "Sân TV2 tìm kiếm 09", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Sân TV2 tìm kiếm 00/ })).toHaveCount(0);

  const pages = page.getByRole("navigation", { name: "Phân trang danh sách sân" });
  await pages.getByRole("link", { name: "Trang sau" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/courts" &&
    url.searchParams.get("page") === "2" && url.searchParams.get("q") === keyword &&
    url.searchParams.get("district") === district && url.searchParams.get("surfaceType") === "THAM_PVC" &&
    url.searchParams.get("minPrice") === "70000");

  const courtName = "Sân TV2 tìm kiếm 10";
  const detailPath = "/courts/san-tv2-tim-kiem-10";
  const courtLink = page.getByRole("link", { name: new RegExp(courtName) });
  await expect(courtLink).toHaveAttribute("href", detailPath);
  await courtLink.getByRole("heading", { name: courtName }).click();
  const detailUrl = new URL(detailPath, baseURL).href;
  await expect(page).toHaveURL(detailUrl, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: courtName, level: 1 })).toBeVisible();
  await expect(page.getByText(facility, { exact: true })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", detailUrl);
});

test("returns to the first page with the search intact when a page is out of range", async ({ page }) => {
  const query = new URLSearchParams({ q: "san 1", district: "Quận 11", page: "99" });
  await page.goto(`/courts?${query}`);
  await expect(page.getByRole("heading", { name: "Trang này không có sân" })).toBeVisible();
  await page.getByRole("link", { name: "Về trang 1" }).click();

  await expect(page).toHaveURL((url) => url.pathname === "/courts" && !url.searchParams.has("page") &&
    url.searchParams.get("q") === "san 1" && url.searchParams.get("district") === "Quận 11");
  await expect(page.getByRole("heading", { name: "Sân 1 - Thảm PVC", exact: true })).toBeVisible();
});
