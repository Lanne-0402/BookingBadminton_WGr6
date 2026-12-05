import BookingWidget from "@/components/booking/BookingWidget";

// TODO (TV2): Fetch chi tiết sân theo slug (ISR + generateMetadata SEO), hiển thị ảnh, tiện ích,
// và truyền dữ liệu thật từ API vào <BookingWidget /> của TV3.
export default async function CourtDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-3 lg:px-8">
      <div className="lg:col-span-2">
        <h1 className="text-2xl font-bold">Chi tiết sân: {slug}</h1>
        <p className="mt-2 text-sm text-slate-500">
          Trang chi tiết sân chuẩn SEO — Phụ trách: <strong>TV2</strong>.
        </p>
      </div>
      <div>
        <BookingWidget
          courtId="demo-court-id"
          courtName={`Sân mẫu (${slug})`}
          pricePerHour={80000}
          peakPricePerHour={120000}
          openTime="05:00"
          closeTime="23:00"
          status="ACTIVE"
        />
      </div>
    </div>
  );
}
