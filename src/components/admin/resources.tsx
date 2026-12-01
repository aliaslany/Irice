"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Alert, Box, Chip, Typography, Button, IconButton, Divider, Tabs, Tab } from "@mui/material";
import PrintIcon from "@mui/icons-material/Print";
import PaymentIcon from "@mui/icons-material/Payment";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import CreditScoreIcon from "@mui/icons-material/CreditScore";
import TelegramIcon from "@mui/icons-material/Telegram";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import EmailIcon from "@mui/icons-material/Email";
import TuneIcon from "@mui/icons-material/Tune";
import {
  ArrayField, ArrayInput, AutocompleteInput, BooleanField, BooleanInput, Create, CreateButton, Datagrid, DeleteButton, Edit, EditButton,
  FormDataConsumer, FunctionField, ImageField, List, Navigate, NullableBooleanInput, NumberField, NumberInput, ReferenceInput,
  SaveButton, SelectInput, Show, SimpleForm, SimpleFormIterator, SimpleShowLayout, TabbedShowLayout, TabbedForm,
  TextField, TextInput, Toolbar, TopToolbar, email, maxLength, minLength, number, required,
  useCreate, useGetList, useLocation, useNotify, usePermissions, useRefresh, useRecordContext, type RaRecord,
} from "react-admin";
import { TelegramAdminSettings } from "./TelegramAdminSettings";
import { ManagerMailboxesPanel, type ManagerMailboxRecord } from "./ManagerMailboxesPanel";
import { ImageUploadInput } from "./ImageUploadInput";
import { MultiImageUploadInput } from "./MultiImageUploadInput";
import { MediaUploadInput, useMediaUploadPending } from "./MediaUploadInput";
import { MoneyInput } from "./MoneyInput";
import { normalizeBankNumber } from "../../modules/payments/bank-account-details";
import { OrderOperations, PaymentOperations, ReturnOperations, RestoreButton, DeletedRecordBanner, LotOperations } from "./actions";
import {
  JsonField, PersianDateField, ResponsiveRows, StatusField, TomanField, WeightField,
  formatToman, formatKg, grainChoices, cropCycleChoices, lotStatuses, orderStatuses, paymentStatuses, returnStatuses, roleChoices, statusNames,
  recordStatusChoices, DeletedStatusField,
} from "./fields";

function SaveOnlyToolbar() {
  const mediaPending = useMediaUploadPending();
  return <Toolbar><SaveButton disabled={mediaPending} /></Toolbar>;
}

