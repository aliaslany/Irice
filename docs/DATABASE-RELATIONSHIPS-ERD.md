# معماری پایگاه داده و نمودار روابط موجودیت‌ها (ERD)

این سند مرجع فنی و جامع ساختار پایگاه داده، روابط کلیدهای خارجی، منطق آبشاری و انتشار تغییرات، و چرخه حیات داده‌ها در سامانه **آزدست (Irice)** است.

---

## ۱. نقشه کلان و نمودارهای ERD

### ۱.۱. نمودار روابط کاتالوگ، محموله‌ها و انبارداری (Catalog & Inventory ERD)

```mermaid
erDiagram
    varieties ||--o{ lots : "1:N (onDelete: RESTRICT)"
    varieties ||--o{ reviews : "1:N (onDelete: CASCADE)"
    varieties ||--o{ cart_items : "1:N (onDelete: RESTRICT)"
    
    lots ||--o{ skus : "1:N (onDelete: RESTRICT)"
    lots ||--o{ lot_certificates : "1:N (onDelete: CASCADE)"
    lots ||--o{ lot_price_history : "1:N (onDelete: CASCADE)"
    lots ||--o{ lot_media : "1:N (onDelete: CASCADE)"
    lots ||--o{ stock_movements : "1:N (onDelete: RESTRICT)"
    lots ||--o{ stock_reservations : "1:N (onDelete: RESTRICT)"
    lots ||--o{ pickup_location_inventory : "1:N (onDelete: CASCADE)"
    lots ||--o{ order_lines : "1:N (onDelete: RESTRICT)"

    skus ||--o{ order_lines : "1:N (onDelete: RESTRICT)"

    packaging_options ..o{ skus : "تولید الگوی اولیه (Decoupled Template)"

    varieties {
        uuid id PK
        varchar slug UK "نشانی یکتا در سایت"
        varchar name_fa "نام فارسی محصول"
        varchar name_en "نام انگلیسی"
        enum grain_type "نوع دانه (long, medium, ...)"
        boolean is_imported "برنج وارداتی یا داخلی"
        text summary_fa "خلاصه معرفی"
        text description_fa "توضیحات کامل و پخت"
        jsonb attributes "ویژگی‌های فنی محصول"
        varchar hero_image_url "تصویر اصلی"
        integer sort_order "ترتیب نمایش"
        boolean is_published "وضعیت انتشار"
        timestamp deleted_at "زمان حذف نرم"
    }

    lots {
        uuid id PK
        uuid variety_id FK "ارجاع به رقم برنج"
        varchar code UK "شناسه شناسنامه کیسه (مانند HSH-1405-07)"
        varchar origin_province "استان خاستگاه شالیزار"
        varchar origin_city "شهر / منطقه خاستگاه"
        varchar mill_name "نام کارخانه شالیکوبی"
        integer harvest_year "سال برداشت شمسی (۱۳۸۰-۱۵۰۰)"
        enum crop_cycle "چرخه کشت (first, ratoon, ...)"
        enum grade "درجه کیفی (momtaz, ...)"
        bigint price_per_kg_rial "قیمت فروش هر کیلوگرم (ریال)"
        bigint cost_per_kg_rial "بهای تمام‌شده هر کیلوگرم"
        integer quantity_on_hand_g "موجودی فیزیکی کل (گرم)"
        integer quantity_reserved_g "موجودی در حال رزرو سبدها (گرم)"
        numeric moisture_pct "درصد رطوبت آزمایشگاهی"
        numeric broken_grain_pct "درصد دانه شکسته"
        enum status "وضعیت (active, depleted, archived, ...)"
        text notes "یادداشت‌های داخلی و آزمایشگاه"
        timestamp deleted_at "زمان حذف نرم"
    }

    skus {
        uuid id PK
        uuid lot_id FK "ارجاع به محموله فیزیکی"
        integer pack_size_g "وزن بسته به گرم (1000, 5000, 10000, 20000)"
        bigint price_rial "قیمت مادی‌شده بسته (ریال)"
        bigint packaging_fee_rial "هزینه بسته‌بندی/گونی"
        varchar barcode "بارکد بسته"
        boolean is_active "قابل فروش بودن بسته"
        timestamp deleted_at "زمان حذف نرم"
    }

    packaging_options {
        uuid id PK
        varchar name_fa "عنوان قالب بسته (مانند کیسه متقال ۱۰ کیلویی)"
        integer weight_g UK "وزن بسته به گرم (یکتا)"
        varchar bag_material_fa "جنس کیسه (متقال سنتی، اسپان، ...)"
        bigint default_packaging_fee_rial "هزینه پیش‌فرض بسته‌بندی"
        integer sort_order "ترتیب نمایش در پنل و سایت"
        boolean is_active "فعال بودن برای محموله‌های جدید"
        timestamp deleted_at "زمان حذف نرم"
    }

    lot_price_history {
        uuid id PK
        uuid lot_id FK "محموله مربوطه"
        bigint price_per_kg_rial "قیمت هر کیلو در این تاریخ"
        timestamp effective_from "زمان اعمال قیمت"
        varchar changed_by "ثبت‌کننده تغییر قیمت"
    }

    stock_movements {
        uuid id PK
        uuid lot_id FK "محموله مربوطه"
        integer delta_g "تغییر موجودی (گرم مثبت یا منفی)"
        enum reason "دلیل (intake, recount, order_fulfill, ...)"
        varchar idempotency_key UK "کلید جلوگیری از ثبت دوباره"
    }
```

