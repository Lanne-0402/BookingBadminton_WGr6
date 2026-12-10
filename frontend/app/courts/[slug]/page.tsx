import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronRight, Clock, Layers, MapPin } from "lucide-react";
import BookingWidget from "@/components/booking/BookingWidget";
import CourtGallery from "@/components/courts/CourtGallery";
import FavoriteButton from "@/components/courts/FavoriteButton";
import { getCourt, siteUrl } from "@/lib/catalog";
import { catalogImageUrl, courtStatusLabels, favoriteCourtSnapshot, formatCourtPrice, surfaceLabels } from "@/lib/court-search";

export const revalidate = 300;

type CourtDetailProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: CourtDetailProps): Promise<Metadata> {
  const court = await getCourt((await params).slug);
  if (!court) notFound();

  const facility = court.facilityId;
  const title = court.name + " · " + facility.name;
  const description = [
    court.name + " tại " + facility.district + ".",
    surfaceLabels[court.surfaceType] + ", giá giờ thường " + formatCourtPrice(court.pricePerHour) + "/giờ.",
    "Xem địa chỉ, giờ mở cửa và tiện ích trên ShuttleBook.",
  ].join(" ");
  const url = siteUrl("/courts/" + encodeURIComponent(court.slug));
  const photo = [...court.images, facility.coverImage].map(catalogImageUrl).find(Boolean);
  const image = photo || siteUrl("/images/badminton-hero.webp");

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "vi_VN",
      siteName: "ShuttleBook",
      title,
      description,
      url,
      images: [{ url: image, alt: photo ? court.name : "Sân cầu lông trong nhà" }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function CourtDetailPage({ params }: CourtDetailProps) {
  const court = await getCourt((await params).slug);
  if (!court) notFound();

  const facility = court.facilityId;
  const courtImages = court.images.map(catalogImageUrl).filter((src): src is string => Boolean(src));
  const coverImage = catalogImageUrl(facility.coverImage);
  const photos = [...new Set(courtImages.length > 0 ? courtImages : coverImage ? [coverImage] : [])];
  const maintenance = court.status === "MAINTENANCE";

  return (
    <div className="bg-background font-sans text-foreground">
      <header className="border-b border-green-100 dark:border-green-950 bg-green-50 dark:bg-green-950/50">
        <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
          <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-1.5 text-sm text-green-900 dark:text-green-200 sm:gap-2">
            <Link href="/" className="font-semibold hover:underline">Trang chủ</Link>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            <Link href="/courts" className="font-semibold hover:underline">Danh sách sân</Link>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            <span aria-current="page">{court.name}</span>
          </nav>
          <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">{court.name}</h1>
              <p className="mt-2 text-base font-semibold text-foreground sm:text-lg">{facility.name}</p>
              <p className="mt-2 flex items-start gap-1.5 text-sm leading-relaxed text-muted-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0 text-green-800 dark:text-green-300" aria-hidden="true" /> {facility.address}
              </p>
            </div>
            <FavoriteButton showLabel court={favoriteCourtSnapshot(court, photos[0])} />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-7 px-4 pt-7 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-8 xl:gap-9">
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <CourtGallery images={photos} courtName={court.name} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-border bg-card px-4 py-4 text-sm text-foreground sm:px-5">
            <span className={"rounded-full px-2.5 py-1 font-semibold " + (maintenance ? "bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200" : "bg-green-100 dark:bg-green-950/70 text-green-950 dark:text-green-100")}>{courtStatusLabels[court.status]}</span>
            <span className="inline-flex items-center gap-2"><Layers className="size-4 text-green-800 dark:text-green-300" aria-hidden="true" />{surfaceLabels[court.surfaceType]}</span>
            <span className="inline-flex items-center gap-2"><Clock className="size-4 text-green-800 dark:text-green-300" aria-hidden="true" />{facility.openTime} – {facility.closeTime}</span>
          </div>
        </div>
        <aside className="self-start lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <BookingWidget
            courtId={court._id}
            courtName={court.name}
            pricePerHour={court.pricePerHour}
            peakPricePerHour={court.peakPricePerHour}
            openTime={facility.openTime}
            closeTime={facility.closeTime}
            status={court.status}
          />
        </aside>
        {(court.description || facility.amenities.length > 0) && (
          <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-2">
            {court.description && (
              <section aria-labelledby="court-description" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                <h2 id="court-description" className="text-xl font-extrabold tracking-tight">Thông tin sân</h2>
                <p className="mt-3 leading-relaxed whitespace-pre-line text-foreground">{court.description}</p>
              </section>
            )}
            {facility.amenities.length > 0 && (
              <section aria-labelledby="facility-amenities" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                <h2 id="facility-amenities" className="text-xl font-extrabold tracking-tight">Tiện ích tại cơ sở</h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {[...new Set(facility.amenities)].map((amenity) => (
                    <li key={amenity} className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-950/45 px-3 py-2 text-sm font-medium text-green-950 dark:text-green-100">
                      <Check className="size-4 shrink-0 text-green-800 dark:text-green-300" aria-hidden="true" /> {amenity}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
