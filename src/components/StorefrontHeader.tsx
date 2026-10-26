import { getActiveShippingMethods } from "../modules/shipping/queries";
import { HeaderClient } from "./HeaderClient";

/** Advertise the same persisted delivery methods offered during checkout. */
export async function StorefrontHeader() {
  const methods = await getActiveShippingMethods();
  return <HeaderClient shippingLabels={methods.filter((method) => method.code !== "in_person").map((method) => method.titleFa)} />;
}
