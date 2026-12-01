"use client";

import { useState, useEffect, type ReactNode } from "react";
import {
  Box, Collapse, Divider, ListItemButton, ListItemIcon, ListItemText, Typography, Chip,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import DashboardIcon from "@mui/icons-material/Dashboard";
import ShoppingBagIcon from "@mui/icons-material/ShoppingBag";
import WarehouseIcon from "@mui/icons-material/Warehouse";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import TuneIcon from "@mui/icons-material/Tune";
import TelegramIcon from "@mui/icons-material/Telegram";
import PaymentsIcon from "@mui/icons-material/Payments";
import EmailIcon from "@mui/icons-material/Email";
import {
  Menu, useSidebarState, usePermissions, useLocation, type MenuProps,
} from "react-admin";
import type { AdminRole } from "./providers";

interface MenuGroupProps {
  label: string;
  icon: ReactNode;
  activeRoutes: string[];
  children: ReactNode;
  defaultOpen?: boolean;
  accentColor: string;
  iconBg: string;
  borderColor: string;
  badge?: string;
}

function MenuGroup({
  label,
  icon,
  activeRoutes,
  children,
  defaultOpen = false,
  accentColor,
  iconBg,
  borderColor,
  badge,
}: MenuGroupProps) {
  const location = useLocation();
  const [sidebarOpen] = useSidebarState();
  const isRouteActive = activeRoutes.some((route) => location.pathname.startsWith(route));
  const [isOpen, setIsOpen] = useState(defaultOpen || isRouteActive);

  useEffect(() => {
    if (isRouteActive) {
      setIsOpen(true);
    }
  }, [isRouteActive]);

  if (!sidebarOpen) {
    return (
      <Box sx={{ my: 0.5 }}>
        <Divider sx={{ my: 0.5, borderColor: "#e2ded5" }} />
        {children}
      </Box>
    );
  }

  return (
    <Box sx={{ my: 0.65 }}>
      <ListItemButton
        onClick={() => setIsOpen((prev) => !prev)}
        sx={{
          py: 0.85,
          px: 1.25,
          mx: 1,
          borderRadius: 2.5,
          backgroundColor: isRouteActive ? `${iconBg}` : "transparent",
          color: isRouteActive ? accentColor : "#444037",
          border: isRouteActive ? `1px solid ${borderColor}40` : "1px solid transparent",
          "&:hover": {
            backgroundColor: `${iconBg}`,
            borderColor: `${borderColor}50`,
          },
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          transition: "all 0.18s ease-in-out",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              height: 32,
              borderRadius: 2,
              backgroundColor: isRouteActive ? `${accentColor}18` : iconBg,
              color: accentColor,
              boxShadow: isRouteActive ? `0 2px 6px ${accentColor}25` : "none",
              transition: "all 0.18s ease-in-out",
            }}
          >
            {icon}
          </Box>
          <ListItemText
            primary={
              <Typography
                component="span"
                sx={{
                  fontSize: "0.835rem",
                  fontWeight: isRouteActive ? 750 : 600,
                  color: isRouteActive ? accentColor : "#343028",
                  letterSpacing: "-0.01em",
                }}
              >
                {label}
              </Typography>
            }
          />
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          {badge && (
            <Chip
              label={badge}
              size="small"
              sx={{
                height: 18,
                fontSize: "0.68rem",
                fontWeight: 700,
                backgroundColor: `${accentColor}15`,
                color: accentColor,
                border: `1px solid ${accentColor}30`,
              }}
            />
          )}
          {isOpen ? (
            <ExpandLessIcon sx={{ fontSize: 18, color: isRouteActive ? accentColor : "#8a8477" }} />
          ) : (
            <ExpandMoreIcon sx={{ fontSize: 18, color: isRouteActive ? accentColor : "#8a8477" }} />
          )}
        </Box>
      </ListItemButton>
      <Collapse in={isOpen} timeout={180} unmountOnExit>
        <Box
          sx={{
            pr: 1.5,
            pl: 0.5,
            my: 0.35,
            mr: 2.85,
            borderInlineStart: `2.5px solid ${borderColor}`,
            transition: "border-color 0.2s ease",
            "& .RaMenuItemLink-root": {
              position: "relative",
              borderRadius: 2,
              margin: "2px 0",
              py: "5px",
              px: "10px",
              fontSize: "0.8rem",
              transition: "all 0.15s ease",
              "&.RaMenuItemLink-active": {
                backgroundColor: `${iconBg}`,
                color: accentColor,
                fontWeight: 750,
                "& .MuiListItemIcon-root": {
                  color: accentColor,
                },
                "&::before": {
                  content: '""',
                  position: "absolute",
                  right: -13,
                  width: 5,
                  height: 5,
                  borderRadius: "50%",
                  backgroundColor: accentColor,
                },
              },
              "&:hover": {
                backgroundColor: "rgba(0,0,0,0.03)",
                color: accentColor,
              },
            },
          }}
        >
          {children}
        </Box>
      </Collapse>
    </Box>
  );
}

export function ConsoleMenu(props: MenuProps) {
  const { permissions: role } = usePermissions<AdminRole>();

  const isContent = role === "admin" || role === "content";
  const isOrders = role === "admin" || role === "orders";
  const isFinance = role === "admin" || role === "finance";
  const isAdmin = role === "admin";

  return (
    <Menu {...props} sx={{ py: 1.25, px: 0.5 }}>
      {/* 1. داشبورد کلان و ایمیل سازمانی */}
      <Box sx={{ mx: 1, mb: 0.5 }}>
        <Menu.DashboardItem
          primaryText="داشبورد و آمار"
          leftIcon={<DashboardIcon sx={{ fontSize: 20, color: "#1e40af" }} />}
          sx={{
            borderRadius: 2.5,
            py: 0.9,
            px: 1.25,
            fontWeight: 700,
            fontSize: "0.85rem",
            color: "#1e3a8a",
            "&:hover": { backgroundColor: "rgba(30, 64, 175, 0.08)" },
            "&.RaMenuItemLink-active": {
              backgroundColor: "rgba(30, 64, 175, 0.12)",
              color: "#1e3a8a",
              fontWeight: 800,
            },
          }}
        />
        <ListItemButton
          component="a"
          href="/admin/mail"
          sx={{
            borderRadius: 2.5,
            py: 0.85,
            px: 1.25,
            mt: 0.35,
            color: "#1c3822",
            backgroundColor: "rgba(194, 136, 52, 0.1)",
            border: "1px solid rgba(194, 136, 52, 0.25)",
            "&:hover": { backgroundColor: "rgba(194, 136, 52, 0.2)" },
          }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: "#9c6b1c" }}>
            <EmailIcon sx={{ fontSize: 20 }} />
          </ListItemIcon>
          <ListItemText
            primary={
              <Typography component="span" sx={{ fontSize: "0.82rem", fontWeight: 750 }}>
                ایمیل سازمانی (@azdast.ir)
              </Typography>
            }
          />
        </ListItemButton>
      </Box>

      <Divider sx={{ my: 0.75, mx: 1.5, borderColor: "#e4dfd4" }} />

      {/* 2. فروش و مشتریان (تم سبز زمردی / گردش مالی) */}
      {(isOrders || isFinance) && (
        <MenuGroup
          label="فروش و مشتریان"
          icon={<ShoppingBagIcon sx={{ fontSize: 19 }} />}
          activeRoutes={["/orders", "/wholesale_inquiries", "/payments", "/returns", "/customers", "/coupons"]}
          accentColor="#059669"
          iconBg="rgba(5, 150, 105, 0.1)"
          borderColor="#10b981"
          badge="مالی"
          defaultOpen
        >
          <Menu.ResourceItem name="orders" />
          {isOrders && <Menu.ResourceItem name="wholesale_inquiries" />}
          {isFinance && <Menu.ResourceItem name="payments" />}
          {isOrders && <Menu.ResourceItem name="returns" />}
          {isOrders && <Menu.ResourceItem name="customers" />}
          <Menu.ResourceItem name="coupons" />
        </MenuGroup>
      )}

      {/* 3. محصولات و انبارداری (تم کهربایی / شالیزار و موجودی) */}
      {isContent && (
        <MenuGroup
          label="محصولات و انبارداری"
          icon={<WarehouseIcon sx={{ fontSize: 19 }} />}
          activeRoutes={["/varieties", "/lots", "/skus"]}
          accentColor="#d97706"
          iconBg="rgba(217, 119, 6, 0.1)"
          borderColor="#f59e0b"
          badge="غلات"
          defaultOpen
        >
          <Menu.ResourceItem name="varieties" />
          <Menu.ResourceItem name="lots" />
          <Menu.ResourceItem name="skus" />
        </MenuGroup>
      )}

      {/* 4. روش‌ها و ارسال (تم آبی فیروزه‌ای / ناوگان و لجستیک) */}
      {isOrders && (
        <MenuGroup
          label="روش‌ها و ارسال"
          icon={<LocalShippingIcon sx={{ fontSize: 19 }} />}
          activeRoutes={["/shipping_methods", "/shipping_zones", "/pickup_locations"]}
          accentColor="#0284c7"
          iconBg="rgba(2, 132, 199, 0.1)"
          borderColor="#38bdf8"
          badge="لجستیک"
        >
          <Menu.ResourceItem name="shipping_methods" />
          <Menu.ResourceItem name="shipping_zones" />
          <Menu.ResourceItem name="pickup_locations" />
        </MenuGroup>
      )}

      {/* 5. محتوا و وب‌سایت (تم بنفش ارغوانی / تحریریه و رسانه) */}
      {isContent && (
        <MenuGroup
          label="محتوا و وب‌سایت"
          icon={<MenuBookIcon sx={{ fontSize: 19 }} />}
          activeRoutes={["/guides", "/home_gallery", "/reviews", "/admin/certificates"]}
          accentColor="#7c3aed"
          iconBg="rgba(124, 58, 237, 0.1)"
          borderColor="#a855f7"
          badge="رسانه"
        >
          <Menu.ResourceItem name="guides" />
          <Menu.ResourceItem name="home_gallery" />
          <Menu.ResourceItem name="reviews" />
          <Menu.Item
            to="/admin/certificates"
            primaryText="گواهی‌ها و فایل‌ها"
            leftIcon={<FactCheckIcon sx={{ fontSize: 19 }} />}
          />
        </MenuGroup>
      )}

      {/* 6. تنظیمات، درگاه‌ها و امنیت (تم سرخ مرجانی / مرکز کنترل) */}
      {isAdmin && (
        <MenuGroup
          label="تنظیمات و کنترل"
          icon={<AdminPanelSettingsIcon sx={{ fontSize: 19 }} />}
          activeRoutes={["/settings", "/bank_accounts", "/packaging_options", "/product_badges", "/users", "/auditLogs"]}
          accentColor="#e11d48"
          iconBg="rgba(225, 29, 72, 0.1)"
          borderColor="#f43f5e"
          badge="سیستم"
          defaultOpen
        >
          <Menu.Item
            to="/settings/default"
            primaryText="تنظیمات روش‌های پرداخت"
            leftIcon={<PaymentsIcon sx={{ fontSize: 19, color: "#10b981" }} />}
          />
          <Menu.ResourceItem name="bank_accounts" />
          <Menu.ResourceItem name="users" />
          <Menu.Item
            to="/users?tab=mailboxes"
            primaryText="ایمیل‌های سازمانی مدیران"
            leftIcon={<EmailIcon sx={{ fontSize: 19, color: "#c28834" }} />}
          />
          <Menu.Item
            to="/users?tab=telegram"
            primaryText="ربات و اعلان‌های تلگرام"
            leftIcon={<TelegramIcon sx={{ fontSize: 19, color: "#0284c7" }} />}
          />
          <Menu.ResourceItem name="packaging_options" />
          <Menu.ResourceItem name="product_badges" />
          <Menu.ResourceItem name="auditLogs" />
        </MenuGroup>
      )}
    </Menu>
  );
}
