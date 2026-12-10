import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";

export default function CourtNotFound() {
  return (
    <section className="mx-auto grid max-w-2xl justify-items-center px-6 py-20 text-center">
      <Search className="mb-4 size-8 text-green-800 dark:text-green-300" aria-hidden="true" />
      <h1 className="text-3xl font-extrabold tracking-tight">Không tìm thấy sân</h1>
      <p className="mt-3 text-muted-foreground">Sân có thể đã đổi địa chỉ hoặc không còn hiển thị.</p>
      <Link href="/courts" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-900">
        <ArrowLeft className="size-4" aria-hidden="true" /> Về danh sách sân
      </Link>
    </section>
  );
}
