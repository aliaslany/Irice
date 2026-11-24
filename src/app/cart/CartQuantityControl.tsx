"use client";

import { useEffect, useState, useTransition } from "react";
import { updateCartItemAction } from "../_actions/cart-actions";
import { toPersianDigits } from "../../globals/digits";

export function CartQuantityControl({
  itemId,
  quantity,
  unitLabel,
}: {
  itemId: string;
  quantity: number;
  unitLabel: string;
}) {
  const [displayQty, setDisplayQty] = useState(quantity);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setDisplayQty(quantity);
  }, [quantity]);

  function applyQuantity(next: number) {
    const clamped = Math.min(99, Math.max(1, next));
    if (clamped === displayQty) return;
    setDisplayQty(clamped);
    const fd = new FormData();
    fd.set("itemId", itemId);
    fd.set("quantity", String(clamped));
    startTransition(async () => {
      await updateCartItemAction(fd);
    });
  }

  return (
    <div className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-sunken/70 p-1">
      <button
        type="button"
        onClick={() => applyQuantity(displayQty - 1)}
        disabled={displayQty <= 1 || isPending}
        aria-label="کاهش تعداد"
        className="btn-press flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-sm font-bold text-ink shadow-2xs transition hover:border-brand hover:text-brand disabled:opacity-40"
      >
        −
      </button>
      <span
        className={`min-w-12 px-1 text-center text-xs font-bold text-ink tabular ${
          isPending ? "opacity-60" : ""
        }`}
      >
        {toPersianDigits(String(displayQty))} {unitLabel}
      </span>
      <button
        type="button"
        onClick={() => applyQuantity(displayQty + 1)}
        disabled={displayQty >= 99 || isPending}
        aria-label="افزایش تعداد"
        className="btn-press flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-sm font-bold text-ink shadow-2xs transition hover:border-brand hover:text-brand disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
