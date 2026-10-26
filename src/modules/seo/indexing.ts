/** Sample data is useful for previews, but must not compete with real stock. */
export function isDemoCatalogCode(value: string): boolean {
  return /^demo-/i.test(value);
}

export function isIndexablePassport(lot: { code: string; status: string }): boolean {
  return lot.status !== "incoming" && !isDemoCatalogCode(lot.code);
}
