import { useMemo, useState } from "react";
import { Eye, PackagePlus, Scissors, Search, SearchX } from "lucide-react";
import { useInventory } from "@/lib/store";
import { CATEGORIES, imageUrl, isLowStock } from "@/lib/inventory";
import { fmtM, fmtNum } from "@/lib/format";
import { navigate } from "@/lib/router";
import type { ProductStock } from "@/lib/types";
import { Button, Card, EmptyState, KpiCard, PageHeader, PageSkeleton, Pagination, SortTh, StockBadge, TapeImage, compare, usePagination, useSort } from "@/components/ui";
import ProductDetail from "@/components/ProductDetail";
import type { PortalKind } from "@/components/PortalLayout";
import { Boxes, Ruler, Tags, TriangleAlert } from "lucide-react";

type SortKey = "name" | "sku" | "category" | "width" | "thickness" | "rolls" | "metres" | "status";
const STATUS_ORDER = { out: 0, critical: 1, low: 2, "in-stock": 3, inactive: 4 };

export default function Inventory({ portal, query }: { portal: PortalKind; query: URLSearchParams }) {
  const { stock, loading, data } = useInventory();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState(query.get("status") ?? "all");
  const [detail, setDetail] = useState<string | null>(query.get("product"));
  const { sort, onSort } = useSort<SortKey>("name");
  const base = `/${portal}`;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stock
      .filter((s) => (portal === "employee" ? s.product.active : true))
      .filter((s) => !q || s.product.name.toLowerCase().includes(q) || s.product.sku.toLowerCase().includes(q))
      .filter((s) => category === "all" || s.product.category === category)
      .filter((s) => {
        if (status === "all") return true;
        if (status === "low") return isLowStock(s);
        return s.status === status;
      })
      .sort((a, b) => {
        const v = (s: ProductStock): string | number =>
          ({ name: s.product.name, sku: s.product.sku, category: s.product.category, width: s.product.width, thickness: s.product.thickness, rolls: s.availableRolls, metres: s.availableMetres, status: STATUS_ORDER[s.status] })[sort.key];
        return compare(v(a), v(b), sort.dir);
      });
  }, [stock, search, category, status, sort, portal]);

  const pager = usePagination(filtered, 8, `${search}|${category}|${status}|${sort.key}${sort.dir}`);
  if (loading || !data) return <PageSkeleton />;

  const active = stock.filter((s) => s.product.active);
  const clear = () => {
    setSearch("");
    setCategory("all");
    setStatus("all");
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Stock"
        title={portal === "admin" ? "Inventory" : "Inventory Overview"}
        description="Product-level availability built from every individual roll. Damaged and depleted rolls are excluded."
        actions={
          <Button icon={PackagePlus} onClick={() => navigate(`${base}/add-stock`)}>
            Add stock
          </Button>
        }
      />
      <div className="kpi-grid">
        <KpiCard icon={Tags} label="Total Products" value={fmtNum(active.length)} />
        <KpiCard icon={Boxes} label="Available Rolls" value={fmtNum(active.reduce((s, x) => s + x.availableRolls, 0))} tone="info" />
        <KpiCard icon={Ruler} label="Available Metres" value={fmtM(Math.round(active.reduce((s, x) => s + x.availableMetres, 0)))} tone="success" />
        <KpiCard icon={TriangleAlert} label="Low Stock" value={fmtNum(stock.filter(isLowStock).length)} tone="warning" onClick={() => setStatus("low")} />
      </div>

      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by product name or SKU" aria-label="Search inventory" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by stock status">
            <option value="all">All stock statuses</option>
            <option value="in-stock">In stock</option>
            <option value="low">Low &amp; critical</option>
            <option value="out">Out of stock</option>
            {portal === "admin" && <option value="inactive">Inactive</option>}
          </select>
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No products match your filters"
            text="Try a different product name, SKU, category or status."
            action={
              <Button variant="secondary" size="sm" onClick={clear}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh k="name" label="Product Name" sort={sort} onSort={onSort} />
                    <SortTh k="sku" label="SKU" sort={sort} onSort={onSort} />
                    <SortTh k="category" label="Category" sort={sort} onSort={onSort} />
                    <SortTh k="width" label="Width" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="thickness" label="Thickness" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="rolls" label="Available Rolls" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="metres" label="Available Metres" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="status" label="Stock Status" sort={sort} onSort={onSort} />
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.rows.map((s) => (
                    <tr key={s.product.id} className="clickable" onClick={() => setDetail(s.product.id)}>
                      <td>
                        <div className="product-cell">
                          <TapeImage src={imageUrl(s.product.image)} alt="" className="thumb" />
                          <b>{s.product.name}</b>
                        </div>
                      </td>
                      <td className="mono">{s.product.sku}</td>
                      <td>{s.product.category}</td>
                      <td className="num">{s.product.width} mm</td>
                      <td className="num">{s.product.thickness} mm</td>
                      <td className="num">
                        <b>{fmtNum(s.availableRolls)}</b>
                      </td>
                      <td className="num">{fmtM(s.availableMetres)}</td>
                      <td>
                        <StockBadge status={s.status} />
                      </td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          <button title="View product & rolls" onClick={() => setDetail(s.product.id)}>
                            <Eye size={15} />
                          </button>
                          <button title="Cut tape" disabled={!s.availableRolls} onClick={() => navigate(`${base}/cutting?product=${s.product.id}`)}>
                            <Scissors size={15} />
                          </button>
                          <button title="Add stock" disabled={!s.product.active} onClick={() => navigate(`${base}/add-stock?product=${s.product.id}`)}>
                            <PackagePlus size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...pager} />
          </>
        )}
      </Card>
      <ProductDetail productId={detail} onClose={() => setDetail(null)} portal={portal} />
    </div>
  );
}
