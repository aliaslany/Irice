"use client";

import { useMemo } from "react";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import rtlPlugin from "@mui/stylis-plugin-rtl";
import { prefixer } from "stylis";
import { Button, ListItemButton, ListItemIcon, ListItemText } from "@mui/material";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import WarehouseIcon from "@mui/icons-material/Warehouse";
import ShoppingBagIcon from "@mui/icons-material/ShoppingBag";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import PaymentsIcon from "@mui/icons-material/Payments";
import PeopleIcon from "@mui/icons-material/People";
import RateReviewIcon from "@mui/icons-material/RateReview";
import AssignmentReturnIcon from "@mui/icons-material/AssignmentReturn";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import HistoryIcon from "@mui/icons-material/History";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CollectionsIcon from "@mui/icons-material/Collections";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import PinDropIcon from "@mui/icons-material/PinDrop";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";
import ScaleIcon from "@mui/icons-material/Scale";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import PublicIcon from "@mui/icons-material/Public";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import {
  Admin, AppBar, Layout, Menu, Resource, TitlePortal, defaultTheme, usePermissions,
  type AppBarProps, type LayoutProps, type MenuProps, type RaThemeOptions,
} from "react-admin";
import { adminAuthProvider, adminDataProvider, type AdminRole } from "./providers";
import { adminI18nProvider } from "./i18n";
import { AdminDashboard } from "./Dashboard";
import { AdminLoginPage } from "./LoginPage";
import { MediaUploadProvider } from "./MediaUploadInput";
import {
  AuditList, AuditShow, CustomerCreate, CustomerEdit, CustomerList, CustomerShow,
  LotCreate, LotEdit, LotList, LotShow, OrderCreate, OrderEdit, OrderList, OrderShow,
  PaymentCreate, PaymentEdit, PaymentList, PaymentShow, ReturnCreate, ReturnEdit, ReturnList, ReturnShow,
  ReviewCreate, ReviewEdit, ReviewList, ReviewShow, SkuCreate, SkuEdit, SkuList, SkuShow,
  UserCreate, UserEdit, UserList, UserShow, VarietyCreate, VarietyEdit, VarietyList, VarietyShow,
  HomeGalleryCreate, HomeGalleryEdit, HomeGalleryList, HomeGalleryShow,
  PackagingOptionCreate, PackagingOptionEdit, PackagingOptionList, PackagingOptionShow,
  ProductBadgeCreate, ProductBadgeEdit, ProductBadgeList, ProductBadgeShow,
  CouponCreate, CouponEdit, CouponList, CouponShow,
  PickupLocationCreate, PickupLocationEdit, PickupLocationList, PickupLocationShow,
  GuideCreate, GuideEdit, GuideList, GuideShow,
  ShippingMethodCreate, ShippingMethodEdit, ShippingMethodList, ShippingMethodShow,
  ShippingZoneCreate, ShippingZoneEdit, ShippingZoneList, ShippingZoneShow,
  BankAccountCreate, BankAccountEdit, BankAccountList, BankAccountShow,
} from "./resources";

const theme: RaThemeOptions = {
  ...defaultTheme,
  direction: "rtl",
  palette: {
    ...defaultTheme.palette,
    mode: "light",
    primary: { main: "#3f6b3a", dark: "#2c4d29", contrastText: "#fff" },
    secondary: { main: "#3f6b3a", contrastText: "#fff" },
    background: { default: "#fbfaf7", paper: "#fff" },
    text: { primary: "#1c1a17", secondary: "#6b6558" },
  },
  typography: {
    ...defaultTheme.typography,
    fontFamily: '"Vazirmatn", Tahoma, Arial, sans-serif',
    body1: { lineHeight: 1.85 },
    body2: { lineHeight: 1.85 },
  },
  shape: { borderRadius: 10 },
  components: {
    ...defaultTheme.components,
    MuiButton: { styleOverrides: { root: { textTransform: "none" } } },
    MuiTableCell: { styleOverrides: { root: { textAlign: "start" } } },
    MuiCard: { styleOverrides: { root: { backgroundImage: "none" } } },
    RaDatagrid: { styleOverrides: { root: { overflowX: "auto" } } },
  },
};

