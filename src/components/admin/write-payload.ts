/** Separate editable form data from the enriched records returned by getOne. */
const writableFields: Record<string, readonly string[]> = {
  bank_accounts: ["bankName", "accountHolder", "cardNumber", "iban", "instructions", "isActive", "sortOrder"],
  varieties: ["slug", "nameFa", "nameEn", "grainType", "isImported", "summaryFa", "descriptionFa", "attributes", "heroImageUrl", "galleryImageUrls", "sortOrder", "isPublished"],
  lots: ["varietyId", "code", "originProvince", "originCity", "millName", "harvestYear", "cropCycle", "grade", "pricePerKgRial", "costPerKgRial", "quantityOnHandG", "moisturePct", "brokenGrainPct", "status", "notes", "mediaItems"],
  skus: ["lotId", "packSizeG", "priceRial", "packagingFeeRial", "barcode", "isActive"],
  orders: ["shipRecipientName", "shipRecipientMobile", "shipProvince", "shipCity", "shipLine1", "shipPostalCode", "shippingMethod", "shippingTrackingCode"],
  wholesale_inquiries: ["status", "adminNote"],
  payments: ["failureReason"],
  customers: ["mobile", "displayName", "avatarUrl", "email", "nationalCode", "bio"],
  reviews: ["isPublished"],
  returns: ["reason", "resolutionNote"],
  users: ["email", "name", "role", "isActive", "password"],
  home_gallery: ["titleFa", "mediaType", "mediaUrl", "thumbnailUrl", "descriptionFa", "sortOrder", "isPublished"],
  packaging_options: ["nameFa", "weightG", "bagMaterialFa", "defaultPackagingFeeRial", "sortOrder", "isActive"],
  product_badges: ["titleFa", "subtitleFa", "iconEmoji", "sortOrder", "isActive"],
  coupons: ["code", "discountType", "discountValue", "maxDiscountToman", "minOrderToman", "usageLimit", "expiresAt", "isActive"],
  pickup_locations: ["titleFa", "addressFa", "city", "province", "phone", "operatingHoursFa", "estimatedReadyTimeFa", "mapUrl", "sortOrder", "isActive", "inventory"],
  guides: ["slug", "title", "summary", "category", "content", "heroImageUrl", "galleryImageUrls", "sections", "relatedSlugs", "sortOrder", "isPublished"],
  shipping_methods: ["code", "titleFa", "subtitleFa", "badgeFa", "estimatedDays", "extraBaseFeeRial", "extraPerKgRial", "freeShippingThresholdRial", "isFreight", "isActive", "sortOrder"],
  shipping_zones: ["code", "labelFa", "provincesFa", "baseFeeRial", "perKgRial", "isActive", "sortOrder"],
  settings: [
    "onlinePaymentEnabled", "onlinePaymentTitleFa", "onlinePaymentDescriptionFa", "onlinePaymentMerchantId",
    "onlinePaymentSandbox", "onlinePaymentMinAmountRial", "onlinePaymentMaxAmountRial",
    "cardToCardEnabled", "cardToCardTitleFa", "cardToCardDescriptionFa", "cardToCardReservationHours",
    "cardToCardMinAmountRial", "cardToCardMaxAmountRial",
    "installmentsEnabled", "installmentsTitleFa", "installmentsDescriptionFa", "installmentsProvider",
    "installmentsMinAmountRial", "installmentsMaxAmountRial",
    "digipayClientId", "digipayClientSecret", "digipayUsername", "digipayPassword",
    "digipaySellerId", "digipaySupplierId", "digipayCategoryId",
    "telegramNotifyEnabled", "telegramBotToken", "telegramChatId", "telegramApiUrl",
    "telegramNotifyOnNewOrder", "telegramNotifyOnPaid", "telegramNotifyOnReceiptUploaded", "telegramNotifyOnReturnRequest",
    "telegramNewOrderTemplate", "telegramPaidTemplate", "telegramReceiptTemplate", "telegramReturnTemplate",
  ],
};

export function adminUpdatePayload(resource: string, data: Record<string, unknown>): Record<string, unknown> {
  const allowed = writableFields[resource];
  if (!allowed) throw new Error("این بخش قابل ویرایش نیست.");
  const result = Object.fromEntries([...allowed, "restore"].filter((field) => data[field] !== undefined).map((field) => [field, data[field]]));
  if (Array.isArray(result.mediaItems)) {
    result.mediaItems = result.mediaItems.map((item: Record<string, unknown>) =>
      Object.fromEntries(["mediaType", "url", "thumbnailUrl", "titleFa", "sortOrder"].filter((field) => item[field] !== undefined).map((field) => [field, item[field]])));
  }
  if (Array.isArray(result.inventory)) {
    result.inventory = result.inventory.map((item: Record<string, unknown>) => ({ lotId: item.lotId, quantityOnHandG: item.quantityOnHandG }));
  }
  return result;
}
