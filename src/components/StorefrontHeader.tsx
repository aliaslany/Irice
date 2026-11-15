import { getActiveShippingMethods } from "../modules/shipping/queries";
import { HeaderClient } from "./HeaderClient";

/** Advertise the same persisted delivery methods offered during checkout. */
export async function StorefrontHeader() {
  try {
    const methods = await getActiveShippingMethods();
    return <HeaderClient shippingLabels={methods.filter((method) => method.code !== "in_person").map((method) => method.titleFa)} />;
  } catch {
    return <HeaderClient shippingLabels={["ارسال با پست پیشتاز", "ارسال با تیپاکس", "ارسال با پیک شهری / وانت", "ارسال با باربری بین‌شهری (پس‌کرایه)"]} />;
  }
}
