// TODO (TV3): Lịch sử đặt sân cá nhân (GET /api/bookings/me) + Hủy lịch (Optimistic Update)
export default function MyBookingsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold">Lịch đặt sân của tôi</h1>
      <p className="mt-2 text-sm text-slate-500">Phụ trách: <strong>TV3</strong>.</p>
    </div>
  );
}
