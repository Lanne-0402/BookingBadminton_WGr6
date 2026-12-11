import { expect, test, type APIRequestContext } from "@playwright/test";
import { catalogApi, seedCatalogCourts } from "./catalog-fixtures";

async function sitemapLocations(request: APIRequestContext) {
  const response = await request.get("/sitemap.xml");
  await expect(response).toBeOK();
  expect(response.headers()["content-type"]).toContain("xml");
  return Array.from((await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url);
}

test("lists every public court across API pages and removes hidden courts", async ({ request, baseURL }) => {
  const fixtures = Array.from({ length: 51 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      name: `Sân sitemap TV2 ${number}`,
      slug: `san-sitemap-tv2-${number}`,
      surfaceType: "THAM_PVC" as const,
      pricePerHour: 80000,
    };
  });
  const { courts, headers } = await seedCatalogCourts(request, {
    name: "Cơ sở sitemap TV2", slug: "co-so-sitemap-tv2", district: "Quận 7",
  }, fixtures);
  const courtUrls = courts.map(({ slug }) => new URL(`/courts/${slug}`, baseURL).href);
  const publicPages = [new URL("/", baseURL).href, new URL("/courts", baseURL).href];
  const beforeHide = await sitemapLocations(request);
  expect(beforeHide).toEqual(expect.arrayContaining([...publicPages, ...courtUrls]));
  expect(new Set(beforeHide).size).toBe(beforeHide.length);
  expect(beforeHide.every((url) => new URL(url).origin === new URL("/", baseURL).origin)).toBe(true);

  const hidden = courts.at(-1)!;
  const response = await request.delete(`${catalogApi}/courts/${hidden._id}`, { headers });
  await expect(response).toBeOK();

  const afterHide = await sitemapLocations(request);
  expect(afterHide).toHaveLength(beforeHide.length - 1);
  expect(afterHide).not.toContain(courtUrls.at(-1));
  expect(afterHide).toEqual(expect.arrayContaining([...publicPages, ...courtUrls.slice(0, -1)]));
});
