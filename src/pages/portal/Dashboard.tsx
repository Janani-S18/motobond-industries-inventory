import { useMemo, useState } from "react";
import {
  ArrowRight,
  Boxes,
  IndianRupee,
  Layers,
  PackagePlus,
  Ruler,
  Scissors,
  Tags,
  TriangleAlert,
  Activity,
} from "lucide-react";
import { useInventory } from "@/lib/store";
import { CATEGORIES, imageUrl, isLowStock } from "@/lib/inventory";
import { fmtCompactINR, fmtM, fmtNum, relativeTime } from "@/lib/format";
import { navigate } from "@/lib/router";
import type { Transaction } from "@/lib/types";
import { Button, Card, EmptyState, KpiCard, PageHeader, PageSkeleton, Segmented, StockBadge, TapeImage, TxBadge } from "@/components/ui";
import type { PortalKind } from "@/components/PortalLayout";

export default function Dashboard({ portal }: { portal: PortalKind }) {
  const { data, stock, loading } = useInventory();
  const base = `/${portal}`;

  const totals = useMemo(() => {
    const active = stock.filter((s) => s.product.active);
    const weekAgo = Date.now() - 7 * 86400000;
    return {
      products: active.length,
      rolls: active.reduce((s, x) => s + x.availableRolls, 0),
      metres: active.reduce((s, x) => s + x.availableMetres, 0),
      value: stock.reduce((s, x) => s + x.value, 0),
      low: stock.filter(isLowStock).length,
      recent: (data?.transactions ?? []).filter((t) => new Date(t.createdAt).getTime() >= weekAgo).length,
    };
  }, [stock, data]);

  if (loading || !data) return <PageSkeleton />;

  const recent = [...data.transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 7);
  const low = stock.filter(isLowStock).sort((a, b) => a.availableRolls / (a.product.minStockLevel || 1) - b.availableRolls / (b.product.minStockLevel || 1));
  const lowTarget = portal === "admin" ? "/admin/low-stock" : "/employee/inventory?status=low";

  return (
    <div className="page">
      <PageHeader
        eyebrow={portal === "admin" ? "Admin overview" : "Shift overview"}
        title="Dashboard"
        description={portal === "admin" ? "Stock position, inventory value and movement across Motobond Industries." : "Live stock availability and the latest movements on the floor."}
        actions={
          <>
            <Button variant="secondary" icon={Scissors} onClick={() => navigate(`${base}/cutting`)}>
              Tape cutting
            </Button>
            <Button icon={PackagePlus} onClick={() => navigate(`${base}/add-stock`)}>
              Add stock
            </Button>
          </>
        }
      />

      <div className={`kpi-grid ${portal === "admin" ? "kpi-6" : ""}`}>
        <KpiCard icon={Tags} label="Total Products" value={fmtNum(totals.products)} hint="Active catalogue items" onClick={() => navigate(portal === "admin" ? "/admin/products" : `${base}/inventory`)} />
        <KpiCard icon={Boxes} label="Available Rolls" value={fmtNum(totals.rolls)} hint="Excludes damaged & depleted" tone="info" onClick={() => navigate(`${base}/inventory`)} />
        <KpiCard icon={Ruler} label="Total Available Metres" value={fmtM(Math.round(totals.metres))} hint="Sum of remaining roll lengths" tone="success" />
        {portal === "admin" && <KpiCard icon={IndianRupee} label="Total Inventory Value" value={fmtCompactINR(totals.value)} hint="At purchase cost, remaining length" />}
        <KpiCard icon={TriangleAlert} label="Low Stock Products" value={fmtNum(totals.low)} hint="Below minimum stock level" tone={totals.low ? "warning" : "success"} onClick={() => navigate(lowTarget)} />
        {portal === "admin" && <KpiCard icon={Activity} label="Recent Stock Movements" value={fmtNum(totals.recent)} hint="Transactions in last 7 days" tone="info" onClick={() => navigate("/admin/history")} />}
      </div>

      {portal === "admin" && (
        <div className="grid-2-1">
          <MovementChart transactions={data.transactions} />
          <CategoryChart />
        </div>
      )}

      {portal === "employee" && (
        <div className="quick-grid">
          {[
            { icon: Boxes, title: "Inventory Overview", text: "Search products and inspect individual rolls.", to: "inventory" },
            { icon: PackagePlus, title: "Add Stock", text: "Receive rolls and create roll records.", to: "add-stock" },
            { icon: Scissors, title: "Tape Cutting", text: "Cut from a roll and update its length.", to: "cutting" },
            { icon: Layers, title: "Stock History", text: "Review every recorded transaction.", to: "history" },
          ].map((q) => (
            <button key={q.to} className="quick" onClick={() => navigate(`${base}/${q.to}`)}>
              <span>
                <q.icon size={20} />
              </span>
              <b>{q.title}</b>
              <small>{q.text}</small>
              <ArrowRight size={16} className="quick-arrow" />
            </button>
          ))}
        </div>
      )}

      <div className="grid-2-1 reverse">
        <Card
          title="Recent transactions"
          subtitle="Latest received, consumed, damaged and adjusted stock"
          padded={false}
          actions={
            <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => navigate(`${base}/history`)}>
              View all
            </Button>
          }
        >
          <RecentTable rows={recent} />
        </Card>
        <Card
          title="Low stock products"
          subtitle="Compared with each product's minimum level"
          actions={
            low.length > 0 && (
              <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => navigate(lowTarget)}>
                Review
              </Button>
            )
          }
        >
          {low.length === 0 ? (
            <EmptyState icon={Boxes} title="All products are well stocked" text="No product is below its minimum stock level." />
          ) : (
            <ul className="low-list">
              {low.slice(0, 5).map((s) => (
                <li key={s.product.id}>
                  <TapeImage src={imageUrl(s.product.image)} alt="" className="thumb" />
                  <div>
                    <b>{s.product.name}</b>
                    <small>
                      {s.availableRolls} of {s.product.minStockLevel} rolls · {fmtM(s.availableMetres)}
                    </small>
                    <span className="meter">
                      <i style={{ width: `${Math.min(100, (s.availableRolls / Math.max(1, s.product.minStockLevel)) * 100)}%` }} className={s.status} />
                    </span>
                  </div>
                  <StockBadge status={s.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function RecentTable({ rows }: { rows: Transaction[] }) {
  const { productById } = useInventory();
  if (!rows.length) return <EmptyState title="No transactions yet" text="Stock movements will appear here." />;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Product</th>
            <th>Roll ID</th>
            <th className="num">Length</th>
            <th>When</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>
                <TxBadge type={t.type} />
              </td>
              <td>
                <b>{productById.get(t.productId)?.name ?? "Unknown product"}</b>
              </td>
              <td className="mono">{t.rollId}</td>
              <td className={`num delta ${t.length >= 0 ? "pos" : "neg"}`}>
                {t.length > 0 ? "+" : ""}
                {fmtM(t.length)}
              </td>
              <td className="muted">{relativeTime(t.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Range = "6m" | "8w";

function MovementChart({ transactions }: { transactions: Transaction[] }) {
  const [range, setRange] = useState<Range>("6m");
  const buckets = useMemo(() => {
    const now = new Date();
    const list: { label: string; start: number; end: number; received: number; consumed: number; damaged: number }[] = [];
    if (range === "6m") {
      for (let i = 5; i >= 0; i--) {
        const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        list.push({ label: s.toLocaleDateString("en-IN", { month: "short" }), start: s.getTime(), end: e.getTime(), received: 0, consumed: 0, damaged: 0 });
      }
    } else {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
      for (let i = 7; i >= 0; i--) {
        const end = today - i * 7 * 86400000;
        const start = end - 7 * 86400000;
        list.push({ label: new Date(start).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), start, end, received: 0, consumed: 0, damaged: 0 });
      }
    }
    for (const t of transactions) {
      const at = new Date(t.createdAt).getTime();
      const b = list.find((x) => at >= x.start && at < x.end);
      if (!b) continue;
      if (t.type === "received") b.received += t.length;
      if (t.type === "consumed") b.consumed += -t.length;
      if (t.type === "damaged") b.damaged += -t.length;
    }
    return list;
  }, [transactions, range]);
  const max = Math.max(1, ...buckets.map((b) => Math.max(b.received, b.consumed)));
  const sum = (k: "received" | "consumed" | "damaged") => buckets.reduce((s, b) => s + b[k], 0);
  const ticks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <Card
      title="Stock movement overview"
      subtitle="Metres received vs. consumed"
      actions={<Segmented value={range} onChange={setRange} options={[{ value: "6m", label: "6 months" }, { value: "8w", label: "8 weeks" }]} />}
    >
      <div className="chart-legend">
        <span><i className="c-received" />Received <b>{fmtM(Math.round(sum("received")))}</b></span>
        <span><i className="c-consumed" />Consumed <b>{fmtM(Math.round(sum("consumed")))}</b></span>
        <span><i className="c-damaged" />Damaged <b>{fmtM(Math.round(sum("damaged")))}</b></span>
      </div>
      <div className="bar-chart">
        <div className="bar-axis">
          {ticks.map((t) => (
            <span key={t}>{fmtNum(Math.round(max * t))}</span>
          ))}
        </div>
        <div className="bar-plot">
          {ticks.map((t) => (
            <i key={t} className="grid-line" style={{ bottom: `${t * 100}%` }} />
          ))}
          {buckets.map((b) => (
            <div className="bar-group" key={b.label} tabIndex={0}>
              <div className="bars">
                <span className="bar c-received" style={{ height: `${(b.received / max) * 100}%` }} />
                <span className="bar c-consumed" style={{ height: `${(b.consumed / max) * 100}%` }} />
              </div>
              <small>{b.label}</small>
              <div className="bar-tip">
                <b>{b.label}</b>
                <span>Received {fmtM(Math.round(b.received))}</span>
                <span>Consumed {fmtM(Math.round(b.consumed))}</span>
                <span>Damaged {fmtM(Math.round(b.damaged))}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function CategoryChart() {
  const { stock } = useInventory();
  const rows = CATEGORIES.map((c) => {
    const items = stock.filter((s) => s.product.category === c && s.product.active);
    return { c, metres: items.reduce((s, x) => s + x.availableMetres, 0), rolls: items.reduce((s, x) => s + x.availableRolls, 0) };
  })
    .filter((r) => r.rolls > 0 || r.metres > 0)
    .sort((a, b) => b.metres - a.metres);
  const total = rows.reduce((s, r) => s + r.metres, 0) || 1;
  const max = Math.max(1, ...rows.map((r) => r.metres));
  return (
    <Card title="Inventory by category" subtitle="Available metres and rolls">
      {rows.length === 0 ? (
        <EmptyState title="No available stock" />
      ) : (
        <ul className="cat-chart">
          {rows.map((r) => (
            <li key={r.c}>
              <div>
                <b>{r.c}</b>
                <span>
                  {fmtM(Math.round(r.metres))} · {r.rolls} rolls
                </span>
              </div>
              <span className="cat-track">
                <i style={{ width: `${(r.metres / max) * 100}%` }} />
              </span>
              <em>{Math.round((r.metres / total) * 100)}%</em>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
