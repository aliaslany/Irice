/**
 * Development seed.
 *
 * Realistic shapes, not lorem ipsum: real variety names, real growing regions,
 * and prices in the range reported for Khordad 1405 (premium Hashemi around
 * 593,000 Toman/kg). Two lots of the same variety at different harvest years
 * exist on purpose — that is the case FEFO and the freshness badge are for,
 * and it is the case a single-lot fixture would never exercise.
 *
 * Idempotent: running it twice leaves the same rows.
 */
import { eq, sql } from "drizzle-orm";
import { db } from "../src/db/client";
import { guideArticles, guideComments, lotCertificates, lotPriceHistory, lots, reviews, shippingMethods, shippingZones, skus, varieties } from "../src/db/schema/index";
import { DEFAULT_SHIPPING_METHOD_ROWS, DEFAULT_SHIPPING_ZONE_ROWS } from "../src/modules/shipping/queries";
import { fromToman, rial } from "../src/globals/money";
import { kg, PACK_SIZES_G } from "../src/globals/weight";
import { derivePrice, roundToDisplayStep } from "../src/modules/pricing/price";
import { fromJalali } from "../src/globals/date";
import { GUIDE_ARTICLES } from "../src/modules/help/content";

const VARIETIES = [
  {
    slug: "tarom-hashemi",
    nameFa: "طارم هاشمی",
    nameEn: "Tarom Hashemi",
    grainType: "long" as const,
    sortOrder: 1,
    summaryFa:
      "عطری‌ترین برنج ایرانی و پرطرفدارترین رقم شمال. دانه بلند و باریک، با قد کشیدن بالا و عطری که هنگام پخت کل خانه را برمی‌دارد.",
    descriptionFa: [
      "طارم هاشمی پرطرفدارترین برنج عطری ایران است و بیشتر در شالیزارهای مازندران کشت می‌شود. دانه‌اش بلند و باریک است، هنگام پخت قد می‌کشد و دانه‌ها از هم جدا می‌مانند؛ عطرش از همان دقایق اول دم کشیدن در خانه می‌پیچد.",
      "این رقم زود می‌پزد و به زیاد پختن حساس است: کمی زودتر از برنج‌های دیگر آبکش کنید و زمان دم را کوتاه‌تر بگیرید تا دانه‌ها کشیده و یکدست بمانند. برای چلو، کته و پلوهای مجلسی انتخابی مطمئن است.",
      "پیش از پخت، برنج را چند بار بشویید تا آبش زلال شود و یک تا دو ساعت در آب و نمک خیس کنید. سال برداشت، شالیزار و کارخانه هر محموله در شناسنامه همان محموله آمده است.",
    ].join("\n\n"),
    attributes: {
      عطر: "بسیار بالا",
      "قد کشیدن": "زیاد",
      "زمان پخت": "کوتاه",
      "مناسب برای": "چلو، کته، پلو مجلسی",
      "خیساندن پیشنهادی": "۱ تا ۲ ساعت",
    },
  },
  {
    slug: "hashemi",
    nameFa: "هاشمی",
    nameEn: "Hashemi",
    grainType: "long" as const,
    sortOrder: 2,
    summaryFa:
      "رقم اصیل گیلان با دانه بلند و نرمی بالا. انتخاب همیشگی برای چلو مجلسی.",
    descriptionFa: [
      "هاشمی رقم بومی و اصیل گیلان است که بیشتر در شالیزارهای شرق این استان مانند آستانه اشرفیه و لاهیجان کشت می‌شود. دانه‌ای بلند، نرم و خوش‌عطر دارد و پس از پخت پف می‌کند و قد می‌کشد.",
      "نرمی بالای هاشمی آن را برای چلوی ساده و غذاهای خورشی مناسب کرده است. مانند دیگر برنج‌های عطری زود می‌پزد؛ آبکش را به‌موقع انجام دهید تا دانه‌ها شکسته یا خمیری نشوند.",
      "برای بهترین نتیجه، برنج را بشویید تا آبش زلال شود و یک تا دو ساعت خیس کنید. خاستگاه و سال برداشت هر کیسه در شناسنامه محموله‌اش ثبت شده است.",
    ].join("\n\n"),
    attributes: {
      عطر: "بالا",
      نرمی: "زیاد",
      "مناسب برای": "چلو، کته، غذاهای خورشی",
      "خیساندن پیشنهادی": "۱ تا ۲ ساعت",
    },
  },
  {
    slug: "domsiah",
    nameFa: "دمسیاه",
    nameEn: "Domsiah",
    grainType: "long" as const,
    sortOrder: 3,
    summaryFa: "دانه باریک، عطر بسیار قوی و طعم خاص. کمیاب‌تر از هاشمی، چون محصول کمتری در هر هکتار می‌دهد.",
    descriptionFa: [
      "دمسیاه از رقم‌های قدیمی و بومی شمال ایران است. نامش از نوک تیره‌رنگ پوسته شلتوک آن آمده؛ این رنگ پس از سفیدکردن از بین می‌رود و برنجی که به دستتان می‌رسد سفید است.",
      "عطر دمسیاه از قوی‌ترین عطرها در میان برنج‌های ایرانی است و دانه‌هایش باریک و کشیده‌اند. محصول آن در هر هکتار کمتر از رقم‌های پرمحصول است و به همین دلیل کمیاب‌تر و گران‌تر عرضه می‌شود.",
      "دمسیاه را مثل دیگر برنج‌های عطری بپزید: شستشو تا زلال شدن آب، یک تا دو ساعت خیساندن و آبکش به‌موقع. شالیزار و سال برداشت هر محموله در شناسنامه آن آمده است.",
    ].join("\n\n"),
    attributes: {
      عطر: "بسیار بالا",
      کمیابی: "بالا",
      "مناسب برای": "چلو، پلو مجلسی",
      "خیساندن پیشنهادی": "۱ تا ۲ ساعت",
    },
  },
  {
    slug: "fajr",
    nameFa: "فجر",
    nameEn: "Fajr",
    grainType: "long" as const,
    sortOrder: 4,
    summaryFa: "پرمحصول و مقرون‌به‌صرفه، با قد کشیدن خوب. انتخاب اقتصادی مصرف روزانه.",
    descriptionFa: [
      "فجر یک رقم اصلاح‌شده و پرمحصول است که در شالیزارهای مازندران کشت می‌شود. دانه‌اش بلند است، پس از پخت خوب قد می‌کشد و قیمتش از رقم‌های عطری مثل هاشمی و طارم مناسب‌تر است.",
      "عطر فجر ملایم‌تر از برنج‌های عطری است، اما پخت آن ساده و قابل‌اعتماد است و در برابر کمی بیشتر پختن مقاوم‌تر است. برای مصرف روزانه خانواده و پخت در حجم زیاد انتخابی اقتصادی است.",
      "پیش از پخت برنج را بشویید و حدود یک ساعت خیس کنید. خاستگاه و سال برداشت هر کیسه در شناسنامه محموله آن ثبت شده است.",
    ].join("\n\n"),
    attributes: {
      عطر: "متوسط",
      "صرفه اقتصادی": "بالا",
      "مناسب برای": "مصرف روزانه، کته، پلو",
      "خیساندن پیشنهادی": "حدود ۱ ساعت",
    },
  },
];

