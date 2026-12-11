import type { MetadataRoute } from "next";
import { getPublicCourtSlugs, siteUrl } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const courts = await getPublicCourtSlugs();
  const paths = ["/", "/courts", ...courts.map((slug) => "/courts/" + encodeURIComponent(slug))];
  return paths.map((path) => ({ url: siteUrl(path).href }));
}