---

### ۱.۲. نمودار روابط بازرگانی، پرداخت و سفارش‌ها (Commerce & Fulfillment ERD)

```mermaid
erDiagram
    customers ||--o{ orders : "1:N (onDelete: RESTRICT)"
    customers ||--o{ reviews : "1:N (onDelete: RESTRICT)"
    customers ||--o{ return_requests : "1:N (onDelete: RESTRICT)"
    customers ||--o{ carts : "1:N (onDelete: SET NULL)"
    
    carts ||--o{ cart_items : "1:N (onDelete: CASCADE)"
    
    orders ||--o{ order_lines : "1:N (onDelete: CASCADE)"
    orders ||--o{ payments : "1:N (onDelete: RESTRICT)"
    orders ||--o{ return_requests : "1:N (onDelete: RESTRICT)"
    orders ||--o{ stock_reservations : "1:N (onDelete: SET NULL)"

    coupons ||--o{ orders : "1:N (onDelete: SET NULL)"
    pickup_locations ||--o{ orders : "1:N (onDelete: SET NULL)"
    pickup_locations ||--o{ pickup_location_inventory : "1:N (onDelete: CASCADE)"

    orders {
        uuid id PK
        varchar order_number UK "کد رهگیری انسانی سفارش (مانند IR-4F82K1)"
        uuid customer_id FK "مشتری ثبت‌کننده"
        varchar ship_recipient_name "نام گیرنده مرسوله"
        varchar ship_recipient_mobile "موبایل گیرنده"
        varchar ship_province "استان مقصد"
        varchar ship_city "شهر مقصد"
        text ship_line1 "نشانی دقیق پستی"
        varchar ship_postal_code "کد پستی ۱۰ رقمی"
        uuid coupon_id FK "کد تخفیف استفاده‌شده"
        enum delivery_method "روش تحویل (shipping, pickup)"
        uuid pickup_location_id FK "مرکز تحویل حضوری"
        varchar shipping_method "کد روش ارسال (post, tipax, ...)"
        varchar shipping_tracking_code "کد رهگیری پستی / بارنامه"
        enum status "وضعیت سفارش (pending_payment, paid, fulfilled, ...)"
        bigint subtotal_rial "جمع اقلام فاکتور"
        bigint shipping_fee_rial "هزینه ارسال"
        bigint discount_rial "مبلغ تخفیف"
        bigint total_rial "مبلغ نهایی قابل پرداخت"
        bigint total_weight_g "وزن کل مرسوله به گرم"
        timestamp paid_at "زمان پرداخت موفق"
        timestamp fulfilled_at "زمان تحویل به مشتری"
        timestamp deleted_at "زمان حذف نرم"
    }

    order_lines {
        uuid id PK
        uuid order_id FK "سفارش مادر"
        uuid variety_id FK "رقم برنج"
        uuid lot_id FK "محموله تخصیص‌یافته به روش FEFO"
        uuid sku_id FK "بسته‌بندی انتخاب‌شده"
        integer pack_size_g "وزن هر بسته"
        integer quantity "تعداد بسته"
        bigint unit_price_rial "قیمت منجمدشده هر بسته"
        bigint total_price_rial "مبلغ کل ردیف"
        varchar variety_name_fa "نام محصول در زمان خرید"
        varchar lot_code "کد شناسنامه محموله"
    }

    payments {
        uuid id PK
        uuid order_id FK "سفارش مربوطه"
        enum provider "درگاه (zarinpal, digipay, card_to_card)"
        enum status "وضعیت پرداخت (pending, paid, failed)"
        bigint amount_rial "مبلغ تراکنش به ریال"
        varchar ref_id "شماره پیگیری بانکی شاپرک"
        varchar authority "کد آتوریتی درگاه اینترنتی"
        timestamp paid_at "زمان تأیید و تسویه"
    }

    shipping_zones {
        uuid id PK
        varchar code UK "کد منطقه (مانند TEHRAN, GILAN, ISFAHAN, ...)"
        varchar label_fa "عنوان منطقه"
        text provinces_fa "استان‌های تحت پوشش"
        bigint base_fee_rial "کرایه پایه ورودی"
        bigint per_kg_rial "کرایه هر کیلوگرم وزن مرسوله"
        boolean is_active "فعال برای محاسبه"
        integer sort_order "ترتیب اولویت"
    }

    shipping_methods {
        uuid id PK
        varchar code UK "کد روش (post, tipax, courier, in_person)"
        varchar title_fa "عنوان روش ارسال"
        varchar estimated_days "مدت زمان تحویل"
        bigint extra_base_fee_rial "مبلغ مازاد پایه روش"
        bigint extra_per_kg_rial "مبلغ مازاد هر کیلو"
        bigint free_shipping_threshold_rial "سقف خرید برای ارسال رایگان"
        boolean is_freight "آیا پس‌کرایه است"
        boolean is_active "فعال بودن روش"
    }
```

