/** Sample/test data is useful for previews, but must not compete with real stock. */
export function isDemoCatalogCode(value: string): boolean {
  return /^(?:demo-|test$)/i.test(value.trim());
}

export function isIndexablePassport(lot: { code: string; status: string }): boolean {
  return lot.status !== "incoming" && !isDemoCatalogCode(lot.code);
}
