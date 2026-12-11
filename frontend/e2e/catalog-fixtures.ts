import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { ACCESS_TOKEN_COOKIE } from "../lib/authCookie";
import type { Court, Facility, User } from "../types";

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

type CourtFixture = Pick<Court, "name" | "slug" | "surfaceType" | "pricePerHour">;

export async function seedCatalogCourts(
  request: APIRequestContext,
  input: Pick<Facility, "name" | "slug" | "district">,
  courts: CourtFixture[],
) {
  const { accessToken } = await getCatalogAdmin(request);
  const headers = { Authorization: `Bearer ${accessToken}` };
  const facilityResponse = await request.post(catalogApi + "/facilities", {
    headers,
    data: { ...input, address: "16 Đường số 1" },
  });
  await expect(facilityResponse).toBeOK();
  const { data: facility } = await facilityResponse.json() as { data: Facility };

  const createdCourts: Court[] = [];
  for (const court of courts) {
    const response = await request.post(catalogApi + "/courts", {
      headers,
      data: { ...court, peakPricePerHour: court.pricePerHour + 20000, facilityId: facility._id },
    });
    await expect(response).toBeOK();
    const { data } = await response.json() as { data: Court };
    createdCourts.push(data);
  }

  return { facility, courts: createdCourts, headers };
}