---

## ۲. تبیین ساختار و ارتباط میان ۴ موجودیت اصلی

ارتباط میان `varieties`، `lots`، `skus` و `packaging_options` قلب طراحی معماری فروش برنج در سامانه آزدست است:

```
[ varieties (رقم برنج) ]
         │
         │ 1:N (محموله‌ها و پارت‌های شالیکوبی)
         ▼
    [ lots (محموله و انبار) ] ── (syncPackaging) ──◄ [ packaging_options (قالب‌های وزن) ]
         │                                              (الگوی وزن و جنس کیسه)
         │ 1:N (برش‌های بسته‌بندی قابل فروش)
         ▼
    [ skus (بسته‌بندی قابل فروش) ]
         │
         │ 1:N (انجماد در سبد و فاکتور)
         ▼
[ order_lines (ردیف سفارش) ]
```

### ۲.۱. ارقام برنج (`varieties`)
- **ماهیت:** این جدول نمایانگر **نام ژنتیکی و تجاری محصول** است (مانند «طارم هاشمی فریدونکنار»، «دمسیاه»، «فجر سوزنی»).
- **قانون بنیادی:** این جدول **فاقد هرگونه فیلد موجودی و فاقد فیلد قیمت** است. علت این است که در کشاورزی واقعی، محصول در طول سال در پارت‌های متفاوتی از شالیکوبی برداشت می‌شود که رطوبت، کیفیت و نرخ خرید متفاوتی دارند.
- **مسئولیت:** حاوی اسلاگ یکتا (`slug`) برای سئو، متن معرفی، راهنمای پخت، عکس شاخص (`heroImageUrl`) و متادیتا است.

