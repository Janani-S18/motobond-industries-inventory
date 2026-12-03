import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Boxes,
  History,
  Inbox,
  LayoutDashboard,
  Menu,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Scissors,
  Tags,
  Truck,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { navigate } from "@/lib/router";
import { useInventory } from "@/lib/store";
import { isLowStock } from "@/lib/inventory";
import { apiMode } from "@/lib/api";
import Logo from "./Logo";
import { Alert, Button } from "./ui";

export type PortalKind = "employee" | "admin";

export interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: Record<PortalKind, NavItem[]> = {
  employee: [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "inventory", label: "Inventory Overview", icon: Boxes },
    { key: "add-stock", label: "Add Stock", icon: PackagePlus },
    { key: "cutting", label: "Tape Cutting", icon: Scissors },
    { key: "history", label: "Stock History", icon: History },
  ],
  admin: [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "products", label: "Products", icon: Tags },
    { key: "inventory", label: "Inventory", icon: Boxes },
    { key: "add-stock", label: "Add Stock", icon: PackagePlus },
    { key: "cutting", label: "Tape Cutting", icon: Scissors },
    { key: "history", label: "Stock History", icon: History },
    { key: "vendors", label: "Vendors", icon: Truck },
    { key: "low-stock", label: "Low Stock Alerts", icon: TriangleAlert },
    { key: "enquiries", label: "Enquiries", icon: Inbox },
  ],
};

export default function PortalLayout({ portal, active, children }: { portal: PortalKind; active: string; children: React.ReactNode }) {
  const { stock, error, refresh, data } = useInventory();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("mb-sidebar") === "collapsed");
  const [mobileOpen, setMobileOpen] = useState(false);
  const lowCount = stock.filter(isLowStock).length;
  const newEnquiries = (data?.enquiries ?? []).filter((e) => e.status === "new").length;
  const items = NAV[portal];
  const current = items.find((i) => i.key === active);

  useEffect(() => localStorage.setItem("mb-sidebar", collapsed ? "collapsed" : "expanded"), [collapsed]);
  useEffect(() => setMobileOpen(false), [active]);

  const go = (key: string) => navigate(`/${portal}/${key}`);
  const lowTarget = portal === "admin" ? "/admin/low-stock" : "/employee/inventory?status=low";

  return (
    <div className={`portal ${collapsed ? "is-collapsed" : ""}`}>
      <div className={`sidebar-scrim ${mobileOpen ? "show" : ""}`} onClick={() => setMobileOpen(false)} />
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label={`${portal} navigation`}>
        <div className="sidebar-top">
          <Logo compact={collapsed} onClick={() => navigate("/")} />
          <button className="sidebar-close" aria-label="Close menu" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="sidebar-portal">
          <span>{portal === "admin" ? "Admin Portal" : "Employee Portal"}</span>
          <small>Inventory Management</small>
        </div>
        <nav className="sidebar-nav">
          {items.map((item) => (
            <button
              key={item.key}
              className={active === item.key ? "active" : ""}
              aria-current={active === item.key ? "page" : undefined}
              onClick={() => go(item.key)}
              title={collapsed ? item.label : undefined}
            >
              <item.icon size={19} />
              <span>{item.label}</span>
              {item.key === "low-stock" && lowCount > 0 && <em>{lowCount}</em>}
              {item.key === "enquiries" && newEnquiries > 0 && <em className="info">{newEnquiries}</em>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="sidebar-link" onClick={() => navigate("/")} title={collapsed ? "Back to Company Website" : undefined}>
            <ArrowLeft size={18} />
            <span>Back to Company Website</span>
          </button>
          <button className="sidebar-collapse" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span>Collapse sidebar</span>
          </button>
        </div>
      </aside>

      <div className="portal-main">
        <header className="topbar">
          <button className="topbar-menu" aria-label="Open menu" onClick={() => setMobileOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="crumbs">
            <span>{portal === "admin" ? "Admin Portal" : "Employee Portal"}</span>
            <i>/</i>
            <b>{current?.label}</b>
          </div>
          <div className="topbar-right">
            <span className={`data-chip ${apiMode}`} title={apiMode === "remote" ? "Connected to the inventory API" : "Using the browser inventory database"}>
              <i />
              {apiMode === "remote" ? "Live API" : "Live data"}
            </span>
            <button className="bell" onClick={() => navigate(lowTarget)} aria-label={`${lowCount} low-stock products`}>
              <Bell size={18} />
              {lowCount > 0 && <em>{lowCount}</em>}
            </button>
            <span className="avatar" aria-hidden="true">
              {portal === "admin" ? "AD" : "EM"}
            </span>
          </div>
        </header>
        <main className="portal-content">
          {error && (
            <div className="portal-error">
              <Alert tone="danger" title="Inventory data could not be loaded">
                {error}
              </Alert>
              <Button variant="secondary" size="sm" onClick={refresh}>
                Retry
              </Button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
