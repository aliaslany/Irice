"use client";

import { useTransition, useState } from "react";
import { addToCartAction } from "../app/_actions/cart-actions";
import { trackAddToCart } from "../modules/analytics/gtag";

interface AddToCartButtonProps {
  varietyId: string;
  varietyName: string;
  packSizeG: number;
  unitPriceRial?: number | undefined;
  varietySlug?: string | undefined;
  label?: string;
  className?: string;
}

export function AddToCartButton({
  varietyId,
  varietyName,
  packSizeG,
  unitPriceRial,
  varietySlug,
  label = "افزودن به سبد",
  className = "",
}: AddToCartButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [justAdded, setJustAdded] = useState(false);

  const handleSubmit = (formData: FormData) => {
    // 1. Dispatch instant optimistic event for immediate cart badge update
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cart:item-added", {
          detail: {
            varietyId,
            varietyName,
            packSizeG,
          },
        }),
      );
      trackAddToCart(
        {
          item_id: varietySlug ?? varietyId,
          item_name: varietyName,
          item_category: "برنج ایرانی",
          item_variant: `${packSizeG}g`,
          price: unitPriceRial,
          quantity: 1,
        },
        unitPriceRial,
      );
    }

    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 2000);

    // 2. Execute server action in transition
    startTransition(async () => {
      await addToCartAction(formData);
    });
  };

  return (
    <form action={handleSubmit} className="w-full">
      <input type="hidden" name="varietyId" value={varietyId} />
      <input type="hidden" name="packSizeG" value={String(packSizeG)} />
      <input type="hidden" name="quantity" value="1" />
      <button
        type="submit"
        disabled={isPending}
        className={`btn-press relative flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold transition-all duration-150 ${
          justAdded
            ? "bg-success text-white shadow-xs"
            : "bg-brand text-white hover:bg-brand-strong active:bg-brand-strong"
        } ${className}`}
      >
        {justAdded ? (
          <>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            <span>به سبد اضافه شد</span>
          </>
        ) : isPending ? (
          <>
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <span>در حال ثبت...</span>
          </>
        ) : (
          <>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>{label}</span>
          </>
        )}
      </button>
    </form>
  );
}