### ۲.۲. محموله‌ها و شناسنامه‌ها (`lots`)
- **ماهیت:** نمایانگر **یک پارت فیزیکی مشخص از شالیکوبی** است (مانند کد شناسنامه `HSH-1405-07`).
- **مسئولیت انبارداری و قیمت پایه:**
  - موجودی فیزیکی کل برنج بر حسب گرم (`quantityOnHandG`) در محموله نگهداری می‌شود.
  - نرخ پایه فروش به صورت ریال بر کیلوگرم (`pricePerKgRial`) در محموله تعیین می‌شود.
  - موجودی رزروشده در سبدهای خرید نهایی‌نشده (`quantityReservedG`) مستقیماً روی محموله قفل می‌شود.
  - شرط کنترلی پایگاه داده: همواره `quantityReservedG <= quantityOnHandG` برقرار است تا فروش مازاد (Overselling) در سطح بانک اطلاعاتی غیرممکن باشد.

### ۲.۳. بسته‌بندی‌های قابل فروش (`skus`)
- **ماهیت:** کوچک‌ترین واحد قابل فروش در انبار (Stock Keeping Unit). ترکیب یک محموله و یک وزن بسته‌بندی است (مانند «کیسه ۱۰ کیلویی طارم هاشمی پارت HSH-1405-07»).
- **منطق قیمت‌گذاری مادی‌شده (Materialized Pricing):**
  - قیمت بسته در ستون `priceRial` مادی (ذخیره) می‌شود:
  $$\text{priceRial} = \operatorname{roundToDisplayStep}\left(\frac{\text{pricePerKgRial} \times \text{packSizeG}}{1000} + \text{packagingFeeRial}\right)$$
  - چرا قیمت در خواندن محاسبه نمی‌شود؟ تا تغییر نرخ هر کیلوگرم در آینده، صورت‌حساب‌ها یا سبدهای خرید گذشته را مخدوش نکند.
- **شاخص یکتا:** ترکیب `(lotId, packSizeG)` یکتا است. یک محموله نمی‌تواند دو SKU با وزن یکسان داشته باشد.

### ۲.۴. انواع بسته‌بندی و وزن‌ها (`packaging_options`)
- **ماهیت:** جدول قالب‌های استاندارد شرکت برای بسته‌بندی (مانند ۳۵۰ گرم نمونه، ۱ کیلو، ۲ کیلو، ۵ کیلو، ۱۰ کیلو، ۲۰ کیلو).
- **عدم وابستگی سخت (Decoupling):**
  - جدول `skus` به `packaging_options.id` کلید خارجی ندارد، بلکه صرفاً عدد وزن بر حسب گرم (`packSizeG`) را ذخیره می‌کند.
  - **چرا؟** اگر روزی جنس گونی کیسه ۱۰ کیلویی از «متقال» به «کنفی» تغییر کرد یا هزینه بسته‌بندی آن در قالب تغییر کرد، بسته‌بندی‌های قبلی و ردیف سفارش‌های تاریخی دستخوش تغییر نشوند.
  - این جدول نقش یک **مولد الگو (Template Generator)** را دارد: با ایجاد محموله فعال یا افزودن قالب جدید، متد `syncMissingLotSkus` بسته‌بندی‌های متناظر را برای محموله‌ها ایجاد می‌کند.

---

## ۳. تغییرات سلسله‌مراتبی و منطق پخش‌شوندگی (Cascading & Propagation)

### ۳.۱. تغییر قیمت هر کیلوگرم در محموله
هنگامی که مدیر قیمت هر کیلوگرم یک محموله (`pricePerKgRial`) را در کنسول ویرایش می‌کند:
1. سامانه تاریخچه نرخ جدید را همراه با نام مدیر در `lot_price_history` درج می‌کند.
2. تمام SKUهای فعال و حذف‌نشده متصل به آن محموله استخراج می‌شوند.
3. قیمت تک‌تک SKUها با فرمول بالا و با حفظ هزینه اختصاصی گونی (`packagingFeeRial`) بازتعریف و آپدیت می‌شود.
4. سفارش‌های ثبت‌شده قبلی هرگز تغییر نمی‌کنند، زیرا ردیف سفارش‌ها (`order_lines`) قیمت لحظه خرید را منجمد کرده‌اند.

