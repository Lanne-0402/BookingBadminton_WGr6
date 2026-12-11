import { expect, test, type Page } from "@playwright/test";
import { catalogApi, signInCatalogAdmin } from "./catalog-fixtures";

async function rejectNextSaves(page: Page, resource: string, replies: { status: number; json: object }[]) {
  await page.route(catalogApi + resource, async (route) => {
    const reply = route.request().method() === "POST" ? replies.shift() : undefined;
    if (!reply) return route.continue();
    await route.fulfill({ ...reply, headers: { "access-control-allow-origin": new URL(page.url()).origin } });
  });
}

test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("An application URL is required for the catalog admin tests");
  await signInCatalogAdmin(page, baseURL);
});

test("shows a facility API error beside the address and keeps the rest of the form", async ({ page }) => {
  const message = "Địa chỉ cần có số nhà.";
  await rejectNextSaves(page, "/facilities", [{
    status: 422,
    json: { success: false, errors: [{ field: "address", message }] },
  }]);

  await page.goto("/admin/facilities");
  await page.getByRole("button", { name: "Thêm cơ sở" }).click();
  const dialog = page.getByRole("dialog", { name: "Thêm cơ sở" });
  const name = dialog.getByLabel("Tên cơ sở");
  const address = dialog.getByLabel("Địa chỉ");
  await name.fill("Cơ sở TV2 kiểm tra địa chỉ");
  await dialog.getByLabel("Khu vực").fill("Quận 7");
  await address.fill("Đường số 1");
  await dialog.getByRole("button", { name: "Lưu cơ sở" }).click();

  await expect(address).toHaveAccessibleDescription(message);
  await expect(address).toHaveAttribute("aria-invalid", "true");
  await expect(address).toBeFocused();
  await expect(name).toHaveValue("Cơ sở TV2 kiểm tra địa chỉ");
  await expect(dialog.getByRole("alert")).toHaveCount(0);

  await address.fill("16 Đường số 1");
  await dialog.getByRole("button", { name: "Lưu cơ sở" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Cơ sở TV2 kiểm tra địa chỉ", { exact: true })).toBeVisible();
});

test("keeps court conflicts in the alert and focuses the first invalid input on a 422", async ({ page }) => {
  const conflict = "Slug sân đã tồn tại.";
  const priceError = "Giá giờ thường cần được điều chỉnh.";
  const descriptionError = "Mô tả cần được điều chỉnh.";
  await rejectNextSaves(page, "/courts", [
    { status: 409, json: { success: false, message: conflict } },
    {
      status: 422,
      json: { success: false, errors: [
        { field: "description", message: descriptionError },
        { field: "pricePerHour", message: priceError },
      ] },
    },
  ]);

  await page.goto("/admin/courts");
  await page.getByRole("button", { name: "Thêm sân" }).click();
  const dialog = page.getByRole("dialog", { name: "Thêm sân" });
  const slug = dialog.getByLabel("Slug");
  const price = dialog.getByLabel("Giá giờ thường (₫)");
  const description = dialog.getByLabel("Mô tả");
  await dialog.getByLabel("Tên sân").fill("Sân TV2 kiểm tra giá");
  await slug.fill("san-1-e2e");
  await dialog.getByLabel("Cơ sở", { exact: true }).selectOption({ label: "CLB Cầu Lông Phú Thọ" });
  await price.fill("80000");
  await dialog.getByLabel("Giá cao điểm (₫)").fill("120000");
  await description.fill("Mô tả ban đầu");
  await dialog.getByRole("button", { name: "Lưu sân" }).click();

  await expect(dialog.getByRole("alert")).toContainText(conflict);
  await expect(slug).toHaveAttribute("aria-invalid", "false");
  await slug.fill("san-tv2-kiem-tra-gia");
  await dialog.getByRole("button", { name: "Lưu sân" }).click();

  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(price).toHaveAccessibleDescription(priceError);
  await expect(price).toBeFocused();
  await expect(description).toHaveAccessibleDescription(descriptionError);
  await expect(description).toHaveValue("Mô tả ban đầu");

  await price.fill("85000");
  await description.fill("Mô tả đã cập nhật");
  await dialog.getByRole("button", { name: "Lưu sân" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Sân TV2 kiểm tra giá", { exact: true })).toBeVisible();
});
