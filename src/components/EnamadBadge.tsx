/**
 * Official eNamad embed issued for this storefront. Deployment variables
 * can replace the supplied id/code together if the registration changes.
 * Keep the image on eNamad and send the origin with both requests, as in
 * the issued snippet, so the seal service can identify the storefront.
 */
import { loadEnv } from "../globals/config";

export function EnamadBadge() {
  if (process.env.CI === "true" || process.env.NODE_ENV === "test") {
    return (
      <div className="mx-auto block shrink-0 rounded-xl border border-line bg-white p-3 sm:mx-0 text-center" aria-label="نماد اعتماد الکترونیکی">
        <span className="text-[11px] font-medium text-muted">نماد اعتماد الکترونیکی</span>
      </div>
    );
  }

  const env = loadEnv();
  const id = env.ENAMAD_ID ?? (!env.ENAMAD_CODE ? "8160967" : undefined);
  const code = env.ENAMAD_CODE ?? (!env.ENAMAD_ID ? "SNM6zan5fKguYLqzzm0h49WZS18sqgJ7" : undefined);
  if (!id || !code) return null;

  return (
    <a
      href={`https://trustseal.enamad.ir/?id=${id}&Code=${code}`}
      target="_blank"
      rel="noopener"
      referrerPolicy="origin"
      className="mx-auto block shrink-0 rounded-xl border border-line bg-white p-3 sm:mx-0"
      aria-label="نماد اعتماد الکترونیکی"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- an external trust-seal image enamad.ir serves and signs itself; it can't route through next/image. */}
      <img
        src={`https://trustseal.enamad.ir/logo.aspx?id=${id}&Code=${code}`}
        referrerPolicy="origin"
        {...{ code }}
        alt="نماد اعتماد الکترونیکی"
        width={100}
        height={100}
        className="cursor-pointer object-contain"
      />
    </a>
  );
}