### ۳.۲. کاهش و افزایش موجودی انبار
- تغییر ستون `quantityOnHandG` در محموله، به صورت تراکنشی یک رکورد در `stock_movements` درج می‌کند که مشخص می‌کند این جابه‌جایی کسری بوده‌است یا ورودی بار از شالیکوبی.
- هنگام ثبت سفارش توسط مشتری، موجودی محموله از طریق `stock_reservations` رزرو شده و `quantityReservedG` افزایش می‌یابد. پس از واریز موفق وجه، موجودی از `quantityOnHandG` کسر و رزرو آزاد می‌شود.

### ۳.۳. همگام‌سازی بسته‌بندی‌ها (`syncMissingLotSkus`)
- با ایجاد یک محموله فعال جدید یا فعال‌سازی یک قالب در `packaging_options`، سیستم بررسی می‌کند کدام وزن‌های الگو در SKUهای آن محموله وجود ندارند و به صورت خودکار و امن (با دستور `ON CONFLICT DO NOTHING`) بسته‌های جدید را تولید می‌نماید.

---

## ۴. ریشه‌یابی خطای تداخل بسته‌بندی (کیسه ۲۰ کیلویی) و راه‌حل نهایی

### ۴.۱. شرح ریشه مشکل
1. در جدول `packaging_options` ستون `weightG` دارای شاخص سراسری `UNIQUE` در PostgreSQL است.
2. رکوردهای بسته‌بندی در تاریخ ۲۰۲۶/۱۰/۱۹ به صورت منطقی حذف (Soft Delete) شده بودند و ستون `deletedAt` آنها پر شده بود (از جمله رکورد ۲۰,۰۰۰ گرم).
3. فیلتر پیش‌فرض لیست پنل ادمین رکوردهای حذف‌شده را پنهان می‌کرد (`deleted_at IS NULL`). بنابراین مدیر در صفحه هیچ کیسه ۲۰ کیلویی نمی‌دید.
4. با زدن دکمه «افزودن بسته‌بندی» و وارد کردن وزن ۲۰۰۰۰، موتور پایگاه‌داده خطای تداخل یکتا صادر می‌کرد و پنل پیام زیر را نشان می‌داد:
   > این وزن بسته‌بندی قبلاً تعریف شده است. لطفاً وزن دیگری تعیین کنید.
5. مدیر به دلیل پنهان بودن رکورد حذف‌شده، دچار سردرگمی می‌شد.

### ۴.۲. اصلاحات ساختاری انجام‌شده
1. **بازیابی پایگاه داده:** تمام رکوردهای حذف‌شده بسته‌بندی در دیتابیس عملیاتی بازیابی و فعال شدند.
2. **ارتقای لیست کنسول ادمین (`filterDefaultValues={{ isDeleted: "all" }}`):** طبق دستور، کلیه رکوردهای موجود (جاری و زباله‌دان) به طور شفاف در لیست نمایش داده می‌شوند و وضعیت حذف با برچسب مشخص است.
3. **مکانیزم بازیابی خودکار در درج (Auto-Revive on Collision):** متد `createConsolePackagingOption` و `createConsoleSku` اصلاح شدند؛ به طوری که اگر کاربری وزنی را وارد کند که قبلاً در سطل زباله ثبت شده، به جای پرتاب خطای دیتابیس، همان رکورد قدیمی به صورت هوشمند از سطل زباله بازیابی و با مقادیر جدید مدیر بروزرسانی می‌شود.
4. **بهبود نگاشت خطاهای یکتا (`uniqueViolationToValidationError`):** تداخل‌های کلیدهای ترکیبی SKU و محموله اکنون مستقیماً به فیلد مربوطه در فرم با توضیحات فارسی راهنما متصل می‌شوند.
5. **ایمن‌سازی فیلدهای اعشاری و تصویر:** فیلدهای رطوبت و شکستگی محموله در صورت خالی شدن به `null` تبدیل می‌شوند تا از خطای نحوی دیتابیس جلوگیری شود و اعتبارسنجی تصویر اصلی اسلاگ نیز مقادیر خالی را بدون خطا می‌پذیرد.
