import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import QueryProvider from "@/providers/QueryProvider";
import ThemeProvider from "@/components/layout/ThemeProvider";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import AiBookingAssistant from "@/components/booking/AiBookingAssistant";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "BooBad — Đặt lịch Sân Cầu Lông Trực Tuyến",
    template: "%s | BooBad",
  },
  description:
    "BooBad giúp bạn tìm kiếm cụm sân cầu lông, xem khung giờ trống theo thời gian thực và đặt lịch nhanh chóng với bảng giá minh bạch.",
};

const themeInitScript = `
  try {
    var raw = localStorage.getItem('badminton-theme-storage');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.state && parsed.state.theme === 'dark') {
        document.documentElement.classList.add('dark');
      }
    }
  } catch (e) {}
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#fafdfb] text-slate-900 dark:bg-[#08110c] dark:text-slate-100">
        <QueryProvider>
          <ThemeProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <AiBookingAssistant />
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
