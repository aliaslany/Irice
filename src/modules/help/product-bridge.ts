import type { GuideArticle } from "./guide-data";
import type { VarietyCard } from "../catalog/queries";
import type { FaqItem } from "../seo/structured-data";
import { toPersianDigits } from "../../globals/digits";
import { RETURN_WINDOW_DAYS } from "../returns/eligibility";

/**
 * Matches editorial guides to the most relevant in-stock varieties so readers
 * learning about rice authenticity, cooking, or grain profiles can buy directly.
 */
export function matchVarietiesForGuide(
  article: Pick<GuideArticle, "slug" | "title" | "summary" | "category">,
  cards: ReadonlyArray<VarietyCard>,
  limit = 3,
): VarietyCard[] {
  const inStockCards = cards.filter((c) => c.inStock);
  const pool = inStockCards.length > 0 ? inStockCards : [...cards];
  if (pool.length === 0) return [];

  const text = `${article.slug} ${article.title} ${article.summary} ${article.category}`.toLowerCase();

  const scored = pool.map((card) => {
    const vText = `${card.variety.nameFa} ${card.variety.slug} ${card.variety.summaryFa ?? ""}`.toLowerCase();
    let score = card.inStock ? 20 : 0;

    if ((text.includes("دمسیاه") || text.includes("domsiah")) && (vText.includes("دمسیاه") || vText.includes("صدری"))) {
      score += 50;
    }
    if ((text.includes("طارم") || text.includes("هاشمی") || text.includes("tarom")) && (vText.includes("طارم") || vText.includes("هاشمی"))) {
      score += 50;
    }
    if ((text.includes("فجر") || text.includes("fajr") || text.includes("ندا")) && (vText.includes("فجر") || vText.includes("ندا"))) {
      score += 50;
    }
    if ((text.includes("سورت") || text.includes("sorting")) && vText.includes("سورت")) {
      score += 35;
    }
    if (text.includes("نیم") && ["nim_daneh", "laasheh", "sar_laasheh"].includes(card.variety.grainType)) {
      score += 40;
    }
    // Readers evaluating authenticity / cooking quality convert best when a small trial pack exists.
    if (card.availablePackSizesG.some((w) => w < 1000)) {
      score += 8;
    }
    // Prefer whole-grain flagship bags ahead of broken grades for general guides unless guide focuses on broken.
    if (!["nim_daneh", "laasheh"].includes(card.variety.grainType)) {
      score += 4;
    }

    return { card, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.card);
}

const SLUG_FAQS: Record<string, readonly FaqItem[]> = {
  "how-to-identify-fake-rice": [
    {
      question: "مطمئن‌ترین راه تشخیص برنج اصل شمال از برنج مخلوط چیست؟",
      answer:
        "علاوه بر بررسی یکدستی ظاهر و شفافیت دانه، مطمئن‌ترین آزمون «پخت نمونه کوچک» و بررسی بوی طبیعی پیش از جوش‌آمدن کامل آب است؛ برنج اسانس‌زده بوی تند مصنوعی می‌دهد که بلافاصله پس از آبکش‌کردن می‌پرد.",
    },
    {
      question: "چگونه بدون ریسک خرید ۱۰ کیلویی کیفیت برنج «از دست» را امتحان کنم؟",
      answer:
        "برای اکثر ارقام فروشگاه امکان سفارش «پک تست پخت خانگی» زیر ۱ کیلوگرم با ارسال پستی کم‌هزینه فراهم شده و همچنین همه سفارش‌ها دارای ۱۰ روز ضمانت بازگشت پخت هستند.",
    },
  ],
  "kateh-vs-abkesh-scientific-guide": [
    {
      question: "برای حفظ عطر و املاح برنج ایرانی پخت کته بهتر است یا آبکش؟",
      answer:
        "در پخت کته تمامی ویتامین‌های گروه B، املاح و ترکیبات معطر فرّار برنج داخل دانه باقی می‌مانند؛ اما برای مهمانی‌های رسمی و زمانی که قدکشیدن حداکثری دانه مدنظر است، آبکش با زمان جوش کوتاه گزینه مناسبی است.",
    },
    {
      question: "زمان مناسب خیساندن برنج ایرانی پیش از پخت چقدر است؟",
      answer:
        "برنج تازه برداشت نیاز به ۱ تا ۲ ساعت و برنج کهنه‌تر (استراحت‌کرده) نیاز به ۲ تا ۴ ساعت خیساندن در آب ولرم و نمک دارد.",
    },
  ],
  "domsiah-rice-complete-profile": [
    {
      question: "ویژگی متمایز برنج صدری دمسیاه گیلان چیست؟",
      answer:
        "دمسیاه با دانه باریک و کشیده پس از پخت بسیار قد می‌کشد، عطر ملایم و اصیلی دارد و بافت آن حتی تا ۲۴ ساعت پس از پخت نرم و خوش‌خوراک باقی می‌ماند.",
    },
    {
      question: "کد شناسنامه محموله دمسیاه چه اطلاعاتی نشان می‌دهد؟",
      answer:
        "در صفحه شناسنامه محموله می‌توانید شهر مبدأ، شالیکوبی، سال برداشت، درصد دانه شکسته و روند شفاف قیمت همان محموله را مشاهده کنید.",
    },
  ],
  "tarom-hashemi-characteristics-and-cooking": [
    {
      question: "بهترین منطقه کشت برنج طارم هاشمی کجاست؟",
      answer:
        "اراضی آبرفتی فریدونکنار در مازندران و آستانه‌اشرفیه و رشت در گیلان با خاک غنی و شرایط اقلیمی خاص، باکیفیت‌ترین محصول طارم و هاشمی شمال را تولید می‌کنند.",
    },
    {
      question: "آیا برنج طارم هاشمی برای پخت کته مناسب‌تر است یا چلو؟",
      answer:
        "به هر دو روش عالی درمی‌آید؛ در کته حداکثر عطر طبیعی آن حفظ می‌شود و در چلو مجلسی با دانه‌های قدکشیده و مجزا سرو می‌گردد.",
    },
  ],
  "rice-weevil-prevention-natural-remedies": [
    {
      question: "چرا هرگز نباید از قرص برنج برای جلوگیری از شپشک استفاده کرد؟",
      answer:
        "قرص برنج حاوی فسفید آلومینیوم است که گاز بسیار سمی و کشنده فسفین آزاد می‌کند؛ برای نگهداری خانگی باید فقط از روش‌های کاملاً طبیعی مانند سیر خشک، برگ بو، میخک و ظروف خشک و خنک استفاده شود.",
    },
    {
      question: "بهترین ظرف و دما برای نگهداری کیسه برنج در منزل چیست؟",
      answer:
        "محیط خشک، تاریک و خنک (زیر ۲۰ درجه سانتی‌گراد) روی پالت یا دور از کف نم‌دار، ترجیحاً درون کیسه‌های پارچه‌ای متقال تنفس‌پذیر یا ظروف درب‌دار شیشه‌ای و فلزی.",
    },
  ],
  "fajr-rice-economic-premium-choice": [
    {
      question: "آیا برنج فجر ایرانی است یا وارداتی؟",
      answer:
        "برنج فجر صددرصد ایرانی و اصلاح‌شده در موسسه تحقیقات برنج کشور (آمل) با دانه شمشیری و ظاهر خوش‌قد است و هیچ ارتباطی با برنج‌های هندی یا پاکستانی ندارد.",
    },
    {
      question: "فرق برنج فجر سورت لیزری و سورت‌نشده چیست؟",
      answer:
        "مدل سورت لیزری تمام دانه‌های زرد، شکسته و ناهمسان را با سنسور نوری جدا کرده و برای سرو یکدست عالی است؛ مدل بوجاری بدون کالر سورت اقتصادی‌تر و مناسب پخت روزمره است.",
    },
  ],
};

/**
 * Generates contextual FAQs for any guide article so Google FAQPage JSON-LD
 * always mirrors visible customer Q&As without repeating boilerplate everywhere.
 */
export function buildGuideFaqs(article: Pick<GuideArticle, "slug" | "title" | "category">): FaqItem[] {
  const specific = SLUG_FAQS[article.slug];
  if (specific && specific.length > 0) {
    return [...specific];
  }
  const daysFa = toPersianDigits(String(RETURN_WINDOW_DAYS));
  return [
    {
      question: `چگونه بر اساس «${article.title}» بهترین برنج را از دست انتخاب کنم؟`,
      answer:
        "در صفحه هر محصول می‌توانید نوع دانه، خاستگاه شهر مبدأ، سال برداشت، درصد رطوبت و قیمت هر کیلوگرم را بررسی کرده و در صورت وجود پک تست پخت خانگی ابتدا کیفیت پخت را در منزل تست کنید.",
    },
    {
      question: "آیا خرید مستقیم برنج از فروشگاه از دست شامل ضمانت پخت است؟",
      answer: `بله، تمامی محموله‌های ارائه‌شده با شناسنامه اصالت و ${daysFa} روز ضمانت بازگشت بی‌قیدوشرط از زمان تحویل عرضه می‌شوند.`,
    },
  ];
}
