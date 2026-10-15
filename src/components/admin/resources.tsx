"use client";

import { Alert, Box, Typography } from "@mui/material";
import {
  ArrayField, ArrayInput, BooleanField, BooleanInput, Create, Datagrid, Edit, EditButton,
  FunctionField, ImageField, List, NullableBooleanInput, NumberField, NumberInput, SaveButton,
  SelectInput, Show, SimpleForm, SimpleFormIterator, SimpleShowLayout, TabbedShowLayout,
  TextField, TextInput, Toolbar, email, maxLength, minLength, number, required,
  useRecordContext, type RaRecord,
} from "react-admin";
import { ImageUploadInput } from "./ImageUploadInput";
import { OrderOperations, PaymentOperations, ReturnOperations } from "./actions";
import {
  JsonField, PersianDateField, ResponsiveRows, StatusField, TomanField, WeightField,
  formatToman, grainChoices, lotStatuses, orderStatuses, paymentStatuses, returnStatuses, roleChoices, statusNames,
} from "./fields";

function SaveOnlyToolbar() {
  return <Toolbar><SaveButton /></Toolbar>;
}

const search = (label: string) => <TextInput key="q" source="q" label={label} alwaysOn />;
const mobileStyle = { direction: "ltr", display: "inline-block" };

const slugValidator = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value ?? "")
  ? undefined : "نشانی باید از حروف کوچک انگلیسی، عدد و خط تیره تشکیل شود.";
const imageValidator = (value?: string) => !value || /^(https:\/\/|\/[^/])/.test(value)
  ? undefined : "نشانی تصویر باید با https:// یا / شروع شود.";
const attributeValidator = (value?: { key: string; value: string }[]) => {
  const keys = (value ?? []).map((row) => row.key?.trim());
  return new Set(keys).size === keys.length ? undefined : "نام ویژگی‌ها نباید تکراری باشد.";
};

function varietyData(data: RaRecord) {
  const fields = ["slug", "nameFa", "nameEn", "grainType", "isImported", "summaryFa", "descriptionFa", "heroImageUrl", "sortOrder", "isPublished"];
  const result = Object.fromEntries(fields.map((field) => [field, data[field]]));
  result.attributes = Object.fromEntries((data.attributeRows ?? []).map((row: { key: string; value: string }) => [row.key.trim(), row.value]));
  return result;
}

function VarietyForm() {
  const record = useRecordContext();
  const attributes = Object.entries(record?.attributes ?? {}).map(([key, value]) => ({ key, value }));
  return <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ grainType: "long", isImported: false, isPublished: false, sortOrder: 0 }}>
    <Alert severity="info" sx={{ mb: 2 }}>انتشار یا ویرایش محصول پس از ذخیره در سایت اعمال می‌شود. قیمت و موجودی به محموله وابسته‌اند.</Alert>
    <TextInput source="nameFa" label="نام فارسی" validate={[required(), maxLength(128)]} fullWidth />
    <TextInput source="slug" label="نشانی محصول" helperText="مثال: tarom-hashemi" validate={[required(), maxLength(64), slugValidator]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
    <TextInput source="nameEn" label="نام انگلیسی" validate={maxLength(128)} fullWidth />
    <SelectInput source="grainType" label="نوع دانه" choices={grainChoices} validate={required()} />
    <BooleanInput source="isImported" label="برنج وارداتی" />
    <TextInput source="summaryFa" label="خلاصه معرفی" multiline minRows={2} fullWidth />
    <TextInput source="descriptionFa" label="توضیحات کامل" multiline minRows={6} fullWidth />
    <TextInput source="heroImageUrl" label="نشانی تصویر اصلی" helperText="نشانی تصویر آپلودشده یا لینک کامل HTTPS" validate={imageValidator} fullWidth sx={{ "& input": { direction: "ltr" } }} />
    <ImageUploadInput />
    <ImageField source="heroImageUrl" label="پیش‌نمایش تصویر فعلی" sx={{ "& img": { maxWidth: "100%", objectFit: "contain" } }} />
    <ArrayInput source="attributeRows" label="ویژگی‌ها و راهنمای پخت" defaultValue={attributes} validate={attributeValidator}>
      <SimpleFormIterator inline>
        <TextInput source="key" label="نام ویژگی" helperText="مثلاً زمان پخت" validate={required()} />
        <TextInput source="value" label="مقدار" helperText="مثلاً ۲۰ دقیقه" validate={required()} />
      </SimpleFormIterator>
    </ArrayInput>
    <NumberInput source="sortOrder" label="ترتیب نمایش" validate={[required(), number()]} step={1} />
    <BooleanInput source="isPublished" label="انتشار در سایت" />
  </SimpleForm>;
}

