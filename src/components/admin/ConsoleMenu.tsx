"use client";

import { useState, useEffect, type ReactNode } from "react";
import {
  Box, Collapse, Divider, ListItemButton, ListItemIcon, ListItemText, Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ShoppingBagIcon from "@mui/icons-material/ShoppingBag";
import WarehouseIcon from "@mui/icons-material/Warehouse";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import FactCheckIcon from "@mui/icons-material/FactCheck";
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
}

function MenuGroup({ label, icon, activeRoutes, children, defaultOpen = false }: MenuGroupProps) {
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
    <Box sx={{ my: 0.5 }}>
      <ListItemButton
        onClick={() => setIsOpen((prev) => !prev)}
        sx={{
          py: 0.85,
          px: 1.5,
          mx: 1,
          borderRadius: 2,
          backgroundColor: isRouteActive ? "rgba(44, 84, 42, 0.08)" : "transparent",
          color: isRouteActive ? "#1c3c1a" : "#444037",
          "&:hover": {
            backgroundColor: "rgba(44, 84, 42, 0.12)",
          },
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          transition: "all 0.15s ease-in-out",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <ListItemIcon sx={{ minWidth: 26, color: isRouteActive ? "#2c542a" : "#6c665a" }}>
            {icon}
          </ListItemIcon>
          <ListItemText
            primary={
              <Typography
                component="span"
                sx={{
                  fontSize: "0.825rem",
                  fontWeight: isRouteActive ? 700 : 600,
                  color: isRouteActive ? "#1c3c1a" : "#38342c",
                }}
              >
                {label}
              </Typography>
            }
          />
        </Box>
        {isOpen ? (
          <ExpandLessIcon sx={{ fontSize: 18, color: isRouteActive ? "#2c542a" : "#8a8477" }} />
        ) : (
          <ExpandMoreIcon sx={{ fontSize: 18, color: isRouteActive ? "#2c542a" : "#8a8477" }} />
        )}
      </ListItemButton>
      <Collapse in={isOpen} timeout={180} unmountOnExit>
        <Box
          sx={{
            pr: 1.5,
            pl: 0.5,
            my: 0.25,
            mr: 2.75,
            borderInlineStart: "2px solid #ddd7c9",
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
    <Menu {...props} sx={{ py: 1 }}>
      {/* 1. داشبورد */}
      <Menu.DashboardItem />
      <Divider sx={{ my: 1, borderColor: "#e4dfd4" }} />

      {/* 2. فروش و مشتریان */}
      {(isOrders || isFinance) && (
        <MenuGroup
          label="فروش و مشتریان"
          icon={<ShoppingBagIcon sx={{ fontSize: 20 }} />}
          activeRoutes={["/orders", "/payments", "/returns", "/customers", "/coupons"]}
          defaultOpen
        >
          <Menu.ResourceItem name="orders" />
          {isFinance && <Menu.ResourceItem name="payments" />}
          {isOrders && <Menu.ResourceItem name="returns" />}
          {isOrders && <Menu.ResourceItem name="customers" />}
          <Menu.ResourceItem name="coupons" />
        </MenuGroup>
      )}

      {/* 3. محصولات و انبارداری */}
      {isContent && (
        <MenuGroup
          label="محصولات و انبارداری"
          icon={<WarehouseIcon sx={{ fontSize: 20 }} />}
          activeRoutes={["/varieties", "/lots"]}
          defaultOpen
        >
          <Menu.ResourceItem name="varieties" />
          <Menu.ResourceItem name="lots" />
        </MenuGroup>
      )}

      {/* 4. روش‌ها و ارسال */}
      {isOrders && (
        <MenuGroup
          label="روش‌ها و ارسال"
          icon={<LocalShippingIcon sx={{ fontSize: 20 }} />}
          activeRoutes={["/shipping_methods", "/shipping_zones", "/pickup_locations"]}
        >
          <Menu.ResourceItem name="shipping_methods" />
          <Menu.ResourceItem name="shipping_zones" />
          <Menu.ResourceItem name="pickup_locations" />
        </MenuGroup>
      )}

      {/* 5. محتوا و وب‌سایت */}
      {isContent && (
        <MenuGroup
          label="محتوا و وب‌سایت"
          icon={<MenuBookIcon sx={{ fontSize: 20 }} />}
          activeRoutes={["/guides", "/home_gallery", "/reviews", "/admin/certificates"]}
        >
          <Menu.ResourceItem name="guides" />
          <Menu.ResourceItem name="home_gallery" />
          <Menu.ResourceItem name="reviews" />
          <Menu.Item
            to="/admin/certificates"
            primaryText="گواهی‌ها و فایل‌ها"
            leftIcon={<FactCheckIcon sx={{ fontSize: 20 }} />}
          />
        </MenuGroup>
      )}

      {/* 6. تنظیمات و امنیت */}
      {isAdmin && (
        <MenuGroup
          label="تنظیمات و امنیت"
          icon={<AdminPanelSettingsIcon sx={{ fontSize: 20 }} />}
          activeRoutes={["/bank_accounts", "/packaging_options", "/product_badges", "/users", "/auditLogs"]}
        >
          <Menu.ResourceItem name="bank_accounts" />
          <Menu.ResourceItem name="packaging_options" />
          <Menu.ResourceItem name="product_badges" />
          <Menu.ResourceItem name="users" />
          <Menu.ResourceItem name="auditLogs" />
        </MenuGroup>
      )}
    </Menu>
  );
}
