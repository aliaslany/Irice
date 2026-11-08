import QRCode from "qrcode";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../../db/client";
import { customers, lots, orderLines, orders, payments, shippingMethods, varieties } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";
import { toToman } from "../../globals/money";
import { SITE_URL } from "../../globals/site";
import { numberToPersianWords } from "../../globals/words";

export const INVOICE_SELLER = {
  nameFa: "فروشگاه اینترنتی برنج اصیل از دست",
  legalTitleFa: "فروشگاه اینترنتی از دست (عرضه مستقیم برنج شمال)",
  addressFa: "استان گلستان، علی‌آباد کتول، خیابان امام خمینی ۴۱ (فرهنگیان)، بن‌بست معلم ۱۲، پلاک ۰، طبقه همکف",
  postalCode: "4941818025",
  postalCodeFa: "۴۹۴۱۸۱۸۰۲۵",
  phonePrimary: "09917540350",
  phonePrimaryFa: "۰۹۹۱۷۵۴۰۳۵۰",
  phoneSecondary: "09922434338",
  phoneSecondaryFa: "۰۹۹۲۲۴۳۴۳۳۸",
  website: "azdast.ir",
  websiteUrl: "https://azdast.ir",
  email: "info@azdast.ir",
} as const;

export interface InvoiceLineItem {
  id: string;
  varietyNameFa: string;
  varietySlug: string;
  lotCode: string;
  packSizeG: number;
  packs: number;
  lineWeightG: number;
  unitPriceRial: number;
  lineTotalRial: number;
  unitPriceToman: number;
  lineTotalToman: number;
}

export interface InvoiceData {
  orderId: string;
  orderNumber: string;
  issueDate: Date;
  paidAt: Date | null;
  status: string;
  seller: typeof INVOICE_SELLER;
  buyer: {
    name: string;
    mobile: string;
    province: string;
    city: string;
    address: string;
    shippingTrackingCode?: string | null;
  };
  lines: InvoiceLineItem[];
  subtotalToman: number;
  discountToman: number;
  shippingFeeToman: number;
  shippingMethodTitle: string;
  isFreight: boolean;
  totalToman: number;
  totalTomanInWords: string;
  totalWeightKg: number;
  payment: {
    providerNameFa: string;
    provider: string;
    refId: string | null;
    authority: string | null;
    verifiedAt: Date | null;
  } | null;
  topProductQr: {
    varietyNameFa: string;
    varietySlug: string;
    packs: number;
    productUrl: string;
    qrDataUrl: string;
  } | null;
}

export async function generateQrCodeDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 180,
    color: {
      dark: "#14130f",
      light: "#ffffff",
    },
  });
}

function providerLabelFa(provider: string): string {
  switch (provider) {
    case "zarinpal":
      return "درگاه پرداخت آنلاین شاپرک (زرین‌پال)";
    case "digipay":
      return "درگاه پرداخت اعتباری و اقساطی دیجی‌پی";
    case "card_to_card":
      return "واریز کارت‌به‌کارت بانکی";
    case "fake":
      return "درگاه پرداخت آزمایشی";
    default:
      return provider;
  }
}

