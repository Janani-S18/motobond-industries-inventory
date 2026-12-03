import { useState } from "react";
import { BellRing, CheckCircle2, PackagePlus, ShieldAlert, TriangleAlert } from "lucide-react";
import { useInventory } from "@/lib/store";
import { imageUrl, isLowStock } from "@/lib/inventory";
import { fmtM, fmtNum } from "@/lib/format";
import { navigate } from "@/lib/router";
import { Button, Card, EmptyState, KpiCard, PageHeader, PageSkeleton, Segmented, StockBadge, TapeImage } from "@/components/ui";

type Filter = "all" | "critical" | "low";

export default function LowStock() {
  const { stock, loading, data } = useInventory();
  const [filter, setFilter] = useState<Filter>("all");
  if (loading || !data) return <PageSkeleton />;

  const alerts = stock.filter(isLowStock).sort((a, b) => a.availableRolls / Math.max(1, a.product.minStockLevel) - b.availableRolls / Math.max(1, b.product.minStockLevel));
  const critical = alerts.filter((s) => s.status === "critical" || s.status === "out");
  const low = alerts.filter((s) => s.status === "low");
  const shown = filter === "all" ? alerts : filter === "critical" ? critical : low;
  const shortfall = alerts.reduce((s, a) => s + Math.max(0, a.product.minStockLevel - a.availableRolls), 0);

  return (
    <div className="page">
      <PageHeader eyebrow="Replenishment" title="Low Stock Alerts" description="Products whose available rolls are below their individually configured minimum stock level. Damaged rolls are not counted." />
      <div className="kpi-grid kpi-3">
        <KpiCard icon={ShieldAlert} label="Critical / out of stock" value={fmtNum(critical.length)} hint="At or below 50% of minimum" tone="danger" onClick={() => setFilter("critical")} />
        <KpiCard icon={TriangleAlert} label="Low stock" value={fmtNum(low.length)} hint="Below minimum level" tone="warning" onClick={() => setFilter("low")} />
        <KpiCard icon={BellRing} label="Total shortfall" value={`${fmtNum(shortfall)} rolls`} hint="Needed to reach minimum levels" tone="purple" />
      </div>
      <Card
        title="Products requiring restocking"
        subtitle={`${alerts.length} active alert${alerts.length === 1 ? "" : "s"}`}
        padded={false}
        actions={<Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: `All (${alerts.length})` }, { value: "critical", label: `Critical (${critical.length})` }, { value: "low", label: `Low (${low.length})` }]} />}
      >
        {shown.length === 0 ? (
          <EmptyState icon={CheckCircle2} title={alerts.length ? "No alerts in this group" : "All products are above minimum stock"} text="Alerts appear automatically when available rolls fall below a product's minimum level." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th>SKU</th>
                  <th className="num">Available Rolls</th>
                  <th className="num">Available Metres</th>
                  <th className="num">Minimum Level</th>
                  <th>Stock Level</th>
                  <th>Status</th>
                  <th className="num">Action</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => {
                  const pct = Math.min(100, (s.availableRolls / Math.max(1, s.product.minStockLevel)) * 100);
                  return (
                    <tr key={s.product.id} className={`alert-row ${s.status}`}>
                      <td>
                        <div className="product-cell">
                          <TapeImage src={imageUrl(s.product.image)} alt="" className="thumb" />
                          <b>{s.product.name}</b>
                        </div>
                      </td>
                      <td className="mono">{s.product.sku}</td>
                      <td className="num"><b>{fmtNum(s.availableRolls)}</b></td>
                      <td className="num">{fmtM(s.availableMetres)}</td>
                      <td className="num">{fmtNum(s.product.minStockLevel)}</td>
                      <td>
                        <div className="level">
                          <span className="meter"><i style={{ width: `${pct}%` }} className={s.status} /></span>
                          <small>{Math.round(pct)}% · short {s.product.minStockLevel - s.availableRolls}</small>
                        </div>
                      </td>
                      <td><StockBadge status={s.status} /></td>
                      <td className="num">
                        <Button size="sm" variant="secondary" icon={PackagePlus} onClick={() => navigate(`/admin/add-stock?product=${s.product.id}`)}>
                          Restock
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