export function VarietyList() {
  return <List title="محصولات و محتوا" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
    filters={[search("جست‌وجوی نام یا نشانی"), <NullableBooleanInput key="published" source="isPublished" label="انتشار در سایت" />]}>
    <ResponsiveRows rowClick="edit" primary={(record) => record.nameFa} secondary={(record) => record.isPublished ? "منتشرشده" : "پیش‌نویس"}>
      <TextField source="nameFa" label="نام محصول" />
      <TextField source="slug" label="نشانی" sx={mobileStyle} />
      <FunctionField source="grainType" label="نوع دانه" sortable={false} render={(record) => grainChoices.find((choice) => choice.id === record.grainType)?.name} />
      <BooleanField source="isPublished" label="منتشرشده" />
      <NumberField source="sortOrder" label="ترتیب" locales="fa-IR" />
      <PersianDateField source="updatedAt" label="آخرین ویرایش" />
      <EditButton label="ویرایش" />
    </ResponsiveRows>
  </List>;
}

export function VarietyEdit() {
  return <Edit title="ویرایش محتوای محصول" mutationMode="pessimistic" transform={varietyData}><VarietyForm /></Edit>;
}
export function VarietyCreate() {
  return <Create title="محصول جدید" transform={varietyData}><VarietyForm /></Create>;
}

