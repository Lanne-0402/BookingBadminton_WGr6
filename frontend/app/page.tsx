import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, MapPin, Search } from "lucide-react";
import CourtPhoto from "@/components/courts/CourtPhoto";
import { getFacilities } from "@/lib/catalog";
import { courtsHref } from "@/lib/court-search";

export const revalidate = 300;

const steps = [
  { icon: Search, title: "Tìm sân", text: "Lọc theo khu vực, mặt sân và mức giá phù hợp." },
  { icon: CalendarDays, title: "Chọn khung giờ", text: "Mở chi tiết sân để xem giờ mở cửa và giá từng khung giờ." },
  { icon: Check, title: "Xác nhận lịch", text: "Kiểm tra thông tin trước khi xác nhận lịch đặt sân." },
];

export default async function HomePage() {
  const facilities = await getFacilities().catch(() => null);
  const featured = (facilities ?? [])
    .filter(({ courtCount }) => courtCount > 0)
    .sort((a, b) => b.courtCount - a.courtCount || a.name.localeCompare(b.name, "vi"))
    .slice(0, 3);
  const districts = [...new Set(facilities?.map(({ district }) => district))].slice(0, 4);

  return (
    <div className="bg-[#f7f9f6] font-sans text-slate-950">
      <section className="relative isolate overflow-hidden bg-[#092c24] text-white">
        <div className="absolute inset-y-0 right-0 w-full md:w-[66%]">
          <Image src="/images/badminton-hero.webp" alt="" fill preload sizes="(min-width: 768px) 66vw, 100vw" className="object-cover object-[65%_45%]" />
          <div className="absolute inset-0 bg-[#092c24]/75 md:bg-transparent md:bg-linear-to-r md:from-[#092c24] md:via-[#092c24]/25 md:via-45% md:to-transparent" />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-[5.5rem]">
          <h1 className="max-w-2xl text-[clamp(2.55rem,6vw,4.9rem)] leading-[1.07] font-extrabold tracking-[-0.065em]">
            Tìm sân cầu lông
            <span className="block text-[#c5f487]">hợp với bạn</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-emerald-50/85 sm:text-lg">
            Khám phá sân gần bạn, so sánh giá và chọn nơi chơi cho buổi cầu tiếp theo.
          </p>
          <Form action="/courts" className="mt-7 flex max-w-xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-xl shadow-black/20 min-[430px]:flex-row">
            <label className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-slate-700 focus-within:ring-2 focus-within:ring-emerald-700">
              <Search className="size-5 shrink-0 text-emerald-800" aria-hidden="true" />
              <span className="sr-only">Tên sân cần tìm</span>
              <input name="q" type="search" autoComplete="off" placeholder="Nhập tên sân, ví dụ Sân A1" className="min-h-11 w-full min-w-0 bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-500 sm:text-base" />
            </label>
            <button type="submit" className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#caf58f] px-5 py-2.5 text-sm font-bold whitespace-nowrap text-[#143326] transition hover:bg-[#b8ec76] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
              Tìm sân <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </Form>
          {districts.length > 0 && (
            <div className="mt-5 flex max-w-xl flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-medium text-emerald-50/80">Theo khu vực</span>
              {districts.map((district) => (
                <Link key={district} href={courtsHref(new URLSearchParams({ district }))} className="rounded-full border border-white/30 bg-[#092c24]/50 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-[#caf58f] hover:text-[#caf58f]">
                  {district}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="featured-facilities" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="featured-facilities" className="text-2xl font-extrabold tracking-tight sm:text-4xl">Cụm sân nổi bật</h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">Xem các cụm sân có nhiều lựa chọn trong khu vực.</p>
          </div>
          <Link href="/courts" className="inline-flex min-h-9 items-center gap-2 rounded-lg text-sm font-bold text-emerald-900 transition hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">
            Xem tất cả sân <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {featured.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {featured.map((facility) => (
              <Link key={facility._id} href={courtsHref(new URLSearchParams({ facilityId: facility._id }))} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-emerald-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                <div className="relative aspect-[1.9] overflow-hidden bg-emerald-100">
                  <CourtPhoto src={facility.coverImage} alt="" sizes="(min-width: 1024px) 390px, (min-width: 640px) 50vw, 100vw" />
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg leading-tight font-bold tracking-tight group-hover:text-emerald-800">{facility.name}</h3>
                    <ArrowUpRight className="size-5 shrink-0 text-emerald-800" aria-hidden="true" />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1"><MapPin className="size-4 text-emerald-700" aria-hidden="true" /> {facility.district}</span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">{facility.courtCount} sân</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-600">
            {facilities ? "Chưa có cụm sân nào hiển thị." : "Tạm thời chưa thể tải các cụm sân."}
          </p>
        )}
      </section>

      <section aria-labelledby="booking-steps" className="border-t border-emerald-950/10 bg-[#eef5ef]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-8">
          <h2 id="booking-steps" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Cách đặt sân</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3 md:gap-6">
            {steps.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4 rounded-2xl border border-emerald-950/10 bg-white p-5">
                <span className="rounded-xl bg-[#e4f1db] p-2.5 text-emerald-900"><Icon className="size-5" aria-hidden="true" /></span>
                <div><h3 className="font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
