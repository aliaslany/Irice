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
import TuneIcon from "@mui/icons-material/Tune";
import EmailIcon from "@mui/icons-material/Email";
import {
  Admin, AppBar, Layout, Menu, Resource, TitlePortal, defaultTheme, usePermissions,
  type AppBarProps, type LayoutProps, type MenuProps, type RaThemeOptions,
} from "react-admin";
import { adminAuthProvider, adminDataProvider, type AdminRole } from "./providers";
import { adminI18nProvider } from "./i18n";
import { AdminDashboard } from "./Dashboard";
import { AdminLoginPage } from "./LoginPage";
import { MediaUploadProvider } from "./MediaUploadInput";
import { ConsoleMenu } from "./ConsoleMenu";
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
  WholesaleInquiryList, WholesaleInquiryShow, WholesaleInquiryEdit,
  SettingsList, SettingsEdit,
} from "./resources";

const theme: RaThemeOptions = {
  ...defaultTheme,
  direction: "rtl",
  palette: {
    ...defaultTheme.palette,
    mode: "light",
    primary: { main: "#274f24", dark: "#1b3819", contrastText: "#ffffff" },
    secondary: { main: "#c28834", contrastText: "#1c1a17" },
    background: {
      default: "#f1efe8",
      paper: "#ffffff",
    },
    text: {
      primary: "#1c1a17",
      secondary: "#5c574c",
    },
    divider: "#ddd7ca",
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
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: "#1c3822",
          color: "#ffffff",
          borderBottom: "1px solid #142a19",
          boxShadow: "0 2px 6px rgba(18, 38, 22, 0.15)",
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: "#faf9f5",
          borderLeft: "1px solid #ded9cd",
          borderRight: "none",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundColor: "#ffffff",
          borderRadius: 12,
          border: "1px solid #ded9cd",
          boxShadow: "0 1px 3px rgba(28, 26, 23, 0.04), 0 1px 2px rgba(28, 26, 23, 0.02)",
          backgroundImage: "none",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        elevation1: {
          backgroundColor: "#ffffff",
          border: "1px solid #ded9cd",
          boxShadow: "0 1px 3px rgba(28, 26, 23, 0.04), 0 1px 2px rgba(28, 26, 23, 0.02)",
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          backgroundColor: "#eae6dc",
          "& .MuiTableCell-head": {
            fontWeight: 700,
            color: "#2e2a22",
            borderBottom: "2px solid #cfc8b8",
            fontSize: "0.8125rem",
          },
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          "&:nth-of-type(even)": {
            backgroundColor: "#fcfbf9",
          },
          "&:hover": {
            backgroundColor: "#f5f2e9 !important",
          },
          "& .MuiTableCell-body": {
            borderColor: "#ebe6dc",
            paddingTop: 10,
            paddingBottom: 10,
          },
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          borderBottom: "2px solid #e2ded4",
          marginBottom: 16,
          "& .MuiTabs-indicator": {
            height: 3,
            borderRadius: "3px 3px 0 0",
            backgroundColor: "#274f24",
          },
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          fontWeight: 600,
          fontSize: "0.875rem",
          color: "#666054",
          "&.Mui-selected": {
            color: "#1c3c1a",
            fontWeight: 700,
          },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          textAlign: "start",
        },
      },
    },
    RaMenuItemLink: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          margin: "2px 4px",
          padding: "6px 12px",
          fontSize: "0.8125rem",
          color: "#4a453b",
          "&.RaMenuItemLink-active": {
            backgroundColor: "rgba(44, 84, 42, 0.12)",
            color: "#1c3c1a",
            fontWeight: 700,
            "& .MuiListItemIcon-root": {
              color: "#274f24",
            },
          },
          "&:hover": {
            backgroundColor: "rgba(44, 84, 42, 0.08)",
          },
        },
      },
    },
    RaDatagrid: {
      styleOverrides: {
        root: {
          overflowX: "auto",
        },
      },
    },
  },
};

function ConsoleAppBar(props: AppBarProps) {
  return (
    <AppBar {...props} sx={{ backgroundColor: "#1c3822" }}>
      <TitlePortal />
      <Button
        color="inherit"
        href="/admin/mail"
        startIcon={<EmailIcon sx={{ fontSize: 18 }} />}
        sx={{
          flexShrink: 0,
          mx: 0.5,
          borderRadius: 2,
          border: "1px solid rgba(194, 136, 52, 0.55)",
          px: 1.5,
          py: 0.5,
          fontSize: "0.8rem",
          backgroundColor: "rgba(194, 136, 52, 0.18)",
          "&:hover": { backgroundColor: "rgba(194, 136, 52, 0.32)" },
        }}
      >
        <span>ایمیل سازمانی</span>
      </Button>
      <Button
        color="inherit"
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        startIcon={<OpenInNewIcon sx={{ fontSize: 18 }} />}
        sx={{
          flexShrink: 0,
          mx: 1,
          borderRadius: 2,
          border: "1px solid rgba(255,255,255,0.25)",
          px: 1.5,
          py: 0.5,
          fontSize: "0.8rem",
          backgroundColor: "rgba(255,255,255,0.08)",
          "&:hover": { backgroundColor: "rgba(255,255,255,0.16)" },
        }}
      >
        <span>فروشگاه</span>
      </Button>
    </AppBar>
  );
}

function ConsoleLayout(props: LayoutProps) {
  return (
    <Layout
      {...props}
      appBar={ConsoleAppBar}
      menu={ConsoleMenu}
      appBarAlwaysOn
      sx={{
        "& .RaLayout-content": {
          minWidth: 0,
          px: { xs: 1, sm: 3 },
          py: 3,
          backgroundColor: "#f1efe8",
        },
        "& .RaLayout-contentWithSidebar": { minWidth: 0 },
        "& .RaLayout-appFrame": { backgroundColor: "#f1efe8" },
      }}
    />
  );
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
      <Resource key="wholesale_inquiries" name="wholesale_inquiries" options={{ label: "درخواست‌های عمده" }} icon={WarehouseIcon}
        list={WholesaleInquiryList} show={WholesaleInquiryShow} edit={WholesaleInquiryEdit} recordRepresentation="contactName" />,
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
      <Resource key="settings" name="settings" options={{ label: "تنظیمات روش‌های پرداخت" }} icon={PaymentsIcon}
        list={SettingsList} edit={SettingsEdit} recordRepresentation="id" />,
      <Resource key="bank_accounts" name="bank_accounts" options={{ label: "حساب‌های بانکی فروشگاه" }} icon={AccountBalanceIcon}
        list={BankAccountList} show={BankAccountShow} edit={BankAccountEdit} create={BankAccountCreate} recordRepresentation="accountHolder" />,
      <Resource key="users" name="users" options={{ label: "حساب‌های مدیران و ربات تلگرام" }} icon={ManageAccountsIcon}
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