function LotCodingAside() {
  return (
    <Box sx={{ width: 280, ml: 2, display: { xs: "none", md: "block" } }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>🏷️ کدگذاری محموله و کیسه:</Typography>
        <Typography variant="caption" sx={{ display: "block", mb: 1, fontFamily: "monospace", direction: "ltr", fontWeight: 700, color: "primary.main" }}>
          [رقم]-[سال]-[نوبت پارت]
        </Typography>
        <Typography variant="caption" sx={{ display: "block", color: "text.secondary", lineHeight: 1.7 }}>
          نمونه: <strong>HSH-1405-07</strong>
          <br />
          این کد شناسنامه روی هر کیسه چاپ شده و اسکن QR آن، خاستگاه، آزمون رطوبت و گواهی سلامت محموله را در آدرس <code>/lot/[code]</code> باز می‌کند.
        </Typography>
      </Alert>
    </Box>
  );
}

export function LotList() {
  return <List title="محموله‌ها و موجودی" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    aside={<LotCodingAside />}
    filters={[search("جست‌وجوی کد محموله یا خاستگاه"), <SelectInput key="status" source="status" label="وضعیت" choices={lotStatuses} />]}>
    <ResponsiveRows primary={(record) => record.code} secondary={(record) => `${record.originProvince}، ${record.originCity} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="code" label="کد محموله" sx={mobileStyle} />
      <TextField source="varietyNameFa" label="محصول" sortable={false} />
      <TextField source="originCity" label="خاستگاه" sortable={false} />
      <NumberField source="harvestYear" label="سال برداشت شمسی" locales="fa-IR" options={{ useGrouping: false }} />
      <TomanField source="pricePerKgRial" label="قیمت هر کیلوگرم" />
      <WeightField source="quantityOnHandG" label="موجودی کل" />
      <WeightField source="quantityReservedG" label="رزروشده" />
      <StatusField />
    </ResponsiveRows>
  </List>;
}

export function LotShow() {
  return <Show title="جزئیات محموله"><SimpleShowLayout>
    <TextField source="code" label="کد محموله" sx={mobileStyle} />
    <TextField source="varietyNameFa" label="محصول" />
    <TextField source="originProvince" label="استان" /><TextField source="originCity" label="شهر" />
    <TextField source="millName" label="کارخانه" />
    <NumberField source="harvestYear" label="سال برداشت شمسی" locales="fa-IR" options={{ useGrouping: false }} />
    <FunctionField source="cropCycle" label="چرخه کشت" render={(record) => record.cropCycle === "first" ? "کشت اول" : "کشت دوم"} />
    <FunctionField source="grade" label="درجه" render={(record) => ({ momtaz: "ممتاز", darajeh_yek: "درجه یک", darajeh_do: "درجه دو", daneh_shekasteh: "دانه شکسته" }[record.grade as string] ?? record.grade)} />
    <TextField source="moisturePct" label="درصد رطوبت" /><TextField source="brokenGrainPct" label="درصد شکستگی" />
    <TomanField source="pricePerKgRial" label="قیمت هر کیلوگرم" />
    <WeightField source="quantityOnHandG" label="موجودی کل" /><WeightField source="quantityReservedG" label="موجودی رزروشده" />
    <FunctionField label="موجودی قابل فروش" render={(record) => `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format((record.quantityOnHandG - record.quantityReservedG) / 1000)} کیلوگرم`} />
    <StatusField /><PersianDateField source="receivedAt" label="زمان دریافت" />
    <TextField source="notes" label="یادداشت" sx={{ whiteSpace: "pre-wrap" }} />
  </SimpleShowLayout></Show>;
}

export function SkuList() {
  return <List title="بسته‌بندی‌ها" sort={{ field: "packSizeG", order: "ASC" }} exporter={false}
    filters={[search("جست‌وجوی بارکد"), <NullableBooleanInput key="active" source="isActive" label="فعال" />]}>
    <ResponsiveRows primary={(record) => `${new Intl.NumberFormat("fa-IR").format(record.packSizeG / 1000)} کیلوگرم`} secondary={(record) => formatToman(record.priceRial)}>
      <TextField source="lotCode" label="محموله" sx={mobileStyle} sortable={false} />
      <WeightField source="packSizeG" label="وزن بسته" />
      <TomanField source="priceRial" label="قیمت بسته" />
      <TextField source="barcode" label="بارکد" sx={mobileStyle} sortable={false} />
      <BooleanField source="isActive" label="فعال" />
    </ResponsiveRows>
  </List>;
}

export function SkuShow() {
  return <Show title="جزئیات بسته‌بندی"><SimpleShowLayout>
    <TextField source="lotCode" label="کد محموله" sx={mobileStyle} />
    <TextField source="varietyNameFa" label="محصول" />
    <WeightField source="packSizeG" label="وزن بسته" /><TomanField source="priceRial" label="قیمت بسته" />
    <TomanField source="packagingFeeRial" label="هزینه بسته‌بندی" />
    <TextField source="barcode" label="بارکد" sx={mobileStyle} /><BooleanField source="isActive" label="فعال" />
  </SimpleShowLayout></Show>;
}

export function OrderList() {
  return <List title="سفارش‌ها" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("شماره سفارش، نام یا موبایل گیرنده"), <SelectInput key="status" source="status" label="وضعیت سفارش" choices={orderStatuses} />]}>
    <ResponsiveRows primary={(record) => record.orderNumber} secondary={(record) => `${record.shipRecipientName} · ${formatToman(record.totalRial)} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} />
      <TextField source="shipRecipientName" label="گیرنده" sortable={false} />
      <TextField source="shipRecipientMobile" label="موبایل" sx={mobileStyle} sortable={false} />
      <TomanField source="totalRial" label="مبلغ کل" />
      <StatusField /><PersianDateField source="createdAt" label="ثبت سفارش" />
    </ResponsiveRows>
  </List>;
}

