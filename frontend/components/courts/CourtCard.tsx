import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { CatalogCourt } from "@/lib/catalog";
import { courtStatusLabels, favoriteCourtSnapshot, formatCourtPrice, surfaceLabels } from "@/lib/court-search";
import CourtPhoto from "./CourtPhoto";
import FavoriteButton from "./FavoriteButton";

export default function CourtCard({ court }: { court: CatalogCourt }) {
  const facility = court.facilityId;
  const maintenance = court.status === "MAINTENANCE";
  const cover = court.images[0] || facility.coverImage;

  return (
    <article className="group relative min-w-0 rounded-2xl border border-border bg-card shadow-sm transition hover:border-emerald-300 hover:shadow-md">
      <Link href={"/courts/" + encodeURIComponent(court.slug)} className="block h-full overflow-hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
        <div className="relative aspect-[1.65] overflow-hidden bg-green-100 dark:bg-green-950/70">
          <CourtPhoto src={cover} alt="" sizes="(min-width: 1280px) 300px, (min-width: 640px) 50vw, 100vw" />
          <span className={"absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-xs font-bold shadow-sm " + (maintenance ? "bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200" : "bg-card text-green-900 dark:text-green-200")}>
            {courtStatusLabels[court.status]}
          </span>
        </div>
        <div className="flex flex-col gap-1.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg leading-tight font-bold tracking-tight text-foreground group-hover:text-green-800 dark:group-hover:text-green-300">{court.name}</h3>
            <ArrowUpRight className="size-4 shrink-0 text-green-800 dark:text-green-300" aria-hidden="true" />
          </div>
          <p className="line-clamp-1 text-sm text-muted-foreground">{facility.name}</p>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" /> {facility.district}</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-foreground">{surfaceLabels[court.surfaceType]}</span>
            <p className="text-sm font-bold text-green-900 dark:text-green-200">
              {formatCourtPrice(court.pricePerHour)} <span className="font-normal text-muted-foreground">/ giờ</span>
            </p>
          </div>
        </div>
      </Link>
      <div className="absolute top-3 right-3"><FavoriteButton court={favoriteCourtSnapshot(court, cover)} /></div>
    </article>
  );
}
