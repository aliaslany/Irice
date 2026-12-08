/**
 * Official eNamad embed issued for this storefront. Deployment variables
 * can replace the supplied id/code together if the registration changes.
 * Keep the image on eNamad and send the origin with both requests, as in
 * the issued snippet, so the seal service can identify the storefront.
 */
import { loadEnv } from "../globals/config";

export function EnamadBadge({ compact = false }: { compact?: boolean }) {
  const wrapperClass = compact
    ? "inline-flex shrink-0 items-center justify-center rounded-lg border border-line bg-white p-1.5 shadow-2xs transition hover:border-brand/50"
    : "mx-auto block shrink-0 rounded-xl border border-line bg-white p-3 sm:mx-0";

  if (process.env.CI === "true" || process.env.NODE_ENV === "test") {
    return (
      <div
        className={`${wrapperClass} text-center ${compact ? "h-[68px] w-[68px]" : ""}`}
        aria-label="نماد اعتماد الکترونیکی"
      >
        <span className={compact ? "text-[10px] leading-tight font-medium text-muted" : "text-[11px] font-medium text-muted"}>
          {compact ? "اینماد" : "نماد اعتماد الکترونیکی"}
        </span>
      </div>
    );
  }

  const env = loadEnv();
  const id = env.ENAMAD_ID ?? (!env.ENAMAD_CODE ? "8160967" : undefined);
  const code = env.ENAMAD_CODE ?? (!env.ENAMAD_ID ? "SNM6zan5fKguYLqzzm0h49WZS18sqgJ7" : undefined);
  if (!id || !code) return null;

  const size = compact ? 56 : 100;

  return (
    <a
      href={`https://trustseal.enamad.ir/?id=${id}&Code=${code}`}
      target="_blank"
      rel="noopener"
      referrerPolicy="origin"
      className={wrapperClass}
      aria-label="نماد اعتماد الکترونیکی"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- an external trust-seal image enamad.ir serves and signs itself; it can't route through next/image. */}
      <img
        src={`https://trustseal.enamad.ir/logo.aspx?id=${id}&Code=${code}`}
        referrerPolicy="origin"
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        {...{ code }}
        alt="نماد اعتماد الکترونیکی"
        width={size}
        height={size}
        className={compact ? "h-14 w-14 cursor-pointer object-contain" : "cursor-pointer object-contain"}
      />
    </a>
  );
}
