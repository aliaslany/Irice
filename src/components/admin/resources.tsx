"use client";

import { Alert, Box, Typography } from "@mui/material";
import {
  ArrayField, ArrayInput, BooleanField, BooleanInput, Create, Datagrid, DeleteButton, Edit, EditButton,
  FunctionField, ImageField, List, NullableBooleanInput, NumberField, NumberInput, ReferenceInput,
  SaveButton, SelectInput, Show, SimpleForm, SimpleFormIterator, SimpleShowLayout, TabbedShowLayout,
  TextField, TextInput, Toolbar, TopToolbar, email, maxLength, minLength, number, required,
  useRecordContext, type RaRecord,
} from "react-admin";
import { ImageUploadInput } from "./ImageUploadInput";
import { OrderOperations, PaymentOperations, ReturnOperations, RestoreButton, DeletedRecordBanner } from "./actions";
import {
  JsonField, PersianDateField, ResponsiveRows, StatusField, TomanField, WeightField,
  formatToman, grainChoices, lotStatuses, orderStatuses, paymentStatuses, returnStatuses, roleChoices, statusNames,
  recordStatusChoices, DeletedStatusField,
} from "./fields";

function SaveOnlyToolbar() {
  return <Toolbar><SaveButton /></Toolbar>;
}

function ConsoleToolbar() {
  const record = useRecordContext();
  return (
    <Toolbar sx={{ display: "flex", justifyContent: "space-between" }}>
      <SaveButton />
      {record?.deletedAt ? (
        <RestoreButton />
      ) : (
        <DeleteButton
          mutationMode="pessimistic"
          confirmTitle="حذف رکورد"
          confirmContent="آیا از حذف این مورد اطمینان دارید؟ این مورد فقط برای مدیر ارشد در سطل زباله در دسترس خواهد بود."
        />
      )}
    </Toolbar>
  );
}

function ConsoleShowActions() {
  const record = useRecordContext();
  return (
    <TopToolbar>
      <EditButton />
      {record?.deletedAt ? (
        <RestoreButton />
      ) : (
        <DeleteButton
          mutationMode="pessimistic"
          confirmTitle="حذف رکورد"
          confirmContent="آیا از حذف این مورد اطمینان دارید؟ این مورد فقط برای مدیر ارشد در سطل زباله در دسترس خواهد بود."
        />
      )}
    </TopToolbar>
  );
}