const LOTS = [
  {
    code: "THM-1405-03",
    varietySlug: "tarom-hashemi",
    originProvince: "مازندران",
    originCity: "فریدون‌کنار",
    millName: "شالی‌کوبی برادران رضایی",
    harvestYear: 1405,
    cropCycle: "first" as const,
    grade: "momtaz" as const,
    moisturePct: "8.60",
    brokenGrainPct: "2.10",
    pricePerKgToman: 593_000,
    quantityKg: 4200,
    receivedJalali: { jy: 1405, jm: 6, jd: 12 },
    history: [
      { jalali: { jy: 1405, jm: 6, jd: 12 }, toman: 561_000 },
      { jalali: { jy: 1405, jm: 6, jd: 25 }, toman: 578_000 },
      { jalali: { jy: 1405, jm: 6, jd: 29 }, toman: 593_000 },
    ],
    certificates: [
      {
        kind: "lab_analysis" as const,
        issuer: "آزمایشگاه کنترل کیفیت مواد غذایی مازندران",
        referenceNo: "MZ-1405-88213",
        issuedJalali: { jy: 1405, jm: 6, jd: 14 },
        fileUrl: "/certificates/THM-1405-03-lab.pdf",
      },
      {
        kind: "origin" as const,
        issuer: "اتحادیه شالی‌کاران فریدون‌کنار",
        referenceNo: "FK-4417",
        issuedJalali: { jy: 1405, jm: 6, jd: 10 },
        fileUrl: "/certificates/THM-1405-03-origin.pdf",
      },
    ],
  },
  {
    // Last year's crop of the same variety: cheaper, ships first under FEFO.
    code: "THM-1404-11",
    varietySlug: "tarom-hashemi",
    originProvince: "مازندران",
    originCity: "بابلسر",
    millName: "شالی‌کوبی کاسپین",
    harvestYear: 1404,
    cropCycle: "first" as const,
    grade: "darajeh_yek" as const,
    moisturePct: "8.20",
    brokenGrainPct: "3.40",
    pricePerKgToman: 512_000,
    quantityKg: 900,
    receivedJalali: { jy: 1404, jm: 7, jd: 3 },
    history: [{ jalali: { jy: 1404, jm: 7, jd: 3 }, toman: 512_000 }],
    certificates: [],
  },
  {
    code: "HSH-1405-02",
    varietySlug: "hashemi",
    originProvince: "گیلان",
    originCity: "آستانه اشرفیه",
    millName: "شالی‌کوبی سپیدرود",
    harvestYear: 1405,
    cropCycle: "first" as const,
    grade: "momtaz" as const,
    moisturePct: "8.90",
    brokenGrainPct: "1.80",
    pricePerKgToman: 571_000,
    quantityKg: 3100,
    receivedJalali: { jy: 1405, jm: 6, jd: 18 },
    history: [
      { jalali: { jy: 1405, jm: 6, jd: 18 }, toman: 549_000 },
      { jalali: { jy: 1405, jm: 6, jd: 28 }, toman: 571_000 },
    ],
    certificates: [
      {
        kind: "lab_analysis" as const,
        issuer: "آزمایشگاه مرکزی گیلان",
        referenceNo: "GL-1405-20714",
        issuedJalali: { jy: 1405, jm: 6, jd: 20 },
        fileUrl: "/certificates/HSH-1405-02-lab.pdf",
      },
    ],
  },
  {
    code: "DMS-1405-01",
    varietySlug: "domsiah",
    originProvince: "گیلان",
    originCity: "تالش",
    millName: "شالی‌کوبی تالش",
    harvestYear: 1405,
    cropCycle: "first" as const,
    grade: "momtaz" as const,
    moisturePct: "8.40",
    brokenGrainPct: "2.60",
    pricePerKgToman: 618_000,
    quantityKg: 640,
    receivedJalali: { jy: 1405, jm: 6, jd: 22 },
    history: [{ jalali: { jy: 1405, jm: 6, jd: 22 }, toman: 618_000 }],
    certificates: [],
  },
  {
    code: "FJR-1405-05",
    varietySlug: "fajr",
    originProvince: "مازندران",
    originCity: "ساری",
    millName: "شالی‌کوبی تجن",
    harvestYear: 1405,
    cropCycle: "first" as const,
    grade: "darajeh_yek" as const,
    moisturePct: "9.10",
    brokenGrainPct: "4.20",
    pricePerKgToman: 348_000,
    quantityKg: 7800,
    receivedJalali: { jy: 1405, jm: 6, jd: 9 },
    history: [{ jalali: { jy: 1405, jm: 6, jd: 9 }, toman: 348_000 }],
    certificates: [],
  },
];