function ConsoleAppBar(props: AppBarProps) {
  return <AppBar {...props}>
    <TitlePortal />
    <Button color="inherit" href="/" target="_blank" rel="noopener noreferrer" startIcon={<OpenInNewIcon />}
      sx={{ flexShrink: 0, mx: 1 }}><span>فروشگاه</span></Button>
  </AppBar>;
}

function ConsoleMenu(props: MenuProps) {
  const { permissions } = usePermissions<AdminRole>();
  return <Menu {...props}>
    <Menu.DashboardItem />
    <Menu.ResourceItems />
    {["admin", "content"].includes(permissions ?? "") && <ListItemButton component="a" href="/admin/certificates"
      sx={{ mx: 1, borderRadius: 1 }}>
      <ListItemIcon><FactCheckIcon /></ListItemIcon><ListItemText primary="گواهی‌ها و فایل‌ها" />
    </ListItemButton>}
  </Menu>;
}

function ConsoleLayout(props: LayoutProps) {
  return <Layout {...props} appBar={ConsoleAppBar} menu={ConsoleMenu} appBarAlwaysOn sx={{
    "& .RaLayout-content": { minWidth: 0, px: { xs: 1, sm: 3 } },
    "& .RaLayout-contentWithSidebar": { minWidth: 0 },
  }} />;
}

