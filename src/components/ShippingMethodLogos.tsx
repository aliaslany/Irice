"use client";

import type { ShippingMethodCode } from "../modules/shipping/zones";

export function ShippingMethodLogo({
  method,
  className = "h-9 w-9",
}: {
  method: ShippingMethodCode;
  className?: string;
}) {
  switch (method) {
    case "post":
      // Official Iran Post (شرکت ملی پست جمهوری اسلامی ایران) Emblem
      return (
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#FFD100] p-1 shadow-xs border border-[#E5BC00] ${className}`}
          title="شرکت ملی پست جمهوری اسلامی ایران"
        >
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            {/* Dark Blue Circular Shield */}
            <circle cx="50" cy="50" r="44" fill="#0A2C5C" />
            {/* Golden Postal Messenger Bird (Official Iran Post Symbol) */}
            {/* Sweeping Upper Wing */}
            <path
              d="M32 62 C34 46 44 32 68 22 C62 30 58 40 60 52 C54 44 46 42 40 45 C35 48 33 54 32 62 Z"
              fill="#FFD100"
            />
            {/* Lower Wing & Tail Feathers */}
            <path
              d="M26 68 C32 66 38 62 44 54 C38 56 32 58 26 68 Z"
              fill="#FFD100"
            />
            {/* White Mail / Beak Accent */}
            <path
              d="M68 22 C72 20 76 22 78 26 C75 26 71 25 68 22 Z"
              fill="#FFFFFF"
            />
            <path
              d="M48 42 L62 36 L56 50 Z"
              fill="#FFFFFF"
            />
            {/* Official Persian Wordmark "پست" */}
            <text
              x="50"
              y="84"
              textAnchor="middle"
              fill="#FFD100"
              fontSize="21"
              fontWeight="900"
              fontFamily="Tahoma, sans-serif"
            >
              پُست
            </text>
          </svg>
        </div>
      );

    case "tipax":
      // Official Tipax (تیپاکس) Brand Identity
      return (
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#E30613] p-1 shadow-xs border border-[#C20410] ${className}`}
          title="تیپاکس (سرویس ارسال سریع)"
        >
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            {/* Dynamic speed background accent */}
            <rect width="100" height="100" rx="14" fill="#E30613" />
            {/* White Speed Arrow / Chevron */}
            <path
              d="M18 24 L34 24 L48 38 L32 38 Z"
              fill="#FFFFFF"
              opacity="0.9"
            />
            <path
              d="M38 24 L54 24 L68 38 L52 38 Z"
              fill="#FFFFFF"
              opacity="0.4"
            />
            {/* Stylized Official Tipax Persian Wordmark «تیپاکس» */}
            <g fill="#FFFFFF">
              {/* Slanted Persian typography for تیپاکس */}
              <text
                x="50"
                y="68"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="27"
                fontWeight="900"
                fontStyle="italic"
                fontFamily="'Vazirmatn', Tahoma, sans-serif"
                letterSpacing="-1"
              >
                تیپاکس
              </text>
            </g>
            {/* Fast Courier Dot */}
            <circle cx="78" cy="30" r="4.5" fill="#FFFFFF" />
          </svg>
        </div>
      );

    case "courier":
      // Urban Express Courier / پیک سریع
      return (
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#00897B] p-1 shadow-xs border border-[#00796B] ${className}`}
          title="ارسال با پیک موتوری"
        >
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="50" cy="50" r="44" fill="#00897B" />
            <circle cx="34" cy="66" r="11" stroke="#FFFFFF" strokeWidth="5" fill="#00897B" />
            <circle cx="70" cy="66" r="11" stroke="#FFFFFF" strokeWidth="5" fill="#00897B" />
            <path d="M34 66 H52 L62 48 H44 Z" fill="#FFFFFF" />
            <rect x="24" y="34" width="20" height="20" rx="4" fill="#FFD54F" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M60 48 L68 34 H76" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </div>
      );

    case "freight":
      // Intercity Freight Terminal / باربری بین‌شهری
      return (
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#1565C0] p-1 shadow-xs border border-[#0D47A1] ${className}`}
          title="ارسال با باربری بین‌شهری"
        >
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="50" cy="50" r="44" fill="#1565C0" />
            <path
              d="M24 38 H64 V68 H24 Z"
              fill="#FFFFFF"
            />
            <path
              d="M64 48 H76 L82 56 V68 H64 Z"
              fill="#90CAF9"
            />
            <circle cx="38" cy="68" r="9" fill="#1565C0" stroke="#FFFFFF" strokeWidth="4" />
            <circle cx="72" cy="68" r="9" fill="#1565C0" stroke="#FFFFFF" strokeWidth="4" />
            <rect x="68" y="52" width="7" height="6" fill="#1565C0" />
          </svg>
        </div>
      );

    case "in_person":
    default:
      // In-person Warehouse Depot Pickup / تحویل حضوری
      return (
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#2E7D32] p-1 shadow-xs border border-[#1B5E20] ${className}`}
          title="تحویل حضوری از انبار مرکزی"
        >
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="50" cy="50" r="44" fill="#2E7D32" />
            <path
              d="M24 46 L50 26 L76 46 V74 H24 Z"
              fill="#FFFFFF"
            />
            <rect x="42" y="54" width="16" height="20" rx="2" fill="#81C784" />
            <circle cx="50" cy="40" r="5" fill="#2E7D32" />
          </svg>
        </div>
      );
  }
}
