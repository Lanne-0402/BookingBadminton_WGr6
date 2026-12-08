import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import BrandLogo from "@/components/layout/BrandLogo";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-green-100 bg-gradient-to-b from-white to-green-50/70 dark:border-green-950/80 dark:from-[#0b1610] dark:to-[#08110c]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Cột 1: Thương hiệu */}
          <div className="space-y-3">
            <BrandLogo size="sm" />
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Nền tảng đặt lịch sân cầu lông trực tuyến giúp bạn xem giờ trống tức thì, so sánh
              bảng giá minh bạch và giữ sân chỉ trong vài chạm.
            </p>
          </div>

          {/* Cột 2: Khám phá */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Khám phá
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link href="/courts" className="hover:text-green-600 dark:hover:text-green-400 transition">
                  Danh sách sân cầu lông
                </Link>
              </li>
              <li>
                <Link href="/my-bookings" className="hover:text-green-600 dark:hover:text-green-400 transition">
                  Lịch đặt của tôi
                </Link>
              </li>
              <li>
                <Link href="/favorites" className="hover:text-green-600 dark:hover:text-green-400 transition">
                  Sân yêu thích
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-green-600 dark:hover:text-green-400 transition">
                  Tài khoản cá nhân
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 3: Hỗ trợ & Quy định */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Chính sách & Hỗ trợ
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>Hủy lịch miễn phí trước giờ chơi 2 giờ</li>
              <li>Khung giờ cao điểm: 17:00 – 21:00</li>
              <li>Giảm 10% tiền sân khi đặt từ 2 giờ</li>
              <li>Hỗ trợ thuê vợt & mua cầu tại sân</li>
            </ul>
          </div>

          {/* Cột 4: Liên hệ */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Liên hệ
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                <span>1900 6868 (06:00 – 22:00)</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                <span>support@boobad.vn</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                <span>TP. Thủ Đức & TP. Hồ Chí Minh</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-green-100 pt-6 text-xs text-slate-500 dark:border-green-950/80 dark:text-slate-400 sm:flex-row">
          <p>© 2026 BooBad. Bảo lưu mọi quyền.</p>
          <p>Đặt sân thông minh · Kết nối cộng đồng cầu lông</p>
        </div>
      </div>
    </footer>
  );
}
