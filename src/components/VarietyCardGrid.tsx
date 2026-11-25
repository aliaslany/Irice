import { Price, Weight } from "./primitives";
import { toPersianDigits } from "../globals/digits";
import { grainTypeLabel } from "../modules/seo/structured-data";
import type { VarietyCard } from "../modules/catalog/queries";
import type { StorePaymentSettingsSummary } from "../modules/settings/store-settings";

export function VarietyCardGrid({
  cards,
  paymentSettings,
}: {
  cards: ReadonlyArray<VarietyCard>;
  paymentSettings?: StorePaymentSettingsSummary | null;
}) {
  return (
    <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(({ variety, fromPricePerKgRial, minPackPriceRial, maxPackPriceRial, availablePackSizesG, latestHarvestYear, inStock }) => {
        const inst = paymentSettings?.installments;
        const referencePackPrice = maxPackPriceRial ?? minPackPriceRial;
        const qualifiesInstallment = Boolean(
          inst?.enabled &&
            inStock &&
            referencePackPrice !== null &&
            (inst.minAmountRial == null || referencePackPrice >= inst.minAmountRial) &&
            (inst.maxAmountRial == null || referencePackPrice <= inst.maxAmountRial),
        );

        return (
          <li key={variety.id} className="h-full">
            <a
              href={`/rice/${variety.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-1 hover:border-accent/70 hover:shadow-[var(--shadow-luxury)]"
            >
              {/* Product Image */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-sunken">
                {variety.heroImageUrl ? (
                  <img
                    src={variety.heroImageUrl}
                    alt={variety.nameFa}
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-4xl text-muted/30">
                    🌾
                  </div>
                )}
              </div>

              {/* Card Body */}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-bold text-ink transition-colors group-hover:text-brand-strong">
                    {variety.nameFa}
                  </h2>
                  <span className="text-[11px] text-muted">
                    {grainTypeLabel(variety.grainType)}
                  </span>
                </div>

                {/* Contextual meta */}
                <div className="mt-1 text-[11px] text-muted">
                  {latestHarvestYear ? `برداشت ${toPersianDigits(String(latestHarvestYear))}` : "برداشت تازه"}
                  {variety.isImported ? " · وارداتی" : " · محصول شمال ایران"}
                </div>

                {variety.summaryFa && (
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted">
                    {variety.summaryFa}
                  </p>
                )}

                {/* Available Bag Sizes Badges */}
                {availablePackSizesG && availablePackSizesG.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-muted">بسته‌ها:</span>
                    {availablePackSizesG.map((sizeG) => {
                      const isSample = sizeG < 1000;
                      return (
                        <span
                          key={sizeG}
                          className={`rounded-md border px-2 py-0.5 text-[10px] ${
                            isSample
                              ? "border-accent/40 bg-accent/10 font-bold text-accent"
                              : "border-line/70 bg-surface-sunken/80 font-medium text-ink"
                          }`}
                        >
                          {isSample && "نمونه "}
                          <Weight valueG={sizeG} />
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Price & Action Link */}
                <div className="mt-auto border-t border-line/50 pt-4 flex items-center justify-between">
                  <div>
                    {inStock && fromPricePerKgRial !== null ? (
                      <>
                        {minPackPriceRial !== null && availablePackSizesG && availablePackSizesG.length > 0 ? (
                          <div className="flex items-baseline gap-1">
                            <span className="text-[10px] text-muted">شروع از:</span>
                            <Price amountRial={minPackPriceRial} className="text-base font-extrabold text-brand-strong" />
                          </div>
                        ) : (
                          <Price
                            amountRial={fromPricePerKgRial}
                            className="text-base font-extrabold text-brand-strong"
                          />
                        )}
                        <span className="block text-[10px] text-muted">
                          هر کیلو <Price amountRial={fromPricePerKgRial} />
                        </span>
                        {qualifiesInstallment && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 border border-sky-200/80">
                            💳 اقساطی ۴ قسطه
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-danger">اتمام موجودی</span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand transition-transform group-hover:-translate-x-1">
                    <span>مشاهده و انتخاب</span>
                    <span className="text-[11px]">←</span>
                  </span>
                </div>
              </div>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