export function OrderShow() {
  return <Show title="جزئیات سفارش"><>
    <OrderOperations />
    <TabbedShowLayout>
      <TabbedShowLayout.Tab label="سفارش و اقلام">
        <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} /><StatusField />
        <PersianDateField source="createdAt" label="ثبت سفارش" /><PersianDateField source="paidAt" label="پرداخت" />
        <PersianDateField source="fulfilledAt" label="تکمیل سفارش" />
        <TomanField source="subtotalRial" label="جمع اقلام" /><TomanField source="shippingFeeRial" label="هزینه ارسال" />
        <TomanField source="discountRial" label="تخفیف" /><TomanField source="totalRial" label="مبلغ کل" />
        <WeightField source="totalWeightG" label="وزن کل" />
        <ArrayField source="lines" label="اقلام ثبت‌شده در سفارش">
          <Datagrid bulkActionButtons={false} sx={{ overflowX: "auto" }}>
            <TextField source="varietyNameFa" label="محصول" /><TextField source="lotCode" label="محموله" sx={mobileStyle} />
            <WeightField source="packSizeG" label="وزن بسته" /><NumberField source="packs" label="تعداد بسته" locales="fa-IR" />
            <TomanField source="unitPriceRial" label="قیمت هر بسته" /><TomanField source="lineTotalRial" label="جمع" />
          </Datagrid>
        </ArrayField>
      </TabbedShowLayout.Tab>
      <TabbedShowLayout.Tab label="گیرنده و نشانی">
        <TextField source="shipRecipientName" label="نام گیرنده" />
        <TextField source="shipRecipientMobile" label="موبایل" sx={mobileStyle} />
        <TextField source="shipProvince" label="استان" /><TextField source="shipCity" label="شهر" />
        <TextField source="shipLine1" label="نشانی هنگام ثبت سفارش" sx={{ whiteSpace: "pre-wrap" }} />
        <TextField source="shipPostalCode" label="کد پستی" sx={mobileStyle} />
      </TabbedShowLayout.Tab>
    </TabbedShowLayout>
  </></Show>;
}

export function PaymentList() {
  return <List title="تراکنش‌های پرداخت" sort={{ field: "requestedAt", order: "DESC" }} exporter={false}
    filters={[search("شماره مرجع یا شناسه پرداخت"), <SelectInput key="status" source="status" label="وضعیت پرداخت" choices={paymentStatuses} />]}>
    <ResponsiveRows primary={(record) => record.orderNumber ?? record.refId ?? "تراکنش"} secondary={(record) => `${formatToman(record.amountRial)} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} sortable={false} />
      <TomanField source="amountRial" label="مبلغ" /><StatusField />
      <FunctionField source="provider" label="درگاه" render={(record) => record.provider === "zarinpal" ? "زرین‌پال" : "آزمایشی"} />
      <TextField source="refId" label="شماره مرجع" sx={mobileStyle} sortable={false} />
      <PersianDateField source="requestedAt" label="زمان درخواست" />
    </ResponsiveRows>
  </List>;
}

export function PaymentShow() {
  return <Show title="جزئیات تراکنش"><>
    <PaymentOperations />
    <SimpleShowLayout>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} />
      <TomanField source="amountRial" label="مبلغ تراکنش" /><StatusField />
      <FunctionField source="provider" label="درگاه" render={(record) => record.provider === "zarinpal" ? "زرین‌پال" : "آزمایشی"} />
      <TextField source="authority" label="شناسه درخواست درگاه" sx={{ ...mobileStyle, overflowWrap: "anywhere" }} />
      <TextField source="refId" label="شماره مرجع پرداخت" sx={mobileStyle} />
      <TextField source="failureReason" label="دلیل خطا" sx={{ whiteSpace: "pre-wrap" }} />
      <PersianDateField source="requestedAt" label="زمان درخواست" /><PersianDateField source="verifiedAt" label="زمان بررسی" />
    </SimpleShowLayout>
  </></Show>;
}

export function ReturnList() {
  return <List title="درخواست‌های مرجوعی" sort={{ field: "requestedAt", order: "DESC" }} exporter={false}
    filters={[search("جست‌وجوی دلیل درخواست"), <SelectInput key="status" source="status" label="وضعیت" choices={returnStatuses} />]}>
    <ResponsiveRows primary={(record) => record.orderNumber ?? "درخواست مرجوعی"} secondary={(record) => `${record.reason} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} sortable={false} />
      <TextField source="reason" label="دلیل درخواست" sortable={false} /><StatusField />
      <TomanField source="refundRial" label="مبلغ ثبت‌شده مرجوعی" sortable={false} />
      <PersianDateField source="requestedAt" label="زمان درخواست" />
    </ResponsiveRows>
  </List>;
}

