import { usePageMeta, useRoute } from "@/lib/router";
import { InventoryProvider } from "@/lib/store";
import { ToastProvider } from "@/components/ui";
import PortalLayout, { NAV, type PortalKind } from "@/components/PortalLayout";
import Website from "@/pages/Website";
import Dashboard from "@/pages/portal/Dashboard";
import Inventory from "@/pages/portal/Inventory";
import AddStock from "@/pages/portal/AddStock";
import TapeCutting from "@/pages/portal/TapeCutting";
import History from "@/pages/portal/History";
import Products from "@/pages/portal/Products";
import Vendors from "@/pages/portal/Vendors";
import LowStock from "@/pages/portal/LowStock";
import Enquiries from "@/pages/portal/Enquiries";

function PortalRoute({ portal, page, query }: { portal: PortalKind; page: string; query: URLSearchParams }) {
  const key = NAV[portal].some((n) => n.key === page) ? page : "dashboard";
  const queryKey = query.toString();
  const content = (() => {
    switch (key) {
      case "inventory":
        return <Inventory key={queryKey} portal={portal} query={query} />;
      case "add-stock":
        return <AddStock key={queryKey} portal={portal} query={query} />;
      case "cutting":
        return <TapeCutting key={queryKey} portal={portal} query={query} />;
      case "history":
        return <History />;
      case "products":
        return <Products />;
      case "vendors":
        return <Vendors />;
      case "low-stock":
        return <LowStock />;
      case "enquiries":
        return <Enquiries />;
      default:
        return <Dashboard portal={portal} />;
    }
  })();
  const label = NAV[portal].find((n) => n.key === key)?.label ?? "Dashboard";
  usePageMeta(`${label} · ${portal === "admin" ? "Admin Portal" : "Employee Portal"}`);
  return (
    <PortalLayout portal={portal} active={key}>
      {content}
    </PortalLayout>
  );
}

function Router() {
  const { path, query } = useRoute();
  const [, portal, page = "dashboard"] = path.split("/");
  if (portal === "employee" || portal === "admin") return <PortalRoute key={portal} portal={portal} page={page} query={query} />;
  return <HomeRoute />;
}

function HomeRoute() {
  usePageMeta("Motobond Industries", "Motobond Industries supplies double-sided, foam, PVC, transparent, aluminium foil, masking and fabric industrial adhesive tapes with roll-level inventory traceability.");
  return <Website />;
}

export default function App() {
  return (
    <ToastProvider>
      <InventoryProvider>
        <Router />
      </InventoryProvider>
    </ToastProvider>
  );
}