function RowActionButtons() {
  const record = useRecordContext();
  return (
    <Box sx={{ display: "inline-flex", gap: 0.5, alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
      <EditButton label="ویرایش" />
      {record?.deletedAt ? (
        <RestoreButton />
      ) : (
        <DeleteButton
          label="حذف"
          mutationMode="pessimistic"
          confirmTitle="حذف رکورد"
          confirmContent="آیا از حذف این مورد اطمینان دارید؟ این مورد فقط برای مدیر ارشد در سطل زباله در دسترس خواهد بود."
        />
      )}
    </Box>
  );
}

const search = (label: string) => <TextInput key="q" source="q" label={label} alwaysOn />;
const isDeletedFilter = <SelectInput key="isDeleted" source="isDeleted" label="وضعیت رکورد" choices={recordStatusChoices} alwaysOn />;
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
  const result: Record<string, unknown> = Object.fromEntries(fields.map((field) => [field, data[field]]));
  result.attributes = Object.fromEntries((data.attributeRows ?? []).map((row: { key: string; value: string }) => [row.key.trim(), row.value]));
  if (data.restore) result.restore = true;
  return result;
}

function VarietyForm() {
  const record = useRecordContext();
  const attributes = Object.entries(record?.attributes ?? {}).map(([key, value]) => ({ key, value }));
  return (
    <>
      <DeletedRecordBanner />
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
    </>
  );
}

export function VarietyList() {
  return <List title="محصولات و محتوا" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
    filters={[search("جست‌وجوی نام یا نشانی"), <NullableBooleanInput key="published" source="isPublished" label="انتشار در سایت" />, isDeletedFilter]}>
    <ResponsiveRows rowClick="show" primary={(record) => record.nameFa} secondary={(record) => record.isPublished ? "منتشرشده" : "پیش‌نویس"}>
      <TextField source="nameFa" label="نام محصول" />
      <TextField source="slug" label="نشانی" sx={mobileStyle} />
      <FunctionField source="grainType" label="نوع دانه" sortable={false} render={(record) => grainChoices.find((choice) => choice.id === record.grainType)?.name} />
      <BooleanField source="isPublished" label="منتشرشده" />
      <NumberField source="sortOrder" label="ترتیب" locales="fa-IR" />
      <PersianDateField source="updatedAt" label="آخرین ویرایش" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function VarietyShow() {
  return (
    <Show title="جزئیات محصول" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="nameFa" label="نام فارسی" />
        <TextField source="slug" label="نشانی محصول" sx={mobileStyle} />
        <TextField source="nameEn" label="نام انگلیسی" />
        <FunctionField source="grainType" label="نوع دانه" render={(record) => grainChoices.find((choice) => choice.id === record.grainType)?.name} />
        <BooleanField source="isImported" label="برنج وارداتی" />
        <TextField source="summaryFa" label="خلاصه معرفی" />
        <TextField source="descriptionFa" label="توضیحات کامل" sx={{ whiteSpace: "pre-wrap" }} />
        <ImageField source="heroImageUrl" label="تصویر اصلی" />
        <BooleanField source="isPublished" label="منتشرشده" />
        <NumberField source="sortOrder" label="ترتیب نمایش" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />
        <PersianDateField source="updatedAt" label="آخرین ویرایش" />
      </SimpleShowLayout>
    </Show>
  );
}

export function VarietyEdit() {
  return (
    <Edit title="ویرایش محتوای محصول" mutationMode="pessimistic" transform={varietyData} actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />} defaultValues={{ grainType: "long", isImported: false, isPublished: false, sortOrder: 0 }}>
        <VarietyForm />
      </SimpleForm>
    </Edit>
  );
}

export function VarietyCreate() {
  return (
    <Create title="محصول جدید" transform={varietyData}>
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ grainType: "long", isImported: false, isPublished: false, sortOrder: 0 }}>
        <VarietyForm />
      </SimpleForm>
    </Create>
  );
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
    filters={[search("جست‌وجوی کد محموله یا خاستگاه"), <SelectInput key="status" source="status" label="وضعیت" choices={lotStatuses} />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => record.code} secondary={(record) => `${record.originProvince}، ${record.originCity} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="code" label="کد محموله" sx={mobileStyle} />
      <TextField source="varietyNameFa" label="محصول" sortable={false} />
      <TextField source="originCity" label="خاستگاه" sortable={false} />
      <NumberField source="harvestYear" label="سال برداشت شمسی" locales="fa-IR" options={{ useGrouping: false }} />
      <TomanField source="pricePerKgRial" label="قیمت هر کیلوگرم" />
      <WeightField source="quantityOnHandG" label="موجودی کل" />
      <WeightField source="quantityReservedG" label="رزروشده" />
      <StatusField />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function LotShow() {
  return <Show title="جزئیات محموله" actions={<ConsoleShowActions />}><SimpleShowLayout>
    <DeletedRecordBanner />
    <TextField source="code" label="کد محموله" sx={mobileStyle} />
    <TextField source="varietyNameFa" label="محصول" />
    <TextField source="originProvince" label="استان" /><TextField source="originCity" label="شهر" />
    <TextField source="millName" label="کارخانه" />
    <NumberField source="harvestYear" label="سال برداشت شمسی" locales="fa-IR" options={{ useGrouping: false }} />
    <FunctionField source="cropCycle" label="چرخه کشت" render={(record) => record.cropCycle === "first" ? "کشت اول" : "کشت دوم"} />
    <FunctionField source="grade" label="درجه" render={(record) => ({ momtaz: "ممتاز", darajeh_yek: "درجه یک", darajeh_do: "درجه دو", daneh_shekasteh: "دانه شکسته" }[record.grade as string] ?? record.grade)} />
    <TextField source="moisturePct" label="درصد رطوبت" /><TextField source="brokenGrainPct" label="درصد شکستگی" />
    <TomanField source="pricePerKgRial" label="قیمت فروش هر کیلوگرم" />
    <TomanField source="costPerKgRial" label="بهای تمام‌شده هر کیلوگرم" />
    <WeightField source="quantityOnHandG" label="موجودی کل" /><WeightField source="quantityReservedG" label="موجودی رزروشده" />
    <FunctionField label="موجودی قابل فروش" render={(record) => `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(((record.quantityOnHandG ?? 0) - (record.quantityReservedG ?? 0)) / 1000)} کیلوگرم`} />
    <StatusField /><PersianDateField source="receivedAt" label="زمان دریافت" />
    <TextField source="notes" label="یادداشت" sx={{ whiteSpace: "pre-wrap" }} />
  </SimpleShowLayout></Show>;
}

function LotForm() {
  return (
    <>
      <DeletedRecordBanner />
      <Alert severity="info" sx={{ mb: 2 }}>
        برای افزایش یا کاهش موجودی، عدد «موجودی کل (گرم)» را تغییر دهید (مثلاً هر ۱,۰۰۰ گرم = ۱ کیلوگرم). تغییر موجودی به طور خودکار در سابقه انبار ثبت می‌شود.
      </Alert>
      <ReferenceInput source="varietyId" reference="varieties">
        <SelectInput optionText="nameFa" label="محصول مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <TextInput source="code" label="کد محموله" helperText="مثال: HSH-1405-07" validate={[required(), maxLength(32)]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="originProvince" label="استان خاستگاه" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="originCity" label="شهر / شالیزار خاستگاه" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="millName" label="کارخانه / شالیکوبی" validate={maxLength(128)} fullWidth />
      <NumberInput source="harvestYear" label="سال برداشت شمسی" defaultValue={1405} validate={[required(), number()]} min={1380} max={1500} fullWidth />
      <SelectInput source="cropCycle" label="چرخه کشت" choices={[{ id: "first", name: "کشت اول" }, { id: "ratoon", name: "کشت دوم (راتون)" }]} defaultValue="first" validate={required()} fullWidth />
      <SelectInput source="grade" label="درجه کیفی" choices={[{ id: "momtaz", name: "ممتاز" }, { id: "darajeh_yek", name: "درجه یک" }, { id: "darajeh_do", name: "درجه دو" }, { id: "daneh_shekasteh", name: "دانه شکسته" }]} defaultValue="momtaz" validate={required()} fullWidth />
      <NumberInput source="pricePerKgRial" label="قیمت فروش هر کیلوگرم (ریال)" helperText="مثال: ۲,۰۰۰,۰۰۰ ریال برای ۲۰۰ هزار تومان" validate={[required(), number()]} min={1} fullWidth />
      <NumberInput source="costPerKgRial" label="بهای تمام‌شده هر کیلوگرم (ریال)" validate={number()} min={0} fullWidth />
      <NumberInput source="quantityOnHandG" label="موجودی کل انبار (گرم)" helperText="مثال: ۵۰۰۰۰۰ گرم برای ۵۰۰ کیلوگرم موجودی" validate={[required(), number()]} min={0} fullWidth />
      <NumberInput source="quantityReservedG" label="موجودی رزروشده (گرم)" defaultValue={0} validate={number()} min={0} fullWidth />
      <NumberInput source="moisturePct" label="درصد رطوبت" validate={number()} min={0} max={100} step={0.1} fullWidth />
      <NumberInput source="brokenGrainPct" label="درصد شکستگی دانه" validate={number()} min={0} max={100} step={0.1} fullWidth />
      <SelectInput source="status" label="وضعیت محموله" choices={lotStatuses} defaultValue="active" validate={required()} fullWidth />
      <TextInput source="notes" label="یادداشت‌ها و نتایج آزمایشگاه" multiline minRows={3} fullWidth />
    </>
  );
}

export function LotCreate() {
  return (
    <Create title="افزودن محموله و موجودی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ cropCycle: "first", grade: "momtaz", status: "active", harvestYear: 1405, quantityOnHandG: 0, quantityReservedG: 0 }}>
        <LotForm />
      </SimpleForm>
    </Create>
  );
}

export function LotEdit() {
  return (
    <Edit title="ویرایش محموله و افزایش/کاهش موجودی" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <LotForm />
      </SimpleForm>
    </Edit>
  );
}

export function SkuList() {
  return <List title="بسته‌بندی‌ها" sort={{ field: "packSizeG", order: "ASC" }} exporter={false}
    filters={[search("جست‌وجوی بارکد"), <NullableBooleanInput key="active" source="isActive" label="فعال" />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => `${new Intl.NumberFormat("fa-IR").format(record.packSizeG / 1000)} کیلوگرم`} secondary={(record) => formatToman(record.priceRial)}>
      <TextField source="lotCode" label="محموله" sx={mobileStyle} sortable={false} />
      <WeightField source="packSizeG" label="وزن بسته" />
      <TomanField source="priceRial" label="قیمت بسته" />
      <TextField source="barcode" label="بارکد" sx={mobileStyle} sortable={false} />
      <BooleanField source="isActive" label="فعال" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function SkuShow() {
  return <Show title="جزئیات بسته‌بندی" actions={<ConsoleShowActions />}><SimpleShowLayout>
    <DeletedRecordBanner />
    <TextField source="lotCode" label="کد محموله" sx={mobileStyle} />
    <TextField source="varietyNameFa" label="محصول" />
    <WeightField source="packSizeG" label="وزن بسته" /><TomanField source="priceRial" label="قیمت بسته" />
    <TomanField source="packagingFeeRial" label="هزینه بسته‌بندی" />
    <TextField source="barcode" label="بارکد" sx={mobileStyle} /><BooleanField source="isActive" label="فعال" />
  </SimpleShowLayout></Show>;
}

function SkuForm() {
  return (
    <>
      <DeletedRecordBanner />
      <ReferenceInput source="lotId" reference="lots">
        <SelectInput optionText="code" label="محموله مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <NumberInput source="packSizeG" label="وزن بسته (گرم)" helperText="مثال: ۱۰۰۰، ۵۰۰۰، ۱۰۰۰۰ یا ۲۰۰۰۰" validate={[required(), number()]} min={1} fullWidth />
      <NumberInput source="priceRial" label="قیمت بسته (ریال)" validate={[required(), number()]} min={1} fullWidth />
      <NumberInput source="packagingFeeRial" label="هزینه بسته‌بندی (ریال)" defaultValue={0} validate={number()} min={0} fullWidth />
      <TextInput source="barcode" label="بارکد" validate={maxLength(32)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <BooleanInput source="isActive" label="فعال برای فروش" defaultValue={true} />
    </>
  );
}

export function SkuCreate() {
  return (
    <Create title="افزودن بسته‌بندی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ isActive: true, packagingFeeRial: 0 }}>
        <SkuForm />
      </SimpleForm>
    </Create>
  );
}

export function SkuEdit() {
  return (
    <Edit title="ویرایش بسته‌بندی" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <SkuForm />
      </SimpleForm>
    </Edit>
  );
}

export function OrderList() {
  return <List title="سفارش‌ها" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("شماره سفارش، نام یا موبایل گیرنده"), <SelectInput key="status" source="status" label="وضعیت سفارش" choices={orderStatuses} />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => record.orderNumber} secondary={(record) => `${record.shipRecipientName} · ${formatToman(record.totalRial)} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} />
      <TextField source="shipRecipientName" label="گیرنده" sortable={false} />
      <TextField source="shipRecipientMobile" label="موبایل" sx={mobileStyle} sortable={false} />
      <TomanField source="totalRial" label="مبلغ کل" />
      <StatusField />
      <PersianDateField source="createdAt" label="ثبت سفارش" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function OrderShow() {
  return <Show title="جزئیات سفارش" actions={<ConsoleShowActions />}><>
    <DeletedRecordBanner />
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

function OrderForm() {
  return (
    <>
      <DeletedRecordBanner />
      <ReferenceInput source="customerId" reference="customers">
        <SelectInput optionText="mobile" label="مشتری مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <TextInput source="orderNumber" label="شماره سفارش" helperText="در صورت خالی ماندن خودکار ایجاد می‌شود" validate={maxLength(16)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="shipRecipientName" label="نام تحویل‌گیرنده" validate={[required(), maxLength(128)]} fullWidth />
      <TextInput source="shipRecipientMobile" label="شماره همراه گیرنده (۱۱ رقمی با ۰۹)" validate={[required(), maxLength(11)]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="shipProvince" label="استان" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="shipCity" label="شهر" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="shipLine1" label="نشانی دقیق" multiline minRows={2} validate={required()} fullWidth />
      <TextInput source="shipPostalCode" label="کد پستی" validate={maxLength(10)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <SelectInput source="status" label="وضعیت سفارش" choices={orderStatuses} defaultValue="pending_payment" validate={required()} fullWidth />
      <NumberInput source="subtotalRial" label="جمع اقلام (ریال)" validate={[required(), number()]} min={0} fullWidth />
      <NumberInput source="shippingFeeRial" label="هزینه ارسال (ریال)" defaultValue={0} validate={number()} min={0} fullWidth />
      <NumberInput source="discountRial" label="مبلغ تخفیف (ریال)" defaultValue={0} validate={number()} min={0} fullWidth />
      <NumberInput source="totalRial" label="مبلغ کل فاکتور (ریال)" validate={[required(), number()]} min={0} fullWidth />
      <NumberInput source="totalWeightG" label="وزن کل سفارش (گرم)" validate={[required(), number()]} min={0} fullWidth />
    </>
  );
}

export function OrderCreate() {
  return (
    <Create title="ثبت سفارش دستی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ status: "pending_payment", shippingFeeRial: 0, discountRial: 0 }}>
        <OrderForm />
      </SimpleForm>
    </Create>
  );
}

export function OrderEdit() {
  return (
    <Edit title="ویرایش سفارش" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <OrderForm />
      </SimpleForm>
    </Edit>
  );
}

export function PaymentList() {
  return <List title="تراکنش‌های پرداخت" sort={{ field: "requestedAt", order: "DESC" }} exporter={false}
    filters={[search("شماره مرجع یا شناسه پرداخت"), <SelectInput key="status" source="status" label="وضعیت پرداخت" choices={paymentStatuses} />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => record.orderNumber ?? record.refId ?? "تراکنش"} secondary={(record) => `${formatToman(record.amountRial)} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} sortable={false} />
      <TomanField source="amountRial" label="مبلغ" />
      <StatusField />
      <FunctionField source="provider" label="درگاه" render={(record) => record.provider === "zarinpal" ? "زرین‌پال" : "آزمایشی / کارت"} />
      <TextField source="refId" label="شماره مرجع" sx={mobileStyle} sortable={false} />
      <PersianDateField source="requestedAt" label="زمان درخواست" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function PaymentShow() {
  return <Show title="جزئیات تراکنش" actions={<ConsoleShowActions />}><>
    <DeletedRecordBanner />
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

function PaymentForm() {
  return (
    <>
      <DeletedRecordBanner />
      <ReferenceInput source="orderId" reference="orders">
        <SelectInput optionText="orderNumber" label="سفارش مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <SelectInput source="provider" label="درگاه پرداخت" choices={[{ id: "zarinpal", name: "زرین‌پال" }, { id: "fake", name: "کارت‌به‌کارت / دستی / آزمایشی" }]} defaultValue="zarinpal" validate={required()} fullWidth />
      <TextInput source="authority" label="شناسه پرداخت / Authority" helperText="در صورت خالی ماندن خودکار ساخته می‌شود" validate={maxLength(64)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <SelectInput source="status" label="وضعیت تراکنش" choices={paymentStatuses} defaultValue="pending" validate={required()} fullWidth />
      <NumberInput source="amountRial" label="مبلغ تراکنش (ریال)" validate={[required(), number()]} min={1} fullWidth />
      <TextInput source="refId" label="شماره مرجع / پیگیری بانکی" validate={maxLength(64)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="failureReason" label="توضیحات یا دلیل خطا" multiline minRows={2} fullWidth />
    </>
  );
}

export function PaymentCreate() {
  return (
    <Create title="ثبت تراکنش پرداخت جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ provider: "zarinpal", status: "pending" }}>
        <PaymentForm />
      </SimpleForm>
    </Create>
  );
}

export function PaymentEdit() {
  return (
    <Edit title="ویرایش تراکنش پرداخت" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <PaymentForm />
      </SimpleForm>
    </Edit>
  );
}

export function ReturnList() {
  return <List title="درخواست‌های مرجوعی" sort={{ field: "requestedAt", order: "DESC" }} exporter={false}
    filters={[search("جست‌وجوی دلیل درخواست"), <SelectInput key="status" source="status" label="وضعیت" choices={returnStatuses} />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => record.orderNumber ?? "درخواست مرجوعی"} secondary={(record) => `${record.reason} · ${statusNames[record.status] ?? record.status}`}>
      <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} sortable={false} />
      <TextField source="reason" label="دلیل درخواست" sortable={false} /><StatusField />
      <TomanField source="refundRial" label="مبلغ ثبت‌شده مرجوعی" sortable={false} />
      <PersianDateField source="requestedAt" label="زمان درخواست" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function ReturnShow() {
  return <Show title="بررسی درخواست مرجوعی" actions={<ConsoleShowActions />}><>
    <DeletedRecordBanner />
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

function ReturnForm() {
  return (
    <>
      <DeletedRecordBanner />
      <ReferenceInput source="orderId" reference="orders">
        <SelectInput optionText="orderNumber" label="شماره سفارش" validate={required()} fullWidth />
      </ReferenceInput>
      <ReferenceInput source="customerId" reference="customers">
        <SelectInput optionText="mobile" label="مشتری مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <TextInput source="reason" label="دلیل مرجوعی" multiline minRows={3} validate={required()} fullWidth />
      <SelectInput source="status" label="وضعیت درخواست" choices={returnStatuses} defaultValue="requested" validate={required()} fullWidth />
      <NumberInput source="refundRial" label="مبلغ بازپرداخت (ریال)" validate={number()} min={0} fullWidth />
      <TextInput source="resolutionNote" label="توضیحات رسیدگی" multiline minRows={2} fullWidth />
    </>
  );
}

export function ReturnCreate() {
  return (
    <Create title="ثبت مرجوعی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ status: "requested" }}>
        <ReturnForm />
      </SimpleForm>
    </Create>
  );
}

export function ReturnEdit() {
  return (
    <Edit title="ویرایش درخواست مرجوعی" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <ReturnForm />
      </SimpleForm>
    </Edit>
  );
}

export function ReviewList() {
  return <List title="نظرات مشتریان" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("جست‌وجوی متن نظر"), <NullableBooleanInput key="published" source="isPublished" label="منتشرشده" />, isDeletedFilter]}>
    <ResponsiveRows rowClick="show" primary={(record) => record.varietyNameFa ?? "نظر مشتری"} secondary={(record) => record.comment ?? "بدون متن"}>
      <TextField source="varietyNameFa" label="محصول" sortable={false} />
      <NumberField source="rating" label="امتیاز از ۵" locales="fa-IR" />
      <TextField source="comment" label="متن نظر" sortable={false} /><BooleanField source="isPublished" label="منتشرشده" />
      <PersianDateField source="createdAt" label="ثبت نظر" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function ReviewShow() {
  return (
    <Show title="مشاهده نظر مشتری" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="varietyNameFa" label="محصول" />
        <NumberField source="rating" label="امتیاز از ۵" locales="fa-IR" />
        <TextField source="comment" label="متن نظر" sx={{ whiteSpace: "pre-wrap" }} />
        <BooleanField source="isPublished" label="منتشرشده" />
        <PersianDateField source="createdAt" label="زمان ثبت" />
      </SimpleShowLayout>
    </Show>
  );
}

export function ReviewCreate() {
  return (
    <Create title="ثبت نظر جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ rating: 5, isPublished: true }}>
        <ReferenceInput source="varietyId" reference="varieties">
          <SelectInput optionText="nameFa" label="محصول" validate={required()} fullWidth />
        </ReferenceInput>
        <ReferenceInput source="customerId" reference="customers">
          <SelectInput optionText="mobile" label="مشتری" validate={required()} fullWidth />
        </ReferenceInput>
        <ReferenceInput source="orderId" reference="orders">
          <SelectInput optionText="orderNumber" label="سفارش" validate={required()} fullWidth />
        </ReferenceInput>
        <NumberInput source="rating" label="امتیاز از ۵" defaultValue={5} validate={[required(), number()]} min={1} max={5} fullWidth />
        <TextInput source="comment" label="متن نظر" multiline minRows={3} fullWidth />
        <BooleanInput source="isPublished" label="انتشار در سایت" defaultValue={true} />
      </SimpleForm>
    </Create>
  );
}

export function ReviewEdit() {
  return (
    <Edit
      title="انتشار نظر مشتری"
      mutationMode="pessimistic"
      transform={(data) => ({ isPublished: data.isPublished, ...(data.restore ? { restore: true } : {}) })}
      actions={<ConsoleShowActions />}
    >
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <DeletedRecordBanner />
        <TextField source="varietyNameFa" label="محصول" />
        <Typography variant="body2" sx={{ mb: 2 }}>متن و امتیاز مشتری محفوظ می‌ماند؛ فقط وضعیت انتشار را تغییر دهید.</Typography>
        <NumberField source="rating" label="امتیاز از ۵" locales="fa-IR" />
        <Box sx={{ my: 2 }}><TextField source="comment" label="متن نظر" sx={{ whiteSpace: "pre-wrap" }} /></Box>
        <BooleanInput source="isPublished" label="انتشار در سایت" />
      </SimpleForm>
    </Edit>
  );
}

export function CustomerList() {
  return <List title="مشتریان" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("نام یا شماره موبایل مشتری"), isDeletedFilter]}>
    <ResponsiveRows rowClick="show" primary={(record) => record.displayName || "مشتری"} secondary={(record) => record.mobile}>
      <TextField source="displayName" label="نام" emptyText="ثبت نشده" />
      <TextField source="mobile" label="موبایل" sx={mobileStyle} />
      <PersianDateField source="createdAt" label="تاریخ عضویت" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function CustomerShow() {
  return <Show title="اطلاعات مشتری" actions={<ConsoleShowActions />}><SimpleShowLayout>
    <DeletedRecordBanner />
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

function CustomerForm() {
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="mobile" label="شماره موبایل (۰۹xxxxxxxxx)" validate={[required(), maxLength(11)]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="displayName" label="نام و نام خانوادگی مشتری" validate={maxLength(128)} fullWidth />
    </>
  );
}

export function CustomerCreate() {
  return (
    <Create title="ثبت مشتری جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />}>
        <CustomerForm />
      </SimpleForm>
    </Create>
  );
}

export function CustomerEdit() {
  return (
    <Edit title="ویرایش اطلاعات مشتری" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <CustomerForm />
      </SimpleForm>
    </Edit>
  );
}

export function UserList() {
  return <List title="حساب‌های مدیران" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
    filters={[search("نام یا ایمیل مدیر"), <SelectInput key="role" source="role" label="نقش" choices={roleChoices} />, isDeletedFilter]}>
    <ResponsiveRows rowClick="show" primary={(record) => record.name} secondary={(record) => record.email}>
      <TextField source="name" label="نام" />
      <TextField source="email" label="ایمیل" sx={mobileStyle} />
      <FunctionField source="role" label="نقش" render={(record) => roleChoices.find((choice) => choice.id === record.role)?.name} />
      <BooleanField source="isActive" label="فعال" />
      <PersianDateField source="createdAt" label="تاریخ ایجاد" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function UserShow() {
  return (
    <Show title="مشاهده حساب مدیر" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="name" label="نام مدیر" />
        <TextField source="email" label="ایمیل" sx={mobileStyle} />
        <FunctionField source="role" label="نقش" render={(record) => roleChoices.find((choice) => choice.id === record.role)?.name} />
        <BooleanField source="isActive" label="حساب فعال" />
        <PersianDateField source="createdAt" label="تاریخ ایجاد" />
        <PersianDateField source="updatedAt" label="آخرین ویرایش" />
      </SimpleShowLayout>
    </Show>
  );
}

function userData(data: RaRecord) {
  const result: Record<string, unknown> = { name: data.name, email: data.email, role: data.role, isActive: data.isActive };
  if (data.password) result.password = data.password;
  if (data.restore) result.restore = true;
  return result;
}

function UserForm({ creating = false }: { creating?: boolean }) {
  return (
    <>
      <DeletedRecordBanner />
      <Alert severity="info" sx={{ mb: 2 }}>برای هر همکار حساب جداگانه بسازید. مدیر محتوا به تراکنش‌ها دسترسی ندارد؛ مسئول مالی امکان تأیید دستی پرداخت ندارد.</Alert>
      <TextInput source="name" label="نام مدیر" validate={[required(), maxLength(128)]} fullWidth />
      <TextInput source="email" label="ایمیل ورود" type="email" validate={[required(), email()]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <SelectInput source="role" label="نقش" choices={roleChoices} validate={required()} fullWidth />
      <TextInput source="password" label={creating ? "رمز عبور" : "رمز عبور جدید"} type="password"
        autoComplete="new-password" helperText={creating ? "حداقل ۱۲ کاراکتر" : "برای حفظ رمز فعلی، این کادر را خالی بگذارید."}
        validate={creating ? [required(), minLength(12)] : minLength(12)} fullWidth />
      <BooleanInput source="isActive" label="حساب فعال" />
    </>
  );
}

export function UserCreate() {
  return <Create title="حساب مدیر جدید" transform={userData}><SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ role: "content", isActive: true }}><UserForm creating /></SimpleForm></Create>;
}

export function UserEdit() {
  return <Edit title="ویرایش حساب مدیر" mutationMode="pessimistic" transform={userData} actions={<ConsoleShowActions />}><SimpleForm toolbar={<ConsoleToolbar />}><UserForm /></SimpleForm></Edit>;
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