function resources(role: AdminRole) {
  const content = role === "admin" || role === "content";
  const orders = role === "admin" || role === "orders";
  const finance = role === "admin" || role === "finance";
  return [
    ...(content ? [
      <Resource key="varieties" name="varieties" options={{ label: "محصولات و محتوا" }} icon={Inventory2Icon}
        list={VarietyList} show={VarietyShow} edit={VarietyEdit} create={VarietyCreate} recordRepresentation="nameFa" />,
      <Resource key="lots" name="lots" options={{ label: "محموله‌ها و موجودی" }} icon={WarehouseIcon}
        list={LotList} show={LotShow} edit={LotEdit} create={LotCreate} recordRepresentation="code" />,
      <Resource key="skus" name="skus" options={{ label: "بسته‌بندی‌ها" }} icon={ShoppingBagIcon}
        list={SkuList} show={SkuShow} edit={SkuEdit} create={SkuCreate} recordRepresentation="barcode" />,
      <Resource key="home_gallery" name="home_gallery" options={{ label: "گالری صفحه اصلی" }} icon={CollectionsIcon}
        list={HomeGalleryList} show={HomeGalleryShow} edit={HomeGalleryEdit} create={HomeGalleryCreate} recordRepresentation="titleFa" />,
      <Resource key="packaging_options" name="packaging_options" options={{ label: "انواع بسته‌بندی و وزن‌ها" }} icon={ScaleIcon}
        list={PackagingOptionList} show={PackagingOptionShow} edit={PackagingOptionEdit} create={PackagingOptionCreate} recordRepresentation="nameFa" />,
      <Resource key="product_badges" name="product_badges" options={{ label: "نشان‌های حاشیه صفحه" }} icon={WorkspacePremiumIcon}
        list={ProductBadgeList} show={ProductBadgeShow} edit={ProductBadgeEdit} create={ProductBadgeCreate} recordRepresentation="titleFa" />,
      <Resource key="guides" name="guides" options={{ label: "مقالات راهنما" }} icon={MenuBookIcon}
        list={GuideList} show={GuideShow} edit={GuideEdit} create={GuideCreate} recordRepresentation="title" />,
    ] : []),
    ...((orders || finance) ? [
      <Resource key="coupons" name="coupons" options={{ label: "کدهای تخفیف" }} icon={LocalOfferIcon}
        list={CouponList} show={CouponShow} edit={CouponEdit} create={CouponCreate} recordRepresentation="code" />,
      <Resource key="orders" name="orders" options={{ label: "سفارش‌ها" }} icon={ReceiptLongIcon}
        list={OrderList} show={OrderShow} edit={OrderEdit} create={OrderCreate} recordRepresentation="orderNumber" />,
    ] : []),
    ...(finance ? [
      <Resource key="payments" name="payments" options={{ label: "تراکنش‌ها" }} icon={PaymentsIcon}
        list={PaymentList} show={PaymentShow} edit={PaymentEdit} create={PaymentCreate} recordRepresentation="orderNumber" />,
    ] : []),
    ...(orders ? [
      <Resource key="returns" name="returns" options={{ label: "مرجوعی‌ها" }} icon={AssignmentReturnIcon}
        list={ReturnList} show={ReturnShow} edit={ReturnEdit} create={ReturnCreate} recordRepresentation="orderNumber" />,
      <Resource key="customers" name="customers" options={{ label: "مشتریان" }} icon={PeopleIcon}
        list={CustomerList} show={CustomerShow} edit={CustomerEdit} create={CustomerCreate} recordRepresentation="mobile" />,
      <Resource key="shipping_methods" name="shipping_methods" options={{ label: "روش‌های ارسال" }} icon={LocalShippingIcon}
        list={ShippingMethodList} show={ShippingMethodShow} edit={ShippingMethodEdit} create={ShippingMethodCreate} recordRepresentation="titleFa" />,
      <Resource key="shipping_zones" name="shipping_zones" options={{ label: "مناطق و تعرفه‌های ارسال" }} icon={PublicIcon}
        list={ShippingZoneList} show={ShippingZoneShow} edit={ShippingZoneEdit} create={ShippingZoneCreate} recordRepresentation="labelFa" />,
    ] : []),
    ...((orders || content) ? [
      <Resource key="pickup_locations" name="pickup_locations" options={{ label: "مراکز تحویل حضوری" }} icon={PinDropIcon}
        list={PickupLocationList} show={PickupLocationShow} edit={PickupLocationEdit} create={PickupLocationCreate} recordRepresentation="titleFa" />,
    ] : []),
    ...(content ? [
      <Resource key="reviews" name="reviews" options={{ label: "نظرات مشتریان" }} icon={RateReviewIcon}
        list={ReviewList} show={ReviewShow} edit={ReviewEdit} create={ReviewCreate} recordRepresentation="varietyNameFa" />,
    ] : []),
    ...(role === "admin" ? [
      <Resource key="bank_accounts" name="bank_accounts" options={{ label: "حساب‌های بانکی فروشگاه" }} icon={AccountBalanceIcon}
        list={BankAccountList} show={BankAccountShow} edit={BankAccountEdit} create={BankAccountCreate} recordRepresentation="accountHolder" />,
      <Resource key="users" name="users" options={{ label: "حساب‌های مدیران" }} icon={ManageAccountsIcon}
        list={UserList} show={UserShow} edit={UserEdit} create={UserCreate} recordRepresentation="name" />,
      <Resource key="auditLogs" name="auditLogs" options={{ label: "سابقه تغییرات" }} icon={HistoryIcon}
        list={AuditList} show={AuditShow} recordRepresentation="action" />,
    ] : []),
  ];
}

export default function AdminConsole() {
  const cache = useMemo(() => createCache({ key: "irice-admin-rtl", stylisPlugins: [prefixer, rtlPlugin] }), []);
  return <CacheProvider value={cache}>
    <div dir="rtl">
      <MediaUploadProvider>
      <Admin title="مدیریت از دست" dataProvider={adminDataProvider} authProvider={adminAuthProvider}
        i18nProvider={adminI18nProvider} dashboard={AdminDashboard} loginPage={AdminLoginPage}
        layout={ConsoleLayout} theme={theme} darkTheme={null} defaultTheme="light" requireAuth disableTelemetry>
        {(permissions: AdminRole) => resources(permissions)}
      </Admin>
      </MediaUploadProvider>
    </div>
  </CacheProvider>;
}
