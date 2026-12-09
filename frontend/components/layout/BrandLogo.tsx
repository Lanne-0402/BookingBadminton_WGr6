import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  size?: "sm" | "md";
}

/**
 * Logo tối giản BooBad (BookingBadminton) với biểu tượng quả cầu lông hình học
 * và điểm nhấn xanh lá tươi sáng -> pastel.
 */
export default function BrandLogo({ href = "/", size = "md" }: BrandLogoProps) {
  const iconBox = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const textSize = size === "sm" ? "text-lg" : "text-xl";

  const content = (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`flex ${iconBox} items-center justify-center bg-gradient-to-br from-green-500 via-green-400 to-emerald-300 text-white shadow-sm shadow-green-500/20`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M7 4l4 10" />
          <path d="M12 3v11" />
          <path d="M17 4l-4 10" />
          <path d="M8.5 14h7" />
          <circle cx="12" cy="18" r="2.8" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <span className={`${textSize} font-extrabold tracking-tight text-slate-900 dark:text-white`}>
        Boo<span className="text-green-600 dark:text-green-400">Bad</span>
      </span>
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