export async function getOrderInvoiceData(
  orderId: string,
  actor?: { customerId?: string | undefined; isAdmin?: boolean | undefined },
): Promise<InvoiceData> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) {
    throw new DomainError("NOT_FOUND", "سفارش مورد نظر یافت نشد.");
  }

  // Permission check: admin or owner of the order
  if (!actor?.isAdmin && actor?.customerId !== order.customerId) {
    throw new DomainError("FORBIDDEN", "شما اجازه دسترسی به این فاکتور را ندارید.");
  }

  const [customer] = await db
    .select({ mobile: customers.mobile, displayName: customers.displayName })
    .from(customers)
    .where(eq(customers.id, order.customerId))
    .limit(1);

  const rawLines = await db
    .select({
      id: orderLines.id,
      packSizeG: orderLines.packSizeG,
      packs: orderLines.packs,
      unitPriceRial: orderLines.unitPriceRial,
      lineTotalRial: orderLines.lineTotalRial,
      lineWeightG: orderLines.lineWeightG,
      varietyNameFa: varieties.nameFa,
      varietySlug: varieties.slug,
      lotCode: lots.code,
    })
    .from(orderLines)
    .innerJoin(varieties, eq(orderLines.varietyId, varieties.id))
    .innerJoin(lots, eq(orderLines.lotId, lots.id))
    .where(eq(orderLines.orderId, order.id));

  const lines: InvoiceLineItem[] = rawLines.map((l) => ({
    id: l.id,
    varietyNameFa: l.varietyNameFa,
    varietySlug: l.varietySlug,
    lotCode: l.lotCode,
    packSizeG: l.packSizeG,
    packs: l.packs,
    lineWeightG: Number(l.lineWeightG),
    unitPriceRial: Number(l.unitPriceRial),
    lineTotalRial: Number(l.lineTotalRial),
    unitPriceToman: toToman(l.unitPriceRial as any),
    lineTotalToman: toToman(l.lineTotalRial as any),
  }));

  // Find product with highest quantity (packs)
  let topProductQr: InvoiceData["topProductQr"] = null;
  if (lines.length > 0) {
    const sorted = [...lines].sort((a, b) => {
      if (b.packs !== a.packs) return b.packs - a.packs;
      return b.lineWeightG - a.lineWeightG;
    });
    const top = sorted[0]!;
    const origin = (SITE_URL || "https://azdast.ir").replace(/\/+$/, "");
    const productUrl = `${origin}/rice/${top.varietySlug}`;
    const qrDataUrl = await generateQrCodeDataUrl(productUrl);
    topProductQr = {
      varietyNameFa: top.varietyNameFa,
      varietySlug: top.varietySlug,
      packs: top.packs,
      productUrl,
      qrDataUrl,
    };
  }

  // Shipping method resolution
  const [shippingMethod] = order.shippingMethod
    ? await db
        .select({ titleFa: shippingMethods.titleFa, isFreight: shippingMethods.isFreight })
        .from(shippingMethods)
        .where(eq(shippingMethods.code, order.shippingMethod))
        .limit(1)
    : [];

  const shippingMethodTitle =
    shippingMethod?.titleFa ||
    (order.shippingMethod === "in_person"
      ? "تحویل حضوری در انبار"
      : order.shippingMethod === "tipax"
      ? "ارسال سریع تیپاکس"
      : order.shippingMethod === "courier"
      ? "پیک درون‌شهری"
      : "پست پیشتاز سراسری");

  const isFreight = shippingMethod?.isFreight ?? order.shippingMethod === "freight";

  // Payment resolution
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, order.id))
    .orderBy(desc(payments.verifiedAt), desc(payments.requestedAt))
    .limit(1);

  const subtotalToman = toToman(order.subtotalRial as any);
  const discountToman = toToman(order.discountRial as any);
  const shippingFeeToman = toToman(order.shippingFeeRial as any);
  const totalToman = toToman(order.totalRial as any);

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    issueDate: order.paidAt ?? order.createdAt,
    paidAt: order.paidAt,
    status: order.status,
    seller: INVOICE_SELLER,
    buyer: {
      name: order.shipRecipientName || customer?.displayName || "مشتری محترم",
      mobile: order.shipRecipientMobile || customer?.mobile || "—",
      province: order.shipProvince || "",
      city: order.shipCity || "",
      address: order.shipLine1 || "",
      shippingTrackingCode: order.shippingTrackingCode,
    },
    lines,
    subtotalToman,
    discountToman,
    shippingFeeToman,
    shippingMethodTitle,
    isFreight,
    totalToman,
    totalTomanInWords: numberToPersianWords(totalToman) + " تومان",
    totalWeightKg: Math.round((Number(order.totalWeightG) / 1000) * 100) / 100,
    payment: payment
      ? {
          providerNameFa: providerLabelFa(payment.provider),
          provider: payment.provider,
          refId: payment.refId,
          authority: payment.authority,
          verifiedAt: payment.verifiedAt,
        }
      : null,
    topProductQr,
  };
}