/** Packaging costs more per kilo on small bags; this is the real shape of it. */
const PACKAGING_FEE_TOMAN: Record<number, number> = {
  350: 8_000,
  1000: 12_000,
  5000: 25_000,
  10_000: 38_000,
  20_000: 60_000,
};

async function seed(): Promise<void> {
  console.log("seeding…");

  for (const v of VARIETIES) {
    await db
      .insert(varieties)
      .values({
        slug: v.slug,
        nameFa: v.nameFa,
        nameEn: v.nameEn,
        grainType: v.grainType,
        summaryFa: v.summaryFa,
        descriptionFa: v.descriptionFa,
        attributes: v.attributes,
        sortOrder: v.sortOrder,
        isPublished: true,
      })
      .onConflictDoUpdate({
        target: varieties.slug,
        set: {
          nameFa: v.nameFa,
          summaryFa: v.summaryFa,
          descriptionFa: v.descriptionFa,
          attributes: v.attributes,
          isPublished: true,
          updatedAt: new Date(),
        },
      });
  }

  for (const l of LOTS) {
    const variety = await db.query.varieties.findFirst({
      where: eq(varieties.slug, l.varietySlug),
    });
    if (!variety) throw new Error(`missing variety ${l.varietySlug}`);

    const pricePerKgRial = fromToman(l.pricePerKgToman);
    const [lot] = await db
      .insert(lots)
      .values({
        varietyId: variety.id,
        code: l.code,
        originProvince: l.originProvince,
        originCity: l.originCity,
        millName: l.millName,
        harvestYear: l.harvestYear,
        cropCycle: l.cropCycle,
        grade: l.grade,
        moisturePct: l.moisturePct,
        brokenGrainPct: l.brokenGrainPct,
        pricePerKgRial,
        quantityOnHandG: kg(l.quantityKg),
        status: "active",
        receivedAt: fromJalali(l.receivedJalali),
      })
      .onConflictDoUpdate({
        target: lots.code,
        set: { pricePerKgRial, quantityOnHandG: kg(l.quantityKg), status: "active", updatedAt: new Date() },
      })
      .returning();
    if (!lot) throw new Error(`failed to upsert lot ${l.code}`);

    // Prices are DERIVED, never typed by hand — the same call the storefront makes.
    for (const packSizeG of PACK_SIZES_G) {
      const packagingFeeRial = fromToman(PACKAGING_FEE_TOMAN[packSizeG] ?? 0);
      const { totalRial } = derivePrice({ pricePerKgRial, packSizeG, packagingFeeRial });
      const priceRial = roundToDisplayStep(totalRial);
      await db
        .insert(skus)
        .values({ lotId: lot.id, packSizeG, priceRial, packagingFeeRial, isActive: true })
        .onConflictDoUpdate({
          target: [skus.lotId, skus.packSizeG],
          set: { priceRial, packagingFeeRial, updatedAt: new Date() },
        });
    }

    await db.delete(lotPriceHistory).where(eq(lotPriceHistory.lotId, lot.id));
    for (const entry of l.history) {
      await db.insert(lotPriceHistory).values({
        lotId: lot.id,
        pricePerKgRial: fromToman(entry.toman),
        effectiveFrom: fromJalali(entry.jalali),
        changedBy: "seed",
      });
    }

    await db.delete(lotCertificates).where(eq(lotCertificates.lotId, lot.id));
    for (const cert of l.certificates) {
      await db.insert(lotCertificates).values({
        lotId: lot.id,
        kind: cert.kind,
        issuer: cert.issuer,
        referenceNo: cert.referenceNo,
        issuedAt: fromJalali(cert.issuedJalali),
        fileUrl: cert.fileUrl,
        // Illustrative metadata is not a real uploaded certificate. Keep it
        // private until an administrator supplies an actual document.
        isPublic: false,
      });
    }
  }

  // Seed sample reader comments on guide articles
  const sampleComments = [
    {
      guideSlug: "choosing-rice",
      authorName: "مهدی کاظمی",
      authorContact: "09121112233",
      content: "توضیحات درباره تفاوت عطر و پخت طارم و دمسیاه بسیار شفاف و دقیق بود. به ما در انتخاب رقم مناسب برای مهمانی خیلی کمک کرد.",
      rating: 5,
    },
    {
      guideSlug: "rice-passport",
      authorName: "فاطمه شمس",
      authorContact: "shams@example.com",
      content: "شفافیت شناسنامه محموله و درج درصد خرد و رطوبت واقعاً قابل تحسین هست. تا حالا هیچ فروشگاهی اینقدر دقیق اطلاعات شالیزار رو ارائه نداده بود.",
      rating: 5,
    },
    {
      guideSlug: "storing-rice",
      authorName: "کامران راد",
      content: "نکته نگهداری در کیسه متقال نخی و دور از نور آفتاب خیلی موثر بود. برنج من بعد از چند ماه کاملاً تازه موند.",
      rating: 4,
    },
    {
      guideSlug: "cooking-rice",
      authorName: "سارا اسدی",
      content: "برای پخت کته دمسیاه دقیقا طبق نسبت آب توصیه شده عمل کردم، نتیجه عالی شد و دانه‌ها کاملاً قد کشیدند.",
      rating: 5,
    },
  ];

  for (const c of sampleComments) {
    const existing = await db
      .select({ id: guideComments.id })
      .from(guideComments)
      .where(sql`${guideComments.guideSlug} = ${c.guideSlug} and ${guideComments.authorName} = ${c.authorName}`);
    if (existing.length === 0) {
      await db.insert(guideComments).values(c);
    }
  }

  // Seed guide articles
  for (let i = 0; i < GUIDE_ARTICLES.length; i++) {
    const article = GUIDE_ARTICLES[i];
    const existing = await db
      .select({ id: guideArticles.id })
      .from(guideArticles)
      .where(eq(guideArticles.slug, article.slug));
    if (existing.length === 0) {
      await db.insert(guideArticles).values({
        slug: article.slug,
        title: article.title,
        summary: article.summary,
        category: article.category,
        sections: article.sections as any,
        relatedSlugs: article.relatedSlugs as any,
        sortOrder: i + 1,
        isPublished: true,
      });
    }
  }

  // Seed sample verified reviews for rich snippet ratings
  const sampleReviews = [
    {
      varietySlug: "tarom-hashemi",
      guestName: "محمدرضا کریمی",
      rating: 5,
      comment: "عطر برنج کل خانه را پر کرد. خلوص دانه و بدون شکستگی و پخت یکدست.",
    },
    {
      varietySlug: "tarom-hashemi",
      guestName: "مریم ناصری",
      rating: 5,
      comment: "پخت کته و چلو هر دو عالی درآمد. پیشنهاد می‌کنم حتماً بسته آزمایشی را امتحان کنید.",
    },
    {
      varietySlug: "hashemi",
      guestName: "علیرضا رضایی",
      rating: 5,
      comment: "عطر و قد کشیدن دانه‌ها در پخت بی‌نظیر بود، کاملاً اصیل و نرم.",
    },
    {
      varietySlug: "hashemi",
      guestName: "زهرا سلیمانی",
      rating: 5,
      comment: "ری بسیار عالی و نرمی فوق‌العاده برای مهمانی و مجالس.",
    },
    {
      varietySlug: "domsiah",
      guestName: "امیرحسین ابراهیمی",
      rating: 5,
      comment: "از بهترین برنج‌های دمسیاه که تا بحال تهیه کردم، طعم و عطر بی‌نظیر.",
    },
    {
      varietySlug: "fajr",
      guestName: "مهدی صادقی",
      rating: 5,
      comment: "برای مصرف روزانه کیفیت بسیار خوب و قیمت کاملاً منصفانه و اقتصادی.",
    },
    {
      varietySlug: "fajr",
      guestName: "فاطمه حسینی",
      rating: 4,
      comment: "قد کشیدن خوب و مقاوم در برابر پخت، مناسب مصرف روزمره.",
    },
  ];

  for (const r of sampleReviews) {
    const v = await db.query.varieties.findFirst({
      where: eq(varieties.slug, r.varietySlug),
    });
    if (v) {
      const existing = await db
        .select({ id: reviews.id })
        .from(reviews)
        .where(sql`${reviews.varietyId} = ${v.id} and ${reviews.guestName} = ${r.guestName}`);
      if (existing.length === 0) {
        await db.insert(reviews).values({
          varietyId: v.id,
          guestName: r.guestName,
          rating: r.rating,
          comment: r.comment,
          isVerified: true,
          isPublished: true,
        });
      }
    }
  }

  for (const m of DEFAULT_SHIPPING_METHOD_ROWS) {
    const existing = await db
      .select({ id: shippingMethods.id })
      .from(shippingMethods)
      .where(eq(shippingMethods.code, m.code));
    if (existing.length === 0) {
      await db.insert(shippingMethods).values(m);
    }
  }

  for (const z of DEFAULT_SHIPPING_ZONE_ROWS) {
    const existing = await db
      .select({ id: shippingZones.id })
      .from(shippingZones)
      .where(eq(shippingZones.code, z.code));
    if (existing.length === 0) {
      await db.insert(shippingZones).values(z);
    }
  }

  const [counts] = await db
    .select({
      varieties: sql<string>`(select count(*) from ${varieties})`,
      lots: sql<string>`(select count(*) from ${lots})`,
      skus: sql<string>`(select count(*) from ${skus})`,
      guideArticles: sql<string>`(select count(*) from ${guideArticles})`,
      guideComments: sql<string>`(select count(*) from ${guideComments})`,
      reviews: sql<string>`(select count(*) from ${reviews})`,
      shippingMethods: sql<string>`(select count(*) from ${shippingMethods})`,
      shippingZones: sql<string>`(select count(*) from ${shippingZones})`,
    })
    .from(sql`(select 1) as t`);
  console.log("seeded:", counts);
}

await seed();
process.exit(0);
