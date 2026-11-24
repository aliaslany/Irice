"use client";

import { useEffect } from "react";
import {
  captureUtmParams,
  trackPurchaseOnce,
  trackViewCart,
  trackViewItem,
  type GaItem,
} from "../modules/analytics/gtag";

type AnalyticsTrackerProps =
  | { type: "utm_capture" }
  | { type: "view_item"; item: GaItem; valueRial: number | null }
  | { type: "view_cart"; items: GaItem[]; totalRial: number }
  | {
      type: "purchase";
      transactionId: string;
      orderNumber: string;
      valueRial: number;
      shippingRial: number;
      items: GaItem[];
    };

export function AnalyticsTracker(props: AnalyticsTrackerProps) {
  useEffect(() => {
    captureUtmParams();
    if (props.type === "view_item") {
      trackViewItem(props.item, props.valueRial);
    } else if (props.type === "view_cart") {
      trackViewCart(props.items, props.totalRial);
    } else if (props.type === "purchase") {
      trackPurchaseOnce({
        transactionId: props.transactionId,
        orderNumber: props.orderNumber,
        valueRial: props.valueRial,
        shippingRial: props.shippingRial,
        items: props.items,
      });
    }
  }, [props]);

  return null;
}