export function ReturnShow() {
  return <Show title="بررسی درخواست مرجوعی"><>
    <ReturnOperations />
    <SimpleShowLayout>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} /><StatusField />
      <TextField source="reason" label="دلیل مشتری" sx={{ whiteSpace: "pre-wrap" }} />
      <TextField source="resolutionNote" label="توضیح تصمیم" sx={{ whiteSpace: "pre-wrap" }} />
      <TomanField source="refundRial" label="مبلغ ثبت‌شده مرجوعی (بازپرداخت جداگانه)" />
      <PersianDateField source="requestedAt" label="زمان درخواست" /><PersianDateField source="resolvedAt" label="زمان رسیدگی" />
    </SimpleShowLayout>
  </></Show>;
}

export function ReviewList() {
  return <List title="نظرات مشتریان" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("جست‌وجوی متن نظر"), <NullableBooleanInput key="published" source="isPublished" label="منتشرشده" />]}>
    <ResponsiveRows rowClick="edit" primary={(record) => record.varietyNameFa ?? "نظر مشتری"} secondary={(record) => record.comment ?? "بدون متن"}>
      <TextField source="varietyNameFa" label="محصول" sortable={false} />
      <NumberField source="rating" label="امتیاز از ۵" locales="fa-IR" />
      <TextField source="comment" label="متن نظر" sortable={false} /><BooleanField source="isPublished" label="منتشرشده" />
      <PersianDateField source="createdAt" label="ثبت نظر" /><EditButton label="بررسی" />
    </ResponsiveRows>
  </List>;
}

export function ReviewEdit() {
  return <Edit title="انتشار نظر مشتری" mutationMode="pessimistic" transform={(data) => ({ isPublished: data.isPublished })}>
    <SimpleForm toolbar={<SaveOnlyToolbar />}>
      <TextField source="varietyNameFa" label="محصول" />
      <Typography variant="body2" sx={{ mb: 2 }}>متن و امتیاز مشتری محفوظ می‌ماند؛ فقط وضعیت انتشار را تغییر دهید.</Typography>
      <NumberField source="rating" label="امتیاز از ۵" locales="fa-IR" />
      <Box sx={{ my: 2 }}><TextField source="comment" label="متن نظر" sx={{ whiteSpace: "pre-wrap" }} /></Box>
      <BooleanInput source="isPublished" label="انتشار در سایت" />
    </SimpleForm>
  </Edit>;
}

export function CustomerList() {
  return <List title="مشتریان" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("نام یا شماره موبایل مشتری")]}>
    <ResponsiveRows primary={(record) => record.displayName || "مشتری"} secondary={(record) => record.mobile}>
      <TextField source="displayName" label="نام" emptyText="ثبت نشده" />
      <TextField source="mobile" label="موبایل" sx={mobileStyle} />
      <PersianDateField source="createdAt" label="تاریخ عضویت" />
    </ResponsiveRows>
  </List>;
}

