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
      // Official Iran Post (شرکت ملی پست جمهوری اسلامی ایران) Logo
      return (
        <div className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#FFDE00] p-1.5 shadow-xs ${className}`}>
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            {/* Iran Post Yellow Shield & Blue Geometric Bird */}
            <path
              d="M50 8 C25 8 12 25 12 45 C12 72 50 92 50 92 C50 92 88 72 88 45 C88 25 75 8 50 8 Z"
              fill="#0B2B63"
            />
            {/* Golden wings / envelope motif */}
            <path
              d="M50 20 L28 42 L50 64 L72 42 Z"
              fill="#FFDE00"
            />
            <circle cx="50" cy="42" r="8" fill="#0B2B63" />
            <path
              d="M36 50 L50 64 L64 50 L50 78 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );

    case "tipax":
      // Official Tipax (تیپاکس) Red Hexagon Wing Logo
      return (
        <div className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#E30613] p-1.5 shadow-xs ${className}`}>
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            {/* Tipax Red Hexagon Badge */}
            <polygon
              points="50,10 88,30 88,70 50,90 12,70 12,30"
              fill="#E30613"
              stroke="#FFFFFF"
              strokeWidth="4"
            />
            {/* White Winged T Graphic */}
            <path
              d="M26 32 H74 V44 H57 V74 H43 V44 H26 Z"
              fill="#FFFFFF"
            />
            <path
              d="M30 48 L18 36 L30 36 Z"
              fill="#FFFFFF"
            />
            <path
              d="M70 48 L82 36 L70 36 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );

    case "courier":
      // Express Urban Courier / Bike Delivery (پیک موتوری و وانت شهری)
      return (
        <div className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#00897B] p-1.5 shadow-xs ${className}`}>
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="50" cy="50" r="44" fill="#00897B" />
            {/* Delivery Scooter & Cargo Box */}
            <circle cx="32" cy="68" r="12" stroke="#FFFFFF" strokeWidth="6" fill="#00897B" />
            <circle cx="72" cy="68" r="12" stroke="#FFFFFF" strokeWidth="6" fill="#00897B" />
            {/* Frame & Box */}
            <path
              d="M32 68 H54 L62 48 H42 Z"
              fill="#FFFFFF"
            />
            <rect x="22" y="32" width="22" height="22" rx="4" fill="#FFD54F" stroke="#FFFFFF" strokeWidth="3" />
            {/* Handlebar & Windscreen */}
            <path
              d="M60 48 L68 32 H76"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Speed streaks */}
            <path d="M12 36 H18 M8 44 H16 M10 52 H18" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </div>
      );

    case "freight":
      // Intercity Heavy Cargo / Freight Terminal Logo (باربری و پایانه‌های حمل بار)
      return (
        <div className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#1565C0] p-1.5 shadow-xs ${className}`}>
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="50" cy="50" r="44" fill="#1565C0" />
            {/* Heavy Freight Truck Silhouette */}
            <rect x="18" y="28" width="42" height="34" rx="3" fill="#FFFFFF" />
            <path
              d="M60 38 H74 L84 50 V62 H60 Z"
              fill="#FFC107"
            />
            <rect x="66" y="42" width="10" height="9" rx="1" fill="#1565C0" />
            {/* Wheels */}
            <circle cx="30" cy="68" r="9" fill="#212121" stroke="#FFFFFF" strokeWidth="4" />
            <circle cx="48" cy="68" r="9" fill="#212121" stroke="#FFFFFF" strokeWidth="4" />
            <circle cx="74" cy="68" r="9" fill="#212121" stroke="#FFFFFF" strokeWidth="4" />
            {/* Bumper line */}
            <path d="M14 62 H86" stroke="#FFFFFF" strokeWidth="3" />
          </svg>
        </div>
      );

    case "in_person":
      // Factory Direct / Central Warehouse Pickup (تحویل حضوری در انبار مرکزی)
      return (
        <div className={`relative flex shrink-0 items-center justify-center rounded-lg bg-[#2E7D32] p-1.5 shadow-xs ${className}`}>
          <svg viewBox="0 0 100 100" className="h-full w-full" fill="none">
            <circle cx="50" cy="50" r="44" fill="#2E7D32" />
            {/* Warehouse building */}
            <path
              d="M50 18 L18 36 V76 H82 V36 Z"
              fill="#FFFFFF"
            />
            {/* Roof & Gate */}
            <path
              d="M50 18 L82 36 H18 Z"
              fill="#A5D6A7"
            />
            <rect x="38" y="50" width="24" height="26" rx="2" fill="#2E7D32" />
            {/* Handshake or checkmark inside gate */}
            <path
              d="M44 63 L48 67 L56 59"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      );

    default:
      return null;
  }
}
