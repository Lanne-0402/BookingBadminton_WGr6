import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { ACCESS_TOKEN_COOKIE } from "../lib/authCookie";
import type { User } from "../types";

export const catalogApi = "http://localhost:5055/api";

type AdminSession = { user: User; accessToken: string };

export async function getCatalogAdmin(request: APIRequestContext) {
  const response = await request.get(catalogApi + "/e2e/seed-tokens");
  await expect(response).toBeOK();
  const { data } = await response.json() as { data: { admin: AdminSession } };
  return data.admin;
}

export async function signInCatalogAdmin(page: Page, baseURL: string) {
  const session = await getCatalogAdmin(page.request);
  await page.context().addCookies([{ name: ACCESS_TOKEN_COOKIE, value: session.accessToken, url: baseURL }]);
  await page.addInitScript((admin) => {
    localStorage.setItem("accessToken", admin.accessToken);
    localStorage.setItem("badminton-auth-storage", JSON.stringify({ state: admin, version: 0 }));
  }, session);
}