export function CustomerShow() {
  return <Show title="اطلاعات مشتری"><SimpleShowLayout>
    <TextField source="displayName" label="نام" emptyText="ثبت نشده" />
    <TextField source="mobile" label="موبایل" sx={mobileStyle} />
    <PersianDateField source="createdAt" label="تاریخ عضویت" />
    <FunctionField label="سفارش‌های مشتری" render={(record) => <a
      href={`#/orders?${new URLSearchParams({ filter: JSON.stringify({ customerId: record.id }) })}`}
      style={{ color: "#3f6b3a", textDecoration: "underline" }}>
      مشاهده سفارش‌های این مشتری
    </a>} />
  </SimpleShowLayout></Show>;
}

export function UserList() {
  return <List title="حساب‌های مدیران" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("نام یا ایمیل مدیر"), <SelectInput key="role" source="role" label="نقش" choices={roleChoices} />]}>
    <ResponsiveRows rowClick="edit" primary={(record) => record.name} secondary={(record) => record.email}>
      <TextField source="name" label="نام" /><TextField source="email" label="ایمیل" sx={mobileStyle} />
      <FunctionField source="role" label="نقش" render={(record) => roleChoices.find((choice) => choice.id === record.role)?.name} />
      <BooleanField source="isActive" label="فعال" /><PersianDateField source="createdAt" label="تاریخ ایجاد" />
      <EditButton label="ویرایش" />
    </ResponsiveRows>
  </List>;
}

function userData(data: RaRecord) {
  const result: Record<string, unknown> = { name: data.name, email: data.email, role: data.role, isActive: data.isActive };
  if (data.password) result.password = data.password;
  return result;
}

function UserForm({ creating = false }: { creating?: boolean }) {
  return <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ role: "content", isActive: true }}>
    <Alert severity="info" sx={{ mb: 2 }}>برای هر همکار حساب جداگانه بسازید. مدیر محتوا به تراکنش‌ها دسترسی ندارد؛ مسئول مالی امکان تأیید دستی پرداخت ندارد.</Alert>
    <TextInput source="name" label="نام مدیر" validate={[required(), maxLength(128)]} fullWidth />
    <TextInput source="email" label="ایمیل ورود" type="email" validate={[required(), email()]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
    <SelectInput source="role" label="نقش" choices={roleChoices} validate={required()} />
    <TextInput source="password" label={creating ? "رمز عبور" : "رمز عبور جدید"} type="password"
      autoComplete="new-password" helperText={creating ? "حداقل ۱۲ کاراکتر" : "برای حفظ رمز فعلی، این کادر را خالی بگذارید."}
      validate={creating ? [required(), minLength(12)] : minLength(12)} fullWidth />
    <BooleanInput source="isActive" label="حساب فعال" />
  </SimpleForm>;
}

export function UserCreate() {
  return <Create title="حساب مدیر جدید" transform={userData}><UserForm creating /></Create>;
}
export function UserEdit() {
  return <Edit title="ویرایش حساب مدیر" mutationMode="pessimistic" transform={userData}><UserForm /></Edit>;
}

export function AuditList() {
  return <List title="سابقه تغییرات مدیران" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("جست‌وجوی عملیات یا بخش")]}>
    <ResponsiveRows primary={(record) => record.action} secondary={(record) => `${record.actorName ?? record.actorId} · ${record.resource}`}>
      <PersianDateField source="createdAt" label="زمان" />
      <TextField source="actorName" label="مدیر" /><TextField source="action" label="عملیات" />
      <TextField source="resource" label="بخش" sortable={false} /><TextField source="recordId" label="شناسه رکورد" sx={mobileStyle} sortable={false} />
    </ResponsiveRows>
  </List>;
}

export function AuditShow() {
  return <Show title="جزئیات تغییر ثبت‌شده"><SimpleShowLayout>
    <PersianDateField source="createdAt" label="زمان" /><TextField source="actorName" label="مدیر" />
    <TextField source="actorId" label="شناسه مدیر" sx={mobileStyle} /><TextField source="action" label="عملیات" />
    <TextField source="resource" label="بخش" /><TextField source="recordId" label="شناسه رکورد" sx={mobileStyle} />
    <JsonField source="details" label="جزئیات" />
  </SimpleShowLayout></Show>;
}