function ConsoleToolbar() {
  const record = useRecordContext();
  const mediaPending = useMediaUploadPending();
  return (
    <Toolbar sx={{ display: "flex", justifyContent: "space-between" }}>
      <SaveButton disabled={mediaPending} />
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
  if (!record) return null;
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
  if (!record) return null;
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
      <MultiImageUploadInput heroSource="heroImageUrl" gallerySource="galleryImageUrls" label="گالری تصاویر محصول (چندتصویری)" />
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
    <LotOperations />
    <TextField source="code" label="کد محموله" sx={mobileStyle} />
    <TextField source="varietyNameFa" label="محصول" />
    <TextField source="originProvince" label="استان" /><TextField source="originCity" label="شهر" />
    <TextField source="millName" label="کارخانه" />
    <NumberField source="harvestYear" label="سال برداشت شمسی" locales="fa-IR" options={{ useGrouping: false }} />
    <FunctionField source="cropCycle" label="چرخه کشت" render={(record) => {
      const map: Record<string, string> = {
        first: "کشت اول",
        ratoon: "کشت دوم (راتون)",
        single: "تک‌کشت",
        days_120: "کشت ۱۲۰ روزه",
      };
      return map[record.cropCycle as string] ?? record.cropCycle;
    }} />
    <FunctionField source="grade" label="درجه" render={(record) => ({ momtaz: "ممتاز", darajeh_yek: "درجه یک", darajeh_do: "درجه دو", daneh_shekasteh: "دانه شکسته" }[record.grade as string] ?? record.grade)} />
    <TextField source="moisturePct" label="درصد رطوبت" /><TextField source="brokenGrainPct" label="درصد شکستگی" />
    <TomanField source="pricePerKgRial" label="قیمت فروش هر کیلوگرم" />
    <TomanField source="costPerKgRial" label="بهای تمام‌شده هر کیلوگرم" />
    <WeightField source="quantityOnHandG" label="موجودی کل" /><WeightField source="quantityReservedG" label="موجودی رزروشده" />
    <FunctionField label="موجودی قابل فروش" render={(record) => `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(((record.quantityOnHandG ?? 0) - (record.quantityReservedG ?? 0)) / 1000)} کیلوگرم`} />
    <StatusField /><PersianDateField source="receivedAt" label="زمان دریافت" />
    <TextField source="notes" label="یادداشت" sx={{ whiteSpace: "pre-wrap" }} />
    <ArrayField source="mediaItems" label="فیلم‌ها و عکس‌های محموله">
      <Datagrid bulkActionButtons={false}>
        <TextField source="titleFa" label="عنوان" />
        <FunctionField source="mediaType" label="نوع" render={(r) => r.mediaType === "video" ? "ویدیو" : "تصویر"} />
        <TextField source="url" label="نشانی فایل" />
        <NumberField source="sortOrder" label="ترتیب" />
      </Datagrid>
    </ArrayField>
    <ArrayField source="skus" label="بسته‌بندی‌ها و قیمت‌های فعال این محموله (SKU)">
      <Datagrid bulkActionButtons={false} sx={{ overflowX: "auto" }}>
        <WeightField source="packSizeG" label="وزن بسته" />
        <TomanField source="priceRial" label="قیمت فروش بسته" />
        <TomanField source="packagingFeeRial" label="هزینه بسته‌بندی" />
        <TextField source="barcode" label="بارکد" sx={mobileStyle} />
        <BooleanField source="isActive" label="وضعیت فروش" />
        <EditButton resource="skus" />
      </Datagrid>
    </ArrayField>
  </SimpleShowLayout></Show>;
}

function LotForm() {
  const { permissions } = usePermissions();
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
      <SelectInput source="cropCycle" label="چرخه کشت" choices={cropCycleChoices} defaultValue="first" validate={required()} fullWidth />
      <SelectInput source="grade" label="درجه کیفی" choices={[{ id: "momtaz", name: "ممتاز" }, { id: "darajeh_yek", name: "درجه یک" }, { id: "darajeh_do", name: "درجه دو" }, { id: "daneh_shekasteh", name: "دانه شکسته" }]} defaultValue="momtaz" validate={required()} fullWidth />
      <MoneyInput source="pricePerKgRial" label="قیمت فروش هر کیلوگرم (تومان)" validate={[required(), number()]} fullWidth />
      {permissions === "admin" && <MoneyInput source="costPerKgRial" label="بهای تمام‌شده هر کیلوگرم (تومان)" validate={number()} fullWidth />}
      <NumberInput source="quantityOnHandG" label="موجودی کل انبار (گرم)" helperText="مثال: ۵۰۰۰۰۰ گرم برای ۵۰۰ کیلوگرم موجودی" validate={[required(), number()]} min={0} fullWidth />
      <WeightField source="quantityReservedG" label="موجودی رزروشده (محاسبه خودکار)" />
      <NumberInput source="moisturePct" label="درصد رطوبت" validate={number()} min={0} max={100} step={0.1} fullWidth />
      <NumberInput source="brokenGrainPct" label="درصد شکستگی دانه" validate={number()} min={0} max={100} step={0.1} fullWidth />
      <SelectInput source="status" label="وضعیت محموله" choices={lotStatuses} defaultValue="active" validate={required()} fullWidth />
      {permissions === "admin" && <TextInput source="notes" label="یادداشت‌ها و نتایج آزمایشگاه" multiline minRows={3} fullWidth />}

      <Box sx={{ mt: 3, mb: 2, p: 2, border: "1px solid #e0e0e0", borderRadius: 2, bgcolor: "#fafafa" }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
          📸 فیلم‌ها و عکس‌های مستند محموله (بدون محدودیت)
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
          امکان افزودن تعداد نامحدود تصاویر و ویدیوهای محموله (مزرعه، شالیکوبی، نمونه‌برداری آزمایشگاه و کیسه‌بندی).
        </Typography>
        <ArrayInput source="mediaItems" label="فهرست رسانه‌ها">
          <SimpleFormIterator inline sx={{ mb: 1 }}>
            <SelectInput
              source="mediaType"
              label="نوع رسانه"
              choices={[
                { id: "image", name: "تصویر" },
                { id: "video", name: "ویدیو (MP4/HLS)" },
              ]}
              defaultValue="image"
              sx={{ minWidth: 120 }}
            />
            <TextInput
              source="url"
              label="آدرس فایل رسانه (URL)"
              validate={[required()]}
              sx={{ minWidth: 260 }}
            />
            <MediaUploadInput source="url" />
            <TextInput
              source="thumbnailUrl"
              label="آدرس پیش‌نمایش / کاور"
              sx={{ minWidth: 200 }}
            />
            <TextInput
              source="titleFa"
              label="عنوان رسانه"
              sx={{ minWidth: 180 }}
            />
            <NumberInput
              source="sortOrder"
              label="ترتیب"
              defaultValue={0}
              sx={{ width: 80 }}
            />
          </SimpleFormIterator>
        </ArrayInput>
      </Box>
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
        <LotOperations />
        <LotForm />
      </SimpleForm>
    </Edit>
  );
}

export function SkuList() {
  return <List title="بسته‌بندی‌ها" sort={{ field: "packSizeG", order: "ASC" }} exporter={false}
    filterDefaultValues={{ isDeleted: "false" }}
    filters={[search("جست‌وجوی بارکد، محموله یا محصول"), <NullableBooleanInput key="active" source="isActive" label="فعال" />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => `${record.varietyNameFa ? `${record.varietyNameFa} · ` : ""}${formatKg(record.packSizeG)}`} secondary={(record) => `${record.lotCode ? `محموله ${record.lotCode} · ` : ""}${formatToman(record.priceRial)}`}>
      <TextField source="varietyNameFa" label="محصول" sortable={false} />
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
      <MoneyInput source="priceRial" label="قیمت بسته (تومان)" validate={[required(), number()]} fullWidth />
      <MoneyInput source="packagingFeeRial" label="هزینه بسته‌بندی (تومان)" defaultValue={0} validate={number()} fullWidth />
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

function OrderRowActions() {
  const record = useRecordContext();
  if (!record) return null;
  return (
    <Box sx={{ display: "inline-flex", gap: 0.5, alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
      <IconButton
        size="small"
        title="مشاهده و چاپ فاکتور فروش"
        color="info"
        href={`/orders/${encodeURIComponent(record.id)}/invoice`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <PrintIcon fontSize="small" />
      </IconButton>
      <RowActionButtons />
    </Box>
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
      <OrderRowActions />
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
        <PersianDateField source="fulfilledAt" label="تحویل به مشتری و آغاز ضمانت" />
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
        <TextField source="shippingMethod" label="روش ارسال" />
        <TextField source="shippingTrackingCode" label="کد رهگیری مرسوله پستی / بارنامه" sx={mobileStyle} />
        <PersianDateField source="shippedAt" label="زمان ارسال مرسوله" />
      </TabbedShowLayout.Tab>
      <TabbedShowLayout.Tab label="پرداخت‌ها و تراکنش‌ها">
        <ArrayField source="payments" label="تراکنش‌های ثبت‌شده برای این سفارش">
          <Datagrid bulkActionButtons={false} sx={{ overflowX: "auto" }}>
            <TextField source="authority" label="شناسه پرداخت" sx={mobileStyle} />
            <TextField source="refId" label="شماره مرجع / پیگیری" sx={mobileStyle} />
            <TomanField source="amountRial" label="مبلغ" />
            <FunctionField source="provider" label="درگاه" render={(r: { provider?: string }) => {
              const map: Record<string, string> = {
                zarinpal: "زرین‌پال",
                digipay: "دیجی‌پی",
                card_to_card: "کارت‌به‌کارت",
                fake: "درگاه تستی",
              };
              return map[r.provider ?? ""] ?? r.provider;
            }} />
            <StatusField />
            <PersianDateField source="requestedAt" label="زمان تراکنش" />
            <PersianDateField source="verifiedAt" label="زمان تأیید" />
          </Datagrid>
        </ArrayField>
      </TabbedShowLayout.Tab>
      <TabbedShowLayout.Tab label="مرجوعی‌ها">
        <ArrayField source="returns" label="درخواست‌های مرجوعی این سفارش">
          <Datagrid bulkActionButtons={false} sx={{ overflowX: "auto" }}>
            <StatusField />
            <TextField source="reason" label="علت مرجوعی" />
            <TomanField source="refundRial" label="مبلغ استرداد" />
            <TextField source="resolutionNote" label="پاسخ مدیریت" />
            <PersianDateField source="requestedAt" label="زمان درخواست" />
            <PersianDateField source="resolvedAt" label="زمان رسیدگی" />
          </Datagrid>
        </ArrayField>
      </TabbedShowLayout.Tab>
    </TabbedShowLayout>
  </></Show>;
}

function OrderForm({ creating = false }: { creating?: boolean }) {
  const { data: methods = [], isPending: loadingMethods } = useGetList("shipping_methods", {
    pagination: { page: 1, perPage: 100 }, sort: { field: "sortOrder", order: "ASC" }, filter: { isActive: true },
  }, { enabled: creating });
  return (
    <>
      <DeletedRecordBanner />
      {!creating && <Alert severity="info" sx={{ mb: 2 }}>تغییر وضعیت و مبالغ از طریق عملیات اختصاصی در صفحه جزئیات انجام می‌شود.</Alert>}
      {creating && <Alert severity="info" sx={{ mb: 2 }}>
        بسته‌بندی و تعداد را انتخاب کنید؛ قیمت، وزن و هزینه ارسال هنگام ثبت از اطلاعات فعلی فروشگاه محاسبه می‌شود.
        موجودی برای ۲۴ ساعت رزرو می‌شود. پس از دریافت واریز، فیش را در بخش تراکنش‌ها ثبت و تأیید کنید تا سفارش قابل ارسال شود.
      </Alert>}
      <ReferenceInput source="customerId" reference="customers">
        <AutocompleteInput disabled={!creating} optionText="mobile" label="مشتری مربوطه" validate={required()} filterToQuery={(q) => ({ q })} fullWidth />
      </ReferenceInput>
      <TextInput source="orderNumber" disabled={!creating} label="شماره سفارش" helperText="در صورت خالی ماندن خودکار ایجاد می‌شود" validate={maxLength(16)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="shipRecipientName" label="نام تحویل‌گیرنده" validate={[required(), maxLength(128)]} fullWidth />
      <TextInput source="shipRecipientMobile" label="شماره همراه گیرنده (۱۱ رقمی با ۰۹)" validate={[required(), maxLength(11)]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="shipProvince" label="استان" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="shipCity" label="شهر" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="shipLine1" label="نشانی دقیق" multiline minRows={2} validate={required()} fullWidth />
      <TextInput source="shipPostalCode" label="کد پستی" validate={maxLength(10)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      {creating ? <>
        <SelectInput source="shippingMethod" label="روش ارسال" validate={required()} disabled={loadingMethods}
          choices={methods.filter((method) => method.code !== "in_person").map((method) => ({ id: method.code, name: method.titleFa }))}
          helperText="ثبت دستی برای ارسال به نشانی گیرنده است؛ تحویل از مراکز در تسویه‌حساب سایت انجام می‌شود." fullWidth />
        <ArrayInput source="items" label="اقلام سفارش" validate={[required(), minLength(1)]}>
          <SimpleFormIterator inline>
            <ReferenceInput source="skuId" reference="skus" filter={{ isActive: true }}>
              <AutocompleteInput label="بسته‌بندی موجود" validate={required()} filterToQuery={(q) => ({ q })}
                optionText={(record: RaRecord) => `${record.varietyNameFa ?? "برنج"} · ${record.lotCode ?? ""} · ${formatKg(record.packSizeG)} · ${formatToman(record.priceRial)}`}
                sx={{ minWidth: 300 }} />
            </ReferenceInput>
            <NumberInput source="packs" label="تعداد بسته" min={1} max={1000} defaultValue={1} validate={[required(), number()]} />
          </SimpleFormIterator>
        </ArrayInput>
      </> : <>
        <TextInput source="shippingMethod" label="کد روش ارسال" validate={maxLength(32)} fullWidth />
        <TextInput source="shippingTrackingCode" label="کد رهگیری مرسوله پستی / بارنامه" validate={maxLength(64)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
        <SelectInput source="status" disabled label="وضعیت سفارش" choices={orderStatuses} fullWidth />
        <MoneyInput source="subtotalRial" disabled label="جمع اقلام (تومان)" fullWidth />
        <MoneyInput source="shippingFeeRial" disabled label="هزینه ارسال (تومان)" fullWidth />
        <MoneyInput source="discountRial" disabled label="مبلغ تخفیف (تومان)" fullWidth />
        <MoneyInput source="totalRial" disabled label="مبلغ کل فاکتور (تومان)" fullWidth />
        <NumberInput source="totalWeightG" disabled label="وزن کل سفارش (گرم)" fullWidth />
      </>}
    </>
  );
}

export function OrderCreate() {
  return (
    <Create title="ثبت سفارش دستی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ items: [{ packs: 1 }] }}>
        <OrderForm creating />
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
      <FunctionField
        source="provider"
        label="درگاه"
        render={(record) =>
          record.provider === "digipay"
            ? "دیجی‌پی (اقساطی/اعتباری)"
            : record.provider === "zarinpal"
            ? "زرین‌پال"
            : record.provider === "card_to_card"
            ? "کارت‌به‌کارت"
            : "آزمایشی"
        }
      />
      <TextField source="refId" label="شماره مرجع" sx={mobileStyle} sortable={false} />
      <PersianDateField source="requestedAt" label="زمان درخواست" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function PaymentShow() {
  return (
    <Show title="جزئیات تراکنش" actions={<ConsoleShowActions />}>
      <>
        <DeletedRecordBanner />
        <PaymentOperations />
        <SimpleShowLayout>
          <TextField source="orderNumber" label="شماره سفارش" sx={mobileStyle} />
          <TomanField source="amountRial" label="مبلغ تراکنش" />
          <StatusField />
          <FunctionField
            source="provider"
            label="روش پرداخت / درگاه"
            render={(record) =>
              record.provider === "digipay"
                ? "دیجی‌پی (اقساطی / اعتباری / کیف‌پول)"
                : record.provider === "zarinpal"
                ? "زرین‌پال (آنلاین)"
                : record.provider === "card_to_card"
                ? "کارت‌به‌کارت (فیش واریزی)"
                : "آزمایشی"
            }
          />
          <TextField source="authority" label="شناسه درخواست درگاه" sx={{ ...mobileStyle, overflowWrap: "anywhere" }} />
          <TextField source="refId" label="شماره مرجع پرداخت" sx={mobileStyle} />
          <TextField source="cardLastFour" label="۴ رقم آخر کارت واریزکننده" sx={mobileStyle} />
          <TextField source="receiptTrackingCode" label="کد پیگیری فیش بانکی" sx={mobileStyle} />
          <TextField source="receiptNote" label="یادداشت فیش واریزی" sx={{ whiteSpace: "pre-wrap" }} />
          <FunctionField source="bankAccountSnapshot" label="حساب مقصد در زمان ثبت فیش"
            render={(record) => {
              const snapshot = record.bankAccountSnapshot;
              if (!snapshot || typeof snapshot !== "object") return "برای این تراکنش ثبت نشده است.";
              const detail = (key: string) => typeof snapshot[key] === "string" ? snapshot[key] : "—";
              return <Box component="dl" sx={{ display: "grid", gap: 1, my: 1 }}>
                <div><Typography component="dt" variant="caption" color="text.secondary">بانک</Typography><Typography component="dd">{detail("bankName")}</Typography></div>
                <div><Typography component="dt" variant="caption" color="text.secondary">صاحب حساب</Typography><Typography component="dd">{detail("accountHolder")}</Typography></div>
                <div><Typography component="dt" variant="caption" color="text.secondary">شماره کارت مقصد</Typography><Typography component="dd" dir="ltr">{detail("cardNumber")}</Typography></div>
                <div><Typography component="dt" variant="caption" color="text.secondary">شماره شبای مقصد</Typography><Typography component="dd" dir="ltr" sx={{ overflowWrap: "anywhere" }}>{detail("iban")}</Typography></div>
              </Box>;
            }} />
          <FunctionField
            label="تصویر فیش واریزی"
            render={(record) =>
              record.receiptImageUrl ? (
                <Box sx={{ mt: 1 }}>
                  <a href={record.receiptImageUrl} target="_blank" rel="noopener noreferrer">
                    <Box
                      component="img"
                      src={record.receiptImageUrl}
                      alt="فیش واریزی"
                      sx={{ maxHeight: 240, maxWidth: "100%", borderRadius: 2, border: "1px solid #ccc" }}
                    />
                  </a>
                </Box>
              ) : (
                "بدون تصویر فیش"
              )
            }
          />
          <TextField source="failureReason" label="دلیل خطا" sx={{ whiteSpace: "pre-wrap" }} />
          <PersianDateField source="requestedAt" label="زمان درخواست" />
          <PersianDateField source="verifiedAt" label="زمان بررسی و تأیید" />
        </SimpleShowLayout>
      </>
    </Show>
  );
}

function PaymentForm({ creating = false }: { creating?: boolean }) {
  return (
    <>
      <DeletedRecordBanner />
      {!creating && <Alert severity="info" sx={{ mb: 2 }}>تغییر وضعیت و مبالغ از طریق عملیات اختصاصی در صفحه جزئیات انجام می‌شود.</Alert>}
      <ReferenceInput source="orderId" reference="orders">
        <AutocompleteInput disabled={!creating} optionText={(record: RaRecord) => `${record.orderNumber} · ${formatToman(record.totalRial)}`}
          filterToQuery={(q) => ({ q })} label="سفارش مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <SelectInput
        source="provider" disabled={!creating}
        label="درگاه پرداخت"
        choices={creating ? [{ id: "card_to_card", name: "کارت‌به‌کارت (فیش واریزی)" }] : [
          { id: "digipay", name: "دیجی‌پی (اقساطی و اعتباری)" },
          { id: "zarinpal", name: "زرین‌پال" },
          { id: "card_to_card", name: "کارت‌به‌کارت (فیش واریزی)" },
          { id: "fake", name: "آزمایشی / شبیه‌ساز" },
        ]}
        defaultValue="card_to_card"
        validate={required()}
        fullWidth
      />
      <TextInput source="authority" disabled={!creating} label="شناسه پرداخت / Authority" helperText="در صورت خالی ماندن خودکار ساخته می‌شود" validate={maxLength(64)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <SelectInput source="status" disabled={!creating} label="وضعیت تراکنش" choices={creating ? paymentStatuses.filter((choice) => choice.id === "pending") : paymentStatuses} defaultValue="pending" validate={required()} fullWidth />
      <MoneyInput source="amountRial" disabled={!creating} label="مبلغ تراکنش (تومان)" validate={[required(), number()]} fullWidth />
      <TextInput source="refId" disabled={!creating} label="شماره مرجع / پیگیری بانکی" validate={creating ? [required(), maxLength(64)] : maxLength(64)} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="failureReason" label="توضیحات یا دلیل خطا" multiline minRows={2} fullWidth />
    </>
  );
}

export function PaymentCreate() {
  return (
    <Create title="ثبت فیش واریز دستی">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ provider: "card_to_card", status: "pending" }}>
        <Alert severity="info" sx={{ mb: 2 }}>مبلغ فیش باید با مبلغ نهایی سفارش برابر باشد. پرداخت‌های درگاه به‌صورت خودکار ثبت می‌شوند؛ این فرم برای ثبت و بررسی واریز بانکی است.</Alert>
        <PaymentForm creating />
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

function ReturnForm({ creating = false }: { creating?: boolean }) {
  return (
    <>
      <DeletedRecordBanner />
      {!creating && <Alert severity="info" sx={{ mb: 2 }}>تغییر وضعیت و مبالغ از طریق عملیات اختصاصی در صفحه جزئیات انجام می‌شود.</Alert>}
      <ReferenceInput source="orderId" reference="orders">
        <SelectInput disabled={!creating} optionText="orderNumber" label="شماره سفارش" validate={required()} fullWidth />
      </ReferenceInput>
      <ReferenceInput source="customerId" reference="customers">
        <SelectInput disabled={!creating} optionText="mobile" label="مشتری مربوطه" validate={required()} fullWidth />
      </ReferenceInput>
      <TextInput source="reason" label="دلیل مرجوعی" multiline minRows={3} validate={required()} fullWidth />
      <SelectInput source="status" disabled={!creating} label="وضعیت درخواست" choices={creating ? returnStatuses.filter((choice) => choice.id === "requested") : returnStatuses} defaultValue="requested" validate={required()} fullWidth />
      <MoneyInput source="refundRial" disabled={!creating} label="مبلغ بازپرداخت (تومان)" validate={number()} fullWidth />
      <TextInput source="resolutionNote" label="توضیحات رسیدگی" multiline minRows={2} fullWidth />
    </>
  );
}

export function ReturnCreate() {
  return (
    <Create title="ثبت مرجوعی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ status: "requested" }}>
        <ReturnForm creating />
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

type UsersTab = "users" | "mailboxes" | "telegram";

function parseUsersTab(searchQuery: string): UsersTab {
  const tab = new URLSearchParams(searchQuery).get("tab");
  if (tab === "mailboxes") return "mailboxes";
  if (tab === "telegram") return "telegram";
  return "users";
}

function UserScopedMailboxesSection() {
  const record = useRecordContext();
  if (!record?.id) return null;
  return (
    <ManagerMailboxesPanel
      adminUserId={String(record.id)}
      defaultDisplayName={typeof record.name === "string" ? record.name : undefined}
    />
  );
}

export function UserList() {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<UsersTab>(() => parseUsersTab(location.search));
  const [mailboxSummary, setMailboxSummary] = useState<ManagerMailboxRecord[]>([]);
  const [mailboxesVersion, setMailboxesVersion] = useState(0);

  useEffect(() => {
    setActiveTab(parseUsersTab(location.search));
  }, [location.search]);

  const loadMailboxSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/mail/mailboxes", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json().catch(() => ({}))) as {
        data?: { mailboxes?: ManagerMailboxRecord[] };
      };
      if (json.data?.mailboxes) {
        setMailboxSummary(json.data.mailboxes);
      }
    } catch {
      // Non-fatal: the main users grid renders without mailbox badges if mail API fails.
    }
  }, []);

  useEffect(() => {
    void loadMailboxSummary();
  }, [loadMailboxSummary, mailboxesVersion]);

  const mailboxesByAdminId = useMemo(() => {
    const map = new Map<string, ManagerMailboxRecord[]>();
    for (const box of mailboxSummary) {
      if (!box.adminUserId) continue;
      const list = map.get(box.adminUserId) ?? [];
      list.push(box);
      map.set(box.adminUserId, list);
    }
    return map;
  }, [mailboxSummary]);

  const handleTabChange = (_: unknown, val: UsersTab) => {
    setActiveTab(val);
    const nextHash = val === "users" ? "#/users" : `#/users?tab=${val}`;
    if (typeof window !== "undefined" && window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  return (
    <Box sx={{ width: "100%" }}>
      <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 2, backgroundColor: "#ffffff", borderRadius: 2.5, px: 2, pt: 1, boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          textColor="primary"
          indicatorColor="primary"
          variant="scrollable"
          scrollButtons="auto"
          aria-label="بخش حساب‌های مدیران، ایمیل‌های سازمانی و ربات تلگرام"
        >
          <Tab
            value="users"
            label="حساب‌های مدیران سامانه"
            icon={<ManageAccountsIcon />}
            iconPosition="start"
            sx={{ fontWeight: 700, fontSize: "0.875rem" }}
          />
          <Tab
            value="mailboxes"
            label={`مدیریت ایمیل‌های سازمانی (@azdast.ir)${mailboxSummary.length > 0 ? ` (${new Intl.NumberFormat("fa-IR").format(mailboxSummary.length)})` : ""}`}
            icon={<EmailIcon />}
            iconPosition="start"
            sx={{ fontWeight: 700, fontSize: "0.875rem", color: activeTab === "mailboxes" ? "#9c6b1c" : undefined }}
          />
          <Tab
            value="telegram"
            label="تنظیمات ربات و اعلان‌های تلگرام مدیران"
            icon={<TelegramIcon />}
            iconPosition="start"
            sx={{ fontWeight: 700, fontSize: "0.875rem", color: activeTab === "telegram" ? "#0284c7" : undefined }}
          />
        </Tabs>
      </Box>

      {activeTab === "users" ? (
        <Box>
          <Alert
            severity="info"
            sx={{ mb: 2, borderRadius: 2.5, alignItems: "center" }}
            action={
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button
                  variant="contained"
                  size="small"
                  color="secondary"
                  onClick={() => handleTabChange(null, "mailboxes")}
                  sx={{ fontWeight: 700, whiteSpace: "nowrap" }}
                >
                  مدیریت و CRUD ایمیل‌های مدیران
                </Button>
                <Button
                  href="/admin/mail"
                  variant="outlined"
                  size="small"
                  color="primary"
                  sx={{ fontWeight: 700, whiteSpace: "nowrap" }}
                >
                  ورود به وب‌میل
                </Button>
              </Box>
            }
          >
            برای ساخت، ویرایش آدرس (<code dir="ltr">@azdast.ir</code>)، تغییر رمز یا حذف ایمیل‌های سازمانی مدیران وارد تب <strong>«مدیریت ایمیل‌های سازمانی»</strong> شوید یا روی هر مدیر کلیک کنید.
          </Alert>
          <List title="حساب‌های مدیران" sort={{ field: "createdAt", order: "DESC" }} exporter={false}
          filters={[search("نام یا ایمیل مدیر"), <SelectInput key="role" source="role" label="نقش" choices={roleChoices} />, isDeletedFilter]}>
          <ResponsiveRows rowClick="show" primary={(record) => record.name} secondary={(record) => record.email}>
            <TextField source="name" label="نام" />
            <TextField source="email" label="ایمیل ورود" sx={mobileStyle} />
            <FunctionField
              label="ایمیل‌های سازمانی (@azdast.ir)"
              sortable={false}
              render={(record) => {
                const boxes = mailboxesByAdminId.get(String(record.id)) ?? [];
                if (boxes.length === 0) {
                  return <Chip label="بدون ایمیل" size="small" variant="outlined" sx={{ color: "text.secondary" }} />;
                }
                return (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {boxes.map((box) => (
                      <Chip
                        key={box.id}
                        size="small"
                        label={box.address}
                        color={box.isActive ? "success" : "default"}
                        variant={box.isActive ? "outlined" : "filled"}
                        sx={{
                          direction: "ltr",
                          fontFamily: "monospace",
                          fontSize: "0.72rem",
                          textDecoration: box.isActive ? "none" : "line-through",
                        }}
                      />
                    ))}
                  </Box>
                );
              }}
            />
            <FunctionField source="role" label="نقش" render={(record) => roleChoices.find((choice) => choice.id === record.role)?.name} />
            <BooleanField source="isActive" label="فعال" />
            <PersianDateField source="createdAt" label="تاریخ ایجاد" />
            <DeletedStatusField />
            <RowActionButtons />
          </ResponsiveRows>
        </List>
        </Box>
      ) : activeTab === "mailboxes" ? (
        <ManagerMailboxesPanel onChanged={() => setMailboxesVersion((v) => v + 1)} />
      ) : (
        <TelegramAdminSettings />
      )}
    </Box>
  );
}

export function UserShow() {
  return (
    <Show title="مشاهده حساب مدیر" actions={<ConsoleShowActions />}>
      <Box>
        <SimpleShowLayout>
          <DeletedRecordBanner />
          <TextField source="name" label="نام مدیر" />
          <TextField source="email" label="ایمیل ورود" sx={mobileStyle} />
          <FunctionField source="role" label="نقش" render={(record) => roleChoices.find((choice) => choice.id === record.role)?.name} />
          <BooleanField source="isActive" label="حساب فعال" />
          <PersianDateField source="createdAt" label="تاریخ ایجاد" />
          <PersianDateField source="updatedAt" label="آخرین ویرایش" />
        </SimpleShowLayout>
        <Box sx={{ px: 2, pb: 3 }}>
          <UserScopedMailboxesSection />
        </Box>
      </Box>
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
      <Alert severity="info" sx={{ mb: 2 }}>برای هر همکار حساب جداگانه بسازید. مدیر محتوا به تراکنش‌ها دسترسی ندارد؛ تغییر حساب بانکی مقصد فقط برای مدیر مجاز است.</Alert>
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
  return (
    <Edit title="ویرایش حساب مدیر" mutationMode="pessimistic" transform={userData} actions={<ConsoleShowActions />}>
      <Box>
        <SimpleForm toolbar={<ConsoleToolbar />}>
          <UserForm />
        </SimpleForm>
        <Box sx={{ px: 2, pb: 3 }}>
          <UserScopedMailboxesSection />
        </Box>
      </Box>
    </Edit>
  );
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

// ==================== HOME GALLERY ====================
export function HomeGalleryList() {
  return (
    <List title="گالری صفحه اصلی" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
      filters={[search("جست‌وجوی عنوان یا توضیحات"), <NullableBooleanInput key="published" source="isPublished" label="انتشار در سایت" />, isDeletedFilter]}>
      <ResponsiveRows rowClick="show" primary={(record) => record.titleFa} secondary={(record) => record.mediaType === "video" ? "ویدیو" : "عکس"}>
        <TextField source="titleFa" label="عنوان" />
        <FunctionField source="mediaType" label="نوع رسانه" render={(r) => r.mediaType === "video" ? "ویدیو" : "تصویر"} />
        <TextField source="mediaUrl" label="آدرس فایل" sx={mobileStyle} />
        <BooleanField source="isPublished" label="منتشرشده" />
        <NumberField source="sortOrder" label="ترتیب نمایش" locales="fa-IR" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />
        <DeletedStatusField />
        <RowActionButtons />
      </ResponsiveRows>
    </List>
  );
}

export function HomeGalleryShow() {
  return (
    <Show title="جزئیات آیتم گالری" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="titleFa" label="عنوان فارسی" />
        <FunctionField source="mediaType" label="نوع رسانه" render={(r) => r.mediaType === "video" ? "ویدیو" : "تصویر"} />
        <TextField source="mediaUrl" label="آدرس فایل یا ویدیو" sx={mobileStyle} />
        <TextField source="thumbnailUrl" label="آدرس پیش‌نمایش" sx={mobileStyle} />
        <TextField source="descriptionFa" label="توضیحات" sx={{ whiteSpace: "pre-wrap" }} />
        <BooleanField source="isPublished" label="منتشرشده در صفحه اصلی" />
        <NumberField source="sortOrder" label="ترتیب نمایش" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />
      </SimpleShowLayout>
    </Show>
  );
}

function HomeGalleryForm() {
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="titleFa" label="عنوان آیتم گالری" validate={[required(), maxLength(160)]} fullWidth />
      <SelectInput
        source="mediaType"
        label="نوع رسانه"
        choices={[
          { id: "image", name: "عکس" },
          { id: "video", name: "ویدیو (MP4/HLS/Aparat)" },
        ]}
        defaultValue="image"
        validate={required()}
        fullWidth
      />
      <TextInput source="mediaUrl" label="آدرس فایل رسانه (URL)" helperText="https://... یا /uploads/..." validate={[required()]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <MediaUploadInput source="mediaUrl" />
      <TextInput source="thumbnailUrl" label="آدرس تصویر پیش‌نمایش (اختیاری)" fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="descriptionFa" label="توضیحات کوتاه / داستان شالیکوبی" multiline minRows={2} fullWidth />
      <NumberInput source="sortOrder" label="ترتیب نمایش (عدد کمتر = اولویت بالاتر)" defaultValue={0} fullWidth />
      <BooleanInput source="isPublished" label="انتشار در صفحه اصلی" defaultValue={true} />
    </>
  );
}

export function HomeGalleryCreate() {
  return (
    <Create title="افزودن آیتم جدید به گالری">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ mediaType: "image", isPublished: true, sortOrder: 0 }}>
        <HomeGalleryForm />
      </SimpleForm>
    </Create>
  );
}

export function HomeGalleryEdit() {
  return (
    <Edit title="ویرایش آیتم گالری" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <HomeGalleryForm />
      </SimpleForm>
    </Edit>
  );
}

// ==================== PACKAGING OPTIONS ====================
export function PackagingOptionList() {
  return (
    <List title="انواع بسته‌بندی و وزن‌ها" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
      filterDefaultValues={{ isDeleted: "all" }}
      filters={[search("جست‌وجوی عنوان یا جنس کیسه"), <NullableBooleanInput key="active" source="isActive" label="فعال" />, isDeletedFilter]}>
      <ResponsiveRows rowClick="show" primary={(record) => record.nameFa} secondary={(record) => `${formatKg(record.weightG)} · ${record.bagMaterialFa}`}>
        <TextField source="nameFa" label="نام بسته" />
        <WeightField source="weightG" label="وزن بسته" />
        <TextField source="bagMaterialFa" label="نوع و جنس کیسه" />
        <TomanField source="defaultPackagingFeeRial" label="هزینه پیش‌فرض بسته‌بندی" />
        <NumberField source="sortOrder" label="ترتیب نمایش" locales="fa-IR" />
        <BooleanField source="isActive" label="فعال" />
        <DeletedStatusField />
        <RowActionButtons />
      </ResponsiveRows>
    </List>
  );
}

export function PackagingOptionShow() {
  return (
    <Show title="جزئیات نوع بسته‌بندی" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="nameFa" label="عنوان بسته" />
        <WeightField source="weightG" label="وزن" />
        <TextField source="bagMaterialFa" label="جنس کیسه و مشخصات" />
        <TomanField source="defaultPackagingFeeRial" label="هزینه بسته‌بندی (تومان)" />
        <NumberField source="sortOrder" label="ترتیب نمایش" />
        <BooleanField source="isActive" label="فعال" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />
      </SimpleShowLayout>
    </Show>
  );
}

function PackagingOptionForm() {
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="nameFa" label="عنوان بسته" helperText="مثال: کیسه متقال سنتی ۱۰ کیلویی" validate={[required(), maxLength(128)]} fullWidth />
      <NumberInput source="weightG" label="وزن خالص بسته به گرم (یکتا)" helperText="مثال: 10000 برای ۱۰ کیلوگرم، 350 برای ۳۵۰ گرم" validate={[required(), number()]} min={1} fullWidth />
      <TextInput source="bagMaterialFa" label="نوع و جنس کیسه" defaultValue="کیسه متقال سنتی" validate={[required(), maxLength(128)]} fullWidth />
      <MoneyInput source="defaultPackagingFeeRial" label="هزینه پیش‌فرض بسته‌بندی (تومان)" defaultValue={0} validate={[number()]} fullWidth />
      <NumberInput source="sortOrder" label="ترتیب نمایش" defaultValue={0} fullWidth />
      <BooleanInput source="isActive" label="فعال و قابل انتخاب توسط مشتریان" defaultValue={true} />
    </>
  );
}

export function PackagingOptionCreate() {
  return (
    <Create title="افزودن نوع بسته‌بندی جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ bagMaterialFa: "کیسه متقال سنتی", defaultPackagingFeeRial: 0, sortOrder: 0, isActive: true }}>
        <PackagingOptionForm />
      </SimpleForm>
    </Create>
  );
}

export function PackagingOptionEdit() {
  return (
    <Edit title="ویرایش نوع بسته‌بندی" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <PackagingOptionForm />
      </SimpleForm>
    </Edit>
  );
}

// ==================== PRODUCT BADGES ====================
export function ProductBadgeList() {
  return (
    <List title="نشان‌ها و مزایای حاشیه صفحه" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
      filters={[search("جست‌وجوی عنوان یا توضیح"), <NullableBooleanInput key="active" source="isActive" label="فعال" />, isDeletedFilter]}>
      <ResponsiveRows rowClick="show" primary={(record) => `${record.iconEmoji} ${record.titleFa}`} secondary={(record) => record.subtitleFa}>
        <TextField source="iconEmoji" label="آیکون" />
        <TextField source="titleFa" label="عنوان نشان" />
        <TextField source="subtitleFa" label="توضیح کوتاه" />
        <NumberField source="sortOrder" label="ترتیب نمایش" locales="fa-IR" />
        <BooleanField source="isActive" label="فعال" />
        <DeletedStatusField />
        <RowActionButtons />
      </ResponsiveRows>
    </List>
  );
}

export function ProductBadgeShow() {
  return (
    <Show title="جزئیات نشان حاشیه صفحه" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="iconEmoji" label="آیکون / اموجی" />
        <TextField source="titleFa" label="عنوان" />
        <TextField source="subtitleFa" label="توضیح کامل" />
        <NumberField source="sortOrder" label="ترتیب نمایش" />
        <BooleanField source="isActive" label="فعال" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />
      </SimpleShowLayout>
    </Show>
  );
}

function ProductBadgeForm() {
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="iconEmoji" label="اموجی یا آیکون" helperText="مثال: 🌾 یا 🛡️ یا ✨" defaultValue="🌾" validate={[required(), maxLength(16)]} fullWidth />
      <TextInput source="titleFa" label="عنوان نشان" helperText="مثال: کیسه متقال سنتی یا ضمانت ۱۰ روزه پخت" validate={[required(), maxLength(128)]} fullWidth />
      <TextInput source="subtitleFa" label="توضیح زیر عنوان" helperText="مثال: محافظ عطر و رطوبت طبیعی برنج بدون تعریق دانه" validate={[required(), maxLength(256)]} fullWidth />
      <NumberInput source="sortOrder" label="ترتیب نمایش" defaultValue={0} fullWidth />
      <BooleanInput source="isActive" label="نمایش فعال در صفحه محصول و محموله" defaultValue={true} />
    </>
  );
}

export function ProductBadgeCreate() {
  return (
    <Create title="افزودن نشان جدید به حاشیه محصول">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ iconEmoji: "🌾", isActive: true, sortOrder: 0 }}>
        <ProductBadgeForm />
      </SimpleForm>
    </Create>
  );
}

export function ProductBadgeEdit() {
  return (
    <Edit title="ویرایش نشان حاشیه محصول" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <ProductBadgeForm />
      </SimpleForm>
    </Edit>
  );
}

// ==================== COUPONS ====================
export function OneClickCouponGeneratorButton() {
  const [create, { isLoading }] = useCreate();
  const notify = useNotify();
  const refresh = useRefresh();

  const handleGenerate = async () => {
    const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    const code = `AZDAST-${randomSuffix}`;
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);

    try {
      await create("coupons", {
        data: {
          code,
          discountType: "percentage",
          discountValue: 15,
          maxDiscountToman: 200000,
          minOrderToman: 500000,
          usageLimit: 100,
          expiresAt: nextMonth.toISOString(),
          isActive: true,
        },
      });
      notify(`کد تخفیف ${code} (۱۵٪ تا سقف ۲۰۰ هزار تومان) با ۱ کلیک ساخته شد.`, { type: "success" });
      refresh();
    } catch (err: any) {
      notify(err?.message || "خطا در ساخت کد تخفیف", { type: "error" });
    }
  };

  return (
    <Button
      variant="contained"
      color="secondary"
      onClick={handleGenerate}
      disabled={isLoading}
      sx={{ fontWeight: 700, ml: 1 }}
    >
      ⚡ ایجاد اتوماتیک کد تخفیف (۱ کلیک)
    </Button>
  );
}

function CouponListActions() {
  return (
    <TopToolbar>
      <OneClickCouponGeneratorButton />
      <CreateButton label="ساخت کد دستی" />
    </TopToolbar>
  );
}

export function CouponList() {
  return (
    <List title="کدهای تخفیف" sort={{ field: "createdAt", order: "DESC" }} actions={<CouponListActions />} exporter={false}
      filters={[search("جست‌وجوی کد تخفیف"), <NullableBooleanInput key="active" source="isActive" label="فعال" />, isDeletedFilter]}>
      <ResponsiveRows rowClick="show" primary={(record) => record.code} secondary={(record) => record.discountType === "percentage" ? `${record.discountValue}٪ تخفیف` : `${formatToman(record.discountValue * 10)} تخفیف`}>
        <TextField source="code" label="کد تخفیف" sx={{ fontWeight: 700, direction: "ltr" }} />
        <FunctionField source="discountType" label="نوع تخفیف" render={(r) => r.discountType === "percentage" ? "درصدی" : "مبلغ ثابت (تومان)"} />
        <FunctionField source="discountValue" label="مقدار تخفیف" render={(r) => r.discountType === "percentage" ? `${r.discountValue}٪` : `${new Intl.NumberFormat("fa-IR").format(r.discountValue)} تومان`} />
        <FunctionField source="maxDiscountToman" label="سقف تخفیف" render={(r) => r.maxDiscountToman ? `${new Intl.NumberFormat("fa-IR").format(r.maxDiscountToman)} تومان` : "نامحدود"} />
        <FunctionField source="minOrderToman" label="حداقل خرید" render={(r) => r.minOrderToman ? `${new Intl.NumberFormat("fa-IR").format(r.minOrderToman)} تومان` : "بدون شرط"} />
        <FunctionField label="تعداد مصرف" render={(r) => `${r.usageCount ?? 0} از ${r.usageLimit ?? "نامحدود"}`} />
        <NumberField source="paidOrderCount" label="سفارش‌های پرداخت‌شده" sortable={false} />
        <TomanField source="paidMerchandiseRial" label="فروش کالا پس از تخفیف" sortable={false} />
        <NumberField source="eligibleOrderCount" label="سفارش‌های خارج از مهلت ضمانت" sortable={false} />
        <TomanField source="eligibleMerchandiseRial" label="مبنای تسویه پس از ضمانت" sortable={false} />
        <PersianDateField source="expiresAt" label="تاریخ انقضا" />
        <BooleanField source="isActive" label="فعال" />
        <DeletedStatusField />
        <RowActionButtons />
      </ResponsiveRows>
    </List>
  );
}

export function CouponShow() {
  return (
    <Show title="جزئیات کد تخفیف" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="code" label="کد تخفیف" sx={{ fontWeight: 700, direction: "ltr" }} />
        <FunctionField source="discountType" label="نوع تخفیف" render={(r) => r.discountType === "percentage" ? "درصدی" : "مبلغ ثابت (تومان)"} />
        <FunctionField source="discountValue" label="مقدار تخفیف" render={(r) => r.discountType === "percentage" ? `${r.discountValue}٪` : `${new Intl.NumberFormat("fa-IR").format(r.discountValue)} تومان`} />
        <FunctionField source="maxDiscountToman" label="سقف تخفیف (تومان)" render={(r) => r.maxDiscountToman ? `${new Intl.NumberFormat("fa-IR").format(r.maxDiscountToman)} تومان` : "نامحدود"} />
        <FunctionField source="minOrderToman" label="حداقل مبلغ خرید (تومان)" render={(r) => r.minOrderToman ? `${new Intl.NumberFormat("fa-IR").format(r.minOrderToman)} تومان` : "بدون شرط"} />
        <NumberField source="usageLimit" label="سقف تعداد استفاده کل" />
        <NumberField source="usageCount" label="تعداد استفاده‌شده تا کنون" />
        <Alert severity="info">مبنای گزارش، مبلغ کالا پس از تخفیف و بدون هزینه ارسال است. سفارش واجد شرایط تسویه باید تحویل شده و بیش از ۱۰ روز از تحویل آن گذشته باشد؛ سفارش مرجوعی محاسبه نمی‌شود. نرخ پورسانت در این گزارش تعیین نشده است.</Alert>
        <NumberField source="paidOrderCount" label="تعداد سفارش‌های پرداخت‌شده" sortable={false} />
        <TomanField source="paidMerchandiseRial" label="فروش کالا پس از تخفیف (بدون ارسال)" sortable={false} />
        <NumberField source="eligibleOrderCount" label="سفارش‌های تحویل‌شده پس از مهلت ضمانت" sortable={false} />
        <TomanField source="eligibleMerchandiseRial" label="مبنای تسویه پس از ضمانت (بدون ارسال)" sortable={false} />
        <PersianDateField source="expiresAt" label="زمان انقضا" />
        <BooleanField source="isActive" label="فعال" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />
      </SimpleShowLayout>
    </Show>
  );
}

function CouponForm() {
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="code" label="کد تخفیف (انگلیسی و عدد)" helperText="مثال: NOWRUZ1405 یا AZDAST-VIP" validate={[required(), minLength(3), maxLength(64)]} fullWidth sx={{ "& input": { direction: "ltr", textTransform: "uppercase" } }} />
      <SelectInput
        source="discountType"
        label="نوع تخفیف"
        choices={[
          { id: "percentage", name: "درصدی (مثلاً ۱۰٪)" },
          { id: "fixed_toman", name: "مبلغ ثابت به تومان (مثلاً ۵۰,۰۰۰ تومان)" },
        ]}
        defaultValue="percentage"
        validate={required()}
        fullWidth
      />
      <FormDataConsumer>
        {({ formData }) => formData.discountType === "fixed_toman"
          ? <MoneyInput source="discountValue" label="مبلغ تخفیف (تومان)" storedUnit="toman" validate={[required(), number()]} />
          : <NumberInput source="discountValue" label="درصد تخفیف" validate={[required(), number()]} min={1} max={100} fullWidth />}
      </FormDataConsumer>
      <MoneyInput source="maxDiscountToman" label="سقف تخفیف (تومان، اختیاری)" storedUnit="toman" validate={number()} />
      <MoneyInput source="minOrderToman" label="حداقل خرید (تومان)" storedUnit="toman" defaultValue={0} validate={number()} />
      <NumberInput source="usageLimit" label="حداکثر دفعات قابل استفاده (اختیاری)" min={1} fullWidth />
      <TextInput source="expiresAt" label="تاریخ انقضا (فرمت ISO یا خالی برای نامحدود)" helperText="مثال: 2026-12-31T23:59:59Z" fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <BooleanInput source="isActive" label="کد تخفیف فعال و قابل استفاده است" defaultValue={true} />
    </>
  );
}

export function CouponCreate() {
  return (
    <Create title="تعریف کد تخفیف جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ discountType: "percentage", discountValue: 10, minOrderToman: 0, isActive: true }}>
        <CouponForm />
      </SimpleForm>
    </Create>
  );
}

export function CouponEdit() {
  return (
    <Edit title="ویرایش کد تخفیف" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <CouponForm />
      </SimpleForm>
    </Edit>
  );
}

// ==================== PICKUP LOCATIONS ====================
export function PickupLocationList() {
  return (
    <List title="مراکز تحویل حضوری" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
      filters={[search("جست‌وجوی عنوان یا آدرس"), <NullableBooleanInput key="active" source="isActive" label="فعال" />, isDeletedFilter]}>
      <ResponsiveRows rowClick="show" primary={(record) => record.titleFa} secondary={(record) => `${record.province}، ${record.city} · ${record.phone}`}>
        <TextField source="titleFa" label="عنوان مرکز" />
        <TextField source="city" label="شهر" />
        <TextField source="province" label="استان" />
        <TextField source="estimatedReadyTimeFa" label="زمان تخمینی تحویل" />
        <TextField source="phone" label="شماره تماس" sx={mobileStyle} />
        <TextField source="operatingHoursFa" label="ساعات کاری" />
        <NumberField source="sortOrder" label="ترتیب نمایش" locales="fa-IR" />
        <BooleanField source="isActive" label="فعال" />
        <DeletedStatusField />
        <RowActionButtons />
      </ResponsiveRows>
    </List>
  );
}

export function PickupLocationShow() {
  return (
    <Show title="جزئیات مرکز تحویل حضوری" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="titleFa" label="عنوان مرکز تحویل" />
        <TextField source="province" label="استان" /><TextField source="city" label="شهر" />
        <TextField source="addressFa" label="نشانی کامل" sx={{ whiteSpace: "pre-wrap" }} />
        <TextField source="estimatedReadyTimeFa" label="تخمین زمان پردازش و تحویل" />
        <TextField source="phone" label="تلفن تماس هماهنگی" sx={mobileStyle} />
        <TextField source="operatingHoursFa" label="ساعات کاری و تحویل" />
        <TextField source="mapUrl" label="لینک نشان یا گوگل‌مپ" sx={mobileStyle} />
        <NumberField source="sortOrder" label="ترتیب نمایش" />
        <BooleanField source="isActive" label="فعال" />
        <PersianDateField source="createdAt" label="زمان ایجاد" />

        <Box sx={{ mt: 3, width: "100%" }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            موجودی محموله‌ها در این مرکز تحویل حضوری
          </Typography>
          <ArrayField source="inventory" label="موجودی‌ها">
            <Datagrid bulkActionButtons={false}>
              <TextField source="lotCode" label="کد محموله" />
              <TextField source="varietyNameFa" label="محصول / گونه" />
              <WeightField source="quantityOnHandG" label="موجودی در این مرکز" />
            </Datagrid>
          </ArrayField>
        </Box>
      </SimpleShowLayout>
    </Show>
  );
}

function PickupLocationForm() {
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="titleFa" label="عنوان مرکز تحویل" helperText="مثال: انبار مرکزی فریدونکنار یا دفتر تهران" validate={[required(), maxLength(160)]} fullWidth />
      <TextInput source="province" label="استان" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="city" label="شهر" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="addressFa" label="نشانی دقیق" multiline minRows={2} validate={[required()]} fullWidth />
      <TextInput
        source="estimatedReadyTimeFa"
        label="تخمین زمان پردازش و تحویل"
        helperText="مثال: تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش"
        defaultValue="تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش"
        validate={[required(), maxLength(128)]}
        fullWidth
      />
      <TextInput source="phone" label="شماره تلفن هماهنگی تحویل" helperText="مثال: 09917540350" validate={[required()]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="operatingHoursFa" label="ساعات کاری تحویل" helperText="مثال: شنبه تا چهارشنبه ۹ تا ۱۷" validate={[required(), maxLength(160)]} fullWidth />
      <TextInput source="mapUrl" label="لینک نقشه (گوگل‌مپ یا نشان، اختیاری)" fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <NumberInput source="sortOrder" label="ترتیب نمایش" defaultValue={0} fullWidth />
      <BooleanInput source="isActive" label="مرکز فعال و قابل انتخاب در تسویه‌حساب" defaultValue={true} />
    </>
  );
}

export function PickupLocationCreate() {
  return (
    <Create title="افزودن مرکز تحویل حضوری جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ isActive: true, sortOrder: 0, estimatedReadyTimeFa: "تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش" }}>
        <PickupLocationForm />
      </SimpleForm>
    </Create>
  );
}

export function PickupLocationEdit() {
  return (
    <Edit title="ویرایش مرکز تحویل حضوری" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <PickupLocationForm />
        <Box sx={{ mt: 3, mb: 2, width: "100%" }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
            ثبت موجودی محموله‌ها در این مرکز
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
            موجودی هر یک از محموله‌های ثبت‌شده را برای این مرکز به گرم وارد کنید (پیش‌فرض تمام محموله‌ها صفر است). برای نمونه: ۵۰ کیلوگرم = 50000 گرم.
          </Typography>
          <ArrayInput source="inventory" label="موجودی به تفکیک محموله‌ها">
            <SimpleFormIterator disableAdd disableRemove disableReordering>
              <TextInput source="lotCode" label="کد محموله" disabled sx={{ width: 140 }} />
              <TextInput source="varietyNameFa" label="عنوان محصول" disabled sx={{ width: 220 }} />
              <NumberInput
                source="quantityOnHandG"
                label="موجودی در این مرکز (به گرم)"
                defaultValue={0}
                validate={[number()]}
                min={0}
                sx={{ width: 220 }}
              />
            </SimpleFormIterator>
          </ArrayInput>
        </Box>
      </SimpleForm>
    </Edit>
  );
}

const guideFilters = [
  search("جستجو در عنوان یا متن…"),
  <TextInput key="category" source="category" label="دسته‌بندی" />,
  <NullableBooleanInput key="isPublished" source="isPublished" label="وضعیت انتشار" />,
  isDeletedFilter,
];

function GuideForm() {
  const record = useRecordContext();
  return (
    <>
      <DeletedRecordBanner />
      <TextInput source="title" label="عنوان مقاله *" validate={[required(), minLength(3)]} fullWidth />
      <TextInput
        source="slug"
        label="شناسه آدرس (Slug انگلیسی) *"
        validate={[required(), slugValidator]}
        helperText="شناسه یکتای آدرس مقاله در /guides/[slug] (فقط حروف کوچک انگلیسی، عدد و خط تیره)"
        fullWidth
      />
      <TextInput
        source="category"
        label="دسته‌بندی *"
        validate={[required()]}
        helperText="مانند: شناخت و انتخاب برنج، پخت و نگهداری، خرید و سفارش"
        fullWidth
      />
      <TextInput
        source="summary"
        label="خلاصه کوتاه مقاله *"
        validate={[required(), minLength(10)]}
        multiline
        minRows={2}
        fullWidth
      />
      <TextInput
        source="content"
        label="متن کامل مقاله"
        multiline
        minRows={8}
        helperText="می‌توانید پاراگراف‌های مقاله را با یک سطر خالی از هم جدا کنید."
        fullWidth
      />
      <TextInput
        source="heroImageUrl"
        label="نشانی تصویر شاخص مقاله"
        helperText="نشانی تصویر آپلودشده یا لینک کامل HTTPS"
        validate={imageValidator}
        fullWidth
        sx={{ "& input": { direction: "ltr" } }}
      />
      <MultiImageUploadInput heroSource="heroImageUrl" gallerySource="galleryImageUrls" label="تصاویر و گالری مقاله (چندتصویری)" />
      <NumberInput source="sortOrder" label="ترتیب نمایش" defaultValue={0} fullWidth />
      <BooleanInput source="isPublished" label="منتشر شده (قابل مشاهده در سایت)" defaultValue={true} />
    </>
  );
}

export function GuideList() {
  return (
    <List title="مدیریت مقالات راهنما" filters={guideFilters} sort={{ field: "sortOrder", order: "ASC" }}>
      <Datagrid rowClick="show">
        <TextField source="title" label="عنوان مقاله" />
        <TextField source="slug" label="اسلاگ" />
        <TextField source="category" label="دسته‌بندی" />
        <FunctionField
          label="خلاصه"
          render={(r: RaRecord) => {
            const text = String(r.summary ?? "");
            return text.length > 50 ? `${text.slice(0, 50)}…` : text;
          }}
        />
        <NumberField source="sortOrder" label="ترتیب" />
        <BooleanField source="isPublished" label="منتشر شده" />
        <PersianDateField source="createdAt" label="تاریخ ثبت" />
        <DeletedStatusField />
        <RowActionButtons />
      </Datagrid>
    </List>
  );
}

export function GuideShow() {
  return (
    <Show title="مشاهده مقاله راهنما" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="title" label="عنوان مقاله" />
        <TextField source="slug" label="اسلاگ" />
        <TextField source="category" label="دسته‌بندی" />
        <TextField source="summary" label="خلاصه" />
        <TextField source="content" label="متن کامل" />
        <ImageField source="heroImageUrl" label="تصویر شاخص" sx={{ "& img": { maxWidth: 300, borderRadius: 2 } }} />
        <NumberField source="sortOrder" label="ترتیب" />
        <BooleanField source="isPublished" label="منتشر شده" />
        <PersianDateField source="createdAt" label="تاریخ ایجاد" />
        <PersianDateField source="updatedAt" label="تاریخ به‌روزرسانی" />
        <FunctionField
          label="لینک در سایت"
          render={(r: RaRecord) => (
            <Button
              variant="outlined"
              size="small"
              href={`/guides/${r.slug}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              مشاهده در سایت ↗
            </Button>
          )}
        />
      </SimpleShowLayout>
    </Show>
  );
}

export function GuideCreate() {
  return (
    <Create title="افزودن مقاله راهنمای جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ isPublished: true, sortOrder: 0 }}>
        <GuideForm />
      </SimpleForm>
    </Create>
  );
}

export function GuideEdit() {
  return (
    <Edit title="ویرایش مقاله راهنما" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <GuideForm />
      </SimpleForm>
    </Edit>
  );
}

const shippingMethodFilters = [
  search("جست‌وجو در عنوان یا کد…"),
  isDeletedFilter,
];

function ShippingMethodForm() {
  return (
    <>
      <DeletedRecordBanner />
      <Alert severity="info" sx={{ mb: 2 }}>
        با غیرفعال کردن یک روش ارسال، آن روش بلافاصله از گزینه‌های تسویه‌حساب مشتریان در وبسایت حذف خواهد شد.
      </Alert>
      <TextInput source="titleFa" label="عنوان روش ارسال" helperText="مثلاً: ارسال با پست پیشتاز" validate={[required(), maxLength(160)]} fullWidth />
      <TextInput source="code" label="کد یکتا (شناسه انگلیسی)" helperText="مثلاً: post, tipax, courier, freight, in_person" validate={[required(), maxLength(32)]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="badgeFa" label="نشان / برچسب" helperText="مثلاً: پست سراسری، اکسپرس، تحویل همان روز، رایگان" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="estimatedDays" label="مدت زمان تخمینی تحویل" helperText="مثلاً: ۲ تا ۴ روز کاری" validate={[required(), maxLength(64)]} fullWidth />
      <TextInput source="subtitleFa" label="توضیحات تکمیلی" multiline minRows={2} helperText="توضیحاتی که زیر نام روش در سبد خرید نمایش داده می‌شود" validate={required()} fullWidth />
      <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", my: 1 }}>
        <BooleanInput source="isActive" label="فعال (نمایش و قابل انتخاب در وبسایت)" defaultValue={true} />
        <BooleanInput source="isFreight" label="پس‌کرایه (پرداخت کرایه در محل پایانه باربری مقصد)" defaultValue={false} />
      </Box>
      <Typography variant="subtitle2" sx={{ mt: 2, mb: 1, fontWeight: 700 }}>
        تعرفه‌های مازاد روش ارسال (علاوه بر نرخ منطقه):
      </Typography>
      <MoneyInput source="extraBaseFeeRial" label="هزینه پایه اضافه (تومان)" validate={[number()]} fullWidth />
      <MoneyInput source="extraPerKgRial" label="هزینه هر کیلوگرم اضافه (تومان)" validate={[number()]} fullWidth />
      <MoneyInput source="freeShippingThresholdRial" label="حداقل خرید برای ارسال رایگان این روش (تومان)" fullWidth />
      <NumberInput source="sortOrder" label="ترتیب نمایش" defaultValue={0} validate={[number()]} />
    </>
  );
}

export function ShippingMethodList() {
  return (
    <List title="روش‌های ارسال" filters={shippingMethodFilters} perPage={25} sort={{ field: "sortOrder", order: "ASC" }}>
      <Datagrid bulkActionButtons={false} rowClick="show">
        <TextField source="titleFa" label="عنوان روش ارسال" />
        <TextField source="code" label="کد" />
        <TextField source="badgeFa" label="برچسب" />
        <TextField source="estimatedDays" label="زمان تخمینی" />
        <TomanField source="extraBaseFeeRial" label="پایه اضافه" />
        <TomanField source="extraPerKgRial" label="هر کیلو اضافه" />
        <TomanField source="freeShippingThresholdRial" label="سقف رایگان" />
        <BooleanField source="isFreight" label="پس‌کرایه" />
        <BooleanField source="isActive" label="فعال" />
        <NumberField source="sortOrder" label="ترتیب" />
        <DeletedStatusField />
        <RowActionButtons />
      </Datagrid>
    </List>
  );
}

export function ShippingMethodShow() {
  return (
    <Show title="مشاهده روش ارسال" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="titleFa" label="عنوان روش ارسال" />
        <TextField source="code" label="کد یکتا" />
        <TextField source="badgeFa" label="برچسب" />
        <TextField source="estimatedDays" label="مدت زمان تخمینی" />
        <TextField source="subtitleFa" label="توضیحات" />
        <TomanField source="extraBaseFeeRial" label="هزینه پایه اضافه" />
        <TomanField source="extraPerKgRial" label="هزینه هر کیلو اضافه" />
        <TomanField source="freeShippingThresholdRial" label="سقف ارسال رایگان" />
        <BooleanField source="isFreight" label="پس‌کرایه" />
        <BooleanField source="isActive" label="فعال" />
        <NumberField source="sortOrder" label="ترتیب نمایش" />
        <PersianDateField source="createdAt" label="تاریخ ایجاد" />
        <PersianDateField source="updatedAt" label="تاریخ به‌روزرسانی" />
      </SimpleShowLayout>
    </Show>
  );
}

export function ShippingMethodCreate() {
  return (
    <Create title="افزودن روش ارسال جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ isActive: true, isFreight: false, extraBaseFeeRial: 0, extraPerKgRial: 0, sortOrder: 0 }}>
        <ShippingMethodForm />
      </SimpleForm>
    </Create>
  );
}

export function ShippingMethodEdit() {
  return (
    <Edit title="ویرایش روش ارسال" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <ShippingMethodForm />
      </SimpleForm>
    </Edit>
  );
}

const shippingZoneFilters = [
  search("جست‌وجو در نام منطقه یا کد یا استان…"),
  isDeletedFilter,
];

function ShippingZoneForm() {
  return (
    <>
      <DeletedRecordBanner />
      <Alert severity="info" sx={{ mb: 2 }}>
        تغییر هزینه پایه و نرخ هر کیلوگرم بلافاصله در محاسبه کرایه سفارش‌های مقاصد این منطقه اعمال می‌گردد.
      </Alert>
      <TextInput source="labelFa" label="عنوان منطقه" helperText="مثلاً: شمال کشور (مبدأ) یا تهران یا سایر استان‌ها" validate={[required(), maxLength(160)]} fullWidth />
      <TextInput source="code" label="کد یکتا (انگلیسی)" helperText="مثلاً: north, tehran, rest_of_country" validate={[required(), maxLength(32)]} fullWidth sx={{ "& input": { direction: "ltr" } }} />
      <TextInput source="provincesFa" label="استان‌های تحت پوشش" helperText="نام استان‌ها جداشده با کاما (مثال: گیلان، مازندران، گلستان)" multiline minRows={2} validate={required()} fullWidth />
      <Typography variant="subtitle2" sx={{ mt: 2, mb: 1, fontWeight: 700 }}>
        نرخ‌های محاسبه ارسال برای این منطقه:
      </Typography>
      <MoneyInput source="baseFeeRial" label="هزینه پایه ورودی منطقه (تومان)" validate={[required(), number()]} fullWidth />
      <MoneyInput source="perKgRial" label="هزینه به ازای هر کیلوگرم (تومان)" validate={[required(), number()]} fullWidth />
      <BooleanInput source="isActive" label="فعال" defaultValue={true} />
      <NumberInput source="sortOrder" label="ترتیب نمایش" defaultValue={0} validate={[number()]} />
    </>
  );
}

export function ShippingZoneList() {
  return (
    <List title="مناطق و تعرفه‌های ارسال" filters={shippingZoneFilters} perPage={25} sort={{ field: "sortOrder", order: "ASC" }}>
      <Datagrid bulkActionButtons={false} rowClick="show">
        <TextField source="labelFa" label="عنوان منطقه" />
        <TextField source="code" label="کد" />
        <TextField source="provincesFa" label="استان‌های تحت پوشش" />
        <TomanField source="baseFeeRial" label="هزینه پایه" />
        <TomanField source="perKgRial" label="هزینه هر کیلو" />
        <BooleanField source="isActive" label="فعال" />
        <NumberField source="sortOrder" label="ترتیب" />
        <DeletedStatusField />
        <RowActionButtons />
      </Datagrid>
    </List>
  );
}

export function ShippingZoneShow() {
  return (
    <Show title="مشاهده منطقه ارسال" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="labelFa" label="عنوان منطقه" />
        <TextField source="code" label="کد یکتا" />
        <TextField source="provincesFa" label="استان‌های تحت پوشش" />
        <TomanField source="baseFeeRial" label="هزینه پایه ورودی" />
        <TomanField source="perKgRial" label="هزینه هر کیلوگرم" />
        <BooleanField source="isActive" label="فعال" />
        <NumberField source="sortOrder" label="ترتیب" />
        <PersianDateField source="createdAt" label="تاریخ ایجاد" />
        <PersianDateField source="updatedAt" label="تاریخ به‌روزرسانی" />
      </SimpleShowLayout>
    </Show>
  );
}

export function ShippingZoneCreate() {
  return (
    <Create title="افزودن منطقه ارسال جدید">
      <SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ isActive: true, baseFeeRial: 0, perKgRial: 0, sortOrder: 0 }}>
        <ShippingZoneForm />
      </SimpleForm>
    </Create>
  );
}

export function ShippingZoneEdit() {
  return (
    <Edit title="ویرایش منطقه و تعرفه ارسال" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <ShippingZoneForm />
      </SimpleForm>
    </Edit>
  );
}

export function BankAccountList() {
  return <List title="حساب‌های بانکی فروشگاه" sort={{ field: "sortOrder", order: "ASC" }} exporter={false}
    filters={[search("جست‌وجوی بانک یا صاحب حساب"), <NullableBooleanInput key="active" source="isActive" label="فعال برای واریز" />, isDeletedFilter]}>
    <ResponsiveRows primary={(record) => `${record.bankName} — ${record.accountHolder}`} secondary={(record) => record.isActive ? "فعال برای واریز مشتری" : "غیرفعال"}>
      <TextField source="bankName" label="بانک" />
      <TextField source="accountHolder" label="صاحب حساب" />
      <TextField source="cardNumber" label="شماره کارت" sx={mobileStyle} sortable={false} />
      <BooleanField source="isActive" label="فعال برای واریز" />
      <NumberField source="sortOrder" label="اولویت" />
      <DeletedStatusField />
      <RowActionButtons />
    </ResponsiveRows>
  </List>;
}

export function BankAccountShow() {
  return <Show title="مشخصات حساب بانکی فروشگاه" actions={<ConsoleShowActions />}><SimpleShowLayout>
    <DeletedRecordBanner />
    <TextField source="bankName" label="بانک" />
    <TextField source="accountHolder" label="صاحب حساب" />
    <TextField source="cardNumber" label="شماره کارت" sx={mobileStyle} />
    <TextField source="iban" label="شماره شبا" sx={mobileStyle} />
    <TextField source="instructions" label="راهنمای واریز برای مشتری" sx={{ whiteSpace: "pre-wrap" }} />
    <BooleanField source="isActive" label="فعال برای واریز" />
    <NumberField source="sortOrder" label="اولویت نمایش" />
    <PersianDateField source="updatedAt" label="آخرین تغییر" />
  </SimpleShowLayout></Show>;
}

function BankAccountForm() {
  return <>
    <DeletedRecordBanner />
    <Alert severity="info" sx={{ mb: 2 }}>پیش از فعال‌سازی، نام صاحب حساب و شماره‌ها را با اطلاعات بانک تطبیق دهید. حساب فعال با عدد اولویت کمتر در صفحه پرداخت نمایش داده می‌شود.</Alert>
    <TextInput source="bankName" label="نام بانک" validate={[required(), maxLength(160)]} fullWidth />
    <TextInput source="accountHolder" label="نام صاحب حساب" validate={[required(), maxLength(160)]} fullWidth />
    <TextInput source="cardNumber" label="شماره کارت" helperText="۱۶ رقم؛ ارقام فارسی و شماره گروه‌بندی‌شده پذیرفته می‌شوند."
      parse={(value) => value ? normalizeBankNumber(String(value)) : ""}
      validate={[required(), minLength(16), maxLength(16)]} fullWidth slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} />
    <TextInput source="iban" label="شماره شبا (اختیاری)" helperText="IR و ۲۴ رقم؛ در صورت ثبت، با شماره شبا در بانک مطابقت داشته باشد."
      parse={(value) => value ? normalizeBankNumber(String(value)) : null}
      fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
    <TextInput source="instructions" label="راهنمای واریز برای مشتری (اختیاری)" multiline minRows={3} fullWidth />
    <BooleanInput source="isActive" label="فعال برای واریز مشتری" defaultValue={false} />
    <NumberInput source="sortOrder" label="اولویت نمایش (عدد کمتر، اولویت بیشتر)" defaultValue={0} validate={number()} fullWidth />
  </>;
}

export function BankAccountCreate() {
  return <Create title="افزودن حساب بانکی فروشگاه"><SimpleForm toolbar={<SaveOnlyToolbar />} defaultValues={{ isActive: false, sortOrder: 0 }}>
    <BankAccountForm />
  </SimpleForm></Create>;
}

export function BankAccountEdit() {
  return <Edit title="ویرایش حساب بانکی فروشگاه" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
    <SimpleForm toolbar={<ConsoleToolbar />}><BankAccountForm /></SimpleForm>
  </Edit>;
}

const wholesaleInquiryStatuses = [
  { id: "new", name: "جدید (در انتظار بررسی)" },
  { id: "contacted", name: "تماس گرفته شد" },
  { id: "quoted", name: "پیش‌فاکتور ارسال شد" },
  { id: "closed", name: "بسته‌شده / نهایی" },
];

export function WholesaleInquiryList() {
  return (
    <List
      title="درخواست‌های خرید عمده (بالای ۱۰۰ کیلوگرم)"
      sort={{ field: "createdAt", order: "DESC" }}
      exporter={false}
      filters={[
        search("جست‌وجو بر اساس محصول، نام، موبایل یا شهر"),
        <SelectInput key="status" source="status" label="وضعیت" choices={wholesaleInquiryStatuses} />,
        isDeletedFilter,
      ]}
    >
      <ResponsiveRows
        rowClick="show"
        primary={(record) => `${record.varietyName} (${record.weightKg} کیلو)`}
        secondary={(record) => `${record.contactName} — ${record.mobile}`}
      >
        <TextField source="varietyName" label="محصول" />
        <FunctionField source="weightKg" label="وزن درخواستی" render={(r) => `${formatKg(Number(r.weightKg) * 1000)}`} />
        <TextField source="contactName" label="نام / مجموعه" />
        <TextField source="mobile" label="موبایل" sx={mobileStyle} />
        <TextField source="city" label="شهر مقصد" emptyText="—" />
        <FunctionField
          source="status"
          label="وضعیت"
          render={(r) => wholesaleInquiryStatuses.find((s) => s.id === r.status)?.name ?? r.status}
        />
        <PersianDateField source="createdAt" label="زمان ثبت" />
        <DeletedStatusField />
        <RowActionButtons />
      </ResponsiveRows>
    </List>
  );
}

export function WholesaleInquiryShow() {
  return (
    <Show title="جزئیات درخواست خرید عمده" actions={<ConsoleShowActions />}>
      <SimpleShowLayout>
        <DeletedRecordBanner />
        <TextField source="varietyName" label="محصول درخواستی" />
        <FunctionField source="weightKg" label="وزن درخواستی" render={(r) => formatKg(Number(r.weightKg) * 1000)} />
        <TextField source="contactName" label="نام / مجموعه" />
        <TextField source="mobile" label="شماره موبایل" sx={mobileStyle} />
        <TextField source="city" label="شهر مقصد" emptyText="ثبت نشده" />
        <TextField source="notes" label="توضیحات خریدار" emptyText="بدون توضیح" sx={{ whiteSpace: "pre-wrap" }} />
        <FunctionField
          source="status"
          label="وضعیت پیگیری"
          render={(r) => wholesaleInquiryStatuses.find((s) => s.id === r.status)?.name ?? r.status}
        />
        <TextField source="adminNote" label="یادداشت کارشناس فروش" emptyText="ثبت نشده" sx={{ whiteSpace: "pre-wrap" }} />
        <PersianDateField source="createdAt" label="زمان ثبت" />
        <PersianDateField source="updatedAt" label="آخرین به‌روزرسانی" />
      </SimpleShowLayout>
    </Show>
  );
}

export function WholesaleInquiryEdit() {
  return (
    <Edit title="پیگیری درخواست خرید عمده" mutationMode="pessimistic" actions={<ConsoleShowActions />}>
      <SimpleForm toolbar={<ConsoleToolbar />}>
        <DeletedRecordBanner />
        <TextField source="varietyName" label="محصول درخواستی" />
        <FunctionField source="weightKg" label="وزن درخواستی" render={(r) => formatKg(Number(r.weightKg) * 1000)} />
        <TextField source="contactName" label="نام / مجموعه" />
        <TextField source="mobile" label="شماره موبایل" sx={mobileStyle} />
        <SelectInput source="status" label="وضعیت پیگیری" choices={wholesaleInquiryStatuses} validate={required()} fullWidth />
        <TextInput source="adminNote" label="یادداشت کارشناس فروش (قیمت اعلام‌شده / نتیجه تماس)" multiline minRows={3} fullWidth />
      </SimpleForm>
    </Edit>
  );
}

export function SettingsList() {
  return <Navigate to="/settings/default" replace />;
}

export function SettingsEdit() {
  return (
    <Edit title="تنظیمات روش‌های پرداخت" id="default" mutationMode="pessimistic" actions={false} redirect={false}>
      <TabbedForm syncWithLocation={false} toolbar={<Toolbar><SaveButton label="ذخیره تنظیمات پرداخت" /></Toolbar>}>
        {/* ۱. درگاه پرداخت آنلاین شاپرک */}
        <TabbedForm.Tab label="درگاه آنلاین شاپرک" icon={<PaymentIcon />}>
          <Box sx={{ maxWidth: 800, py: 1 }}>
            <Alert severity="info" sx={{ mb: 3 }}>
              تنظیمات درگاه اینترنتی شاپرک (زرین‌پال / مستقیم بانکی) برای پرداخت آنی با کلیه کارت‌های عضو شتاب.
            </Alert>
            <BooleanInput source="onlinePaymentEnabled" label="فعال‌سازی درگاه پرداخت آنلاین شاپرک" defaultValue={true} />
            <TextInput source="onlinePaymentTitleFa" label="عنوان درگاه در صفحه پرداخت" validate={[required(), maxLength(160)]} fullWidth />
            <TextInput source="onlinePaymentDescriptionFa" label="توضیحات درگاه برای خریدار" multiline minRows={2} fullWidth />
            <TextInput source="onlinePaymentMerchantId" label="شناسه درگاه (Merchant ID)" helperText="شناسه ۳۶ کاراکتری زرین‌پال یا کد درگاه شاپرک" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
            <BooleanInput source="onlinePaymentSandbox" label="حالت تستی / سندباکس (بدون کسر پول واقعی)" defaultValue={false} />
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mt: 1 }}>
              <NumberInput source="onlinePaymentMinAmountRial" label="حداقل مبلغ سفارش (ریال)" helperText="مثلاً ۱۰۰,۰۰۰ ریال (۱۰,۰۰۰ تومان)" fullWidth />
              <NumberInput source="onlinePaymentMaxAmountRial" label="حداکثر مبلغ سفارش (ریال)" helperText="سقف مجاز تراکنش روزانه شاپرک (مثلاً ۲,۰۰۰,۰۰۰,۰۰۰ ریال)" fullWidth />
            </Box>
          </Box>
        </TabbedForm.Tab>

        {/* ۲. کارت‌به‌کارت و واریز بانکی */}
        <TabbedForm.Tab label="کارت‌به‌کارت و واریز" icon={<AccountBalanceIcon />}>
          <Box sx={{ maxWidth: 800, py: 1 }}>
            <Alert severity="info" sx={{ mb: 3 }}>
              تنظیمات پرداخت آفلاین کارت‌به‌کارت و حواله پایا/ساتنا برای سفارش‌های عمده و سازمانی.
            </Alert>
            <BooleanInput source="cardToCardEnabled" label="فعال‌سازی شیوه کارت‌به‌کارت و ثبت فیش" defaultValue={true} />
            <TextInput source="cardToCardTitleFa" label="عنوان روش در صفحه پرداخت" validate={[required(), maxLength(160)]} fullWidth />
            <TextInput source="cardToCardDescriptionFa" label="راهنمای واریز برای مشتری" multiline minRows={2} fullWidth />
            <NumberInput source="cardToCardReservationHours" label="مهلت رزرو موجودی انبار و آپلود فیش (ساعت)" helperText="پس از انقضای این مدت، سفارش در صورت عدم ثبت فیش لغو می‌گردد." defaultValue={4} validate={[required(), number()]} fullWidth />
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mt: 1 }}>
              <NumberInput source="cardToCardMinAmountRial" label="حداقل مبلغ مجاز (ریال)" fullWidth />
              <NumberInput source="cardToCardMaxAmountRial" label="حداکثر مبلغ مجاز (ریال)" helperText="در صورت خالی بودن، بدون سقف خواهد بود" fullWidth />
            </Box>
            <Alert severity="warning" sx={{ mt: 3 }}>
              برای اضافه کردن یا تغییر شماره کارت‌ها، شماره شبا و نام صاحب حساب‌ها، به منوی «حساب‌های بانکی فروشگاه» مراجعه فرمایید.
            </Alert>
          </Box>
        </TabbedForm.Tab>

        {/* ۳. خرید اقساطی و اعتباری (BNPL) */}
        <TabbedForm.Tab label="خرید اقساطی و اعتباری" icon={<CreditScoreIcon />}>
          <Box sx={{ maxWidth: 800, py: 1 }}>
            <Alert severity="info" sx={{ mb: 3 }}>
              پیکربندی درگاه‌های اعتباری و خرید اقساطی (BNPL - الان بخر، بعداً پرداخت کن) نظیر دیجی‌پی یا اسنپ‌پی.
            </Alert>
            <BooleanInput source="installmentsEnabled" label="فعال‌سازی خرید اقساطی و اعتباری" defaultValue={false} />
            <TextInput source="installmentsTitleFa" label="عنوان روش اقساطی در صفحه پرداخت" validate={[required(), maxLength(160)]} fullWidth />
            <TextInput source="installmentsDescriptionFa" label="توضیحات شرایط اقساط برای مشتری" multiline minRows={2} fullWidth />
            <SelectInput source="installmentsProvider" label="سرویس‌دهنده اقساطی" choices={[{ id: "digipay", name: "دیجی‌پی (DigiPay)" }, { id: "snapppay", name: "اسنپ‌پی (SnappPay)" }]} defaultValue="digipay" fullWidth />
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mt: 1 }}>
              <NumberInput source="installmentsMinAmountRial" label="حداقل مبلغ سبد برای اقساط (ریال)" helperText="مثلاً ۵۰,۰۰۰,۰۰۰ ریال (۵ میلیون تومان)" fullWidth />
              <NumberInput source="installmentsMaxAmountRial" label="حداکثر مبلغ سبد برای اقساط (ریال)" helperText="مثلاً ۵۰۰,۰۰۰,۰۰۰ ریال (۵۰ میلیون تومان)" fullWidth />
            </Box>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2, color: "#1e3a8a" }}>
              اطلاعات اتصال API دیجی‌پی (DigiPay Credentials)
            </Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
              <TextInput source="digipayClientId" label="Client ID دیجی‌پی" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextInput source="digipayClientSecret" label="Client Secret دیجی‌پی" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextInput source="digipayUsername" label="نام کاربری API" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextInput source="digipayPassword" label="کلمه عبور API" type="password" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextInput source="digipaySellerId" label="شناسه فروشنده (Seller ID)" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextInput source="digipaySupplierId" label="شناسه تأمین‌کننده (Supplier ID)" fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
            </Box>
            <TextInput source="digipayCategoryId" label="شناسه دسته‌بندی کالا (Category ID)" sx={{ mt: 2 }} fullWidth slotProps={{ htmlInput: { dir: "ltr" } }} />
          </Box>
        </TabbedForm.Tab>
      </TabbedForm>
    </Edit>
  );
}


