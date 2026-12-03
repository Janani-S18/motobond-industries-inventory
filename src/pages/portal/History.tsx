import { useMemo, useState } from "react";
import { Search, SearchX } from "lucide-react";
import { useInventory } from "@/lib/store";
import { fmtDateTime, fmtM } from "@/lib/format";
import type { Transaction, TransactionType } from "@/lib/types";
import { Button, Card, EmptyState, PageHeader, PageSkeleton, Pagination, SortTh, TxBadge, compare, txLabel, usePagination, useSort } from "@/components/ui";

type SortKey = "date" | "product" | "roll" | "length" | "type";
const TYPES: TransactionType[] = ["received", "consumed", "damaged", "adjustment"];

export default function History() {
  const { data, loading, productById } = useInventory();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<TransactionType | "all">("all");
  const [product, setProduct] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { sort, onSort } = useSort<SortKey>("date", "desc");

  const txs = data?.transactions ?? [];
  const counts = useMemo(() => Object.fromEntries(TYPES.map((t) => [t, txs.filter((x) => x.type === t).length])) as Record<TransactionType, number>, [txs]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const start = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
    const end = to ? new Date(`${to}T23:59:59`).getTime() : Infinity;
    const name = (t: Transaction) => productById.get(t.productId)?.name ?? "";
    return txs
      .filter((t) => type === "all" || t.type === type)
      .filter((t) => product === "all" || t.productId === product)
      .filter((t) => {
        const at = new Date(t.createdAt).getTime();
        return at >= start && at <= end;
      })
      .filter((t) => !q || [name(t), t.rollId, t.reference, t.details, productById.get(t.productId)?.sku ?? ""].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => {
        const v = (t: Transaction): string | number => ({ date: t.createdAt, product: name(t), roll: t.rollId, length: t.length, type: t.type })[sort.key];
        return compare(v(a), v(b), sort.dir);
      });
  }, [txs, search, type, product, from, to, sort, productById]);

  const pager = usePagination(rows, 12, `${search}|${type}|${product}|${from}|${to}|${sort.key}${sort.dir}`);
  if (loading || !data) return <PageSkeleton />;
  const clear = () => {
    setSearch("");
    setType("all");
    setProduct("all");
    setFrom("");
    setTo("");
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Audit trail" title="Stock History" description="Every received, consumed, damaged and adjusted movement, recorded against its individual roll." />
      <div className="type-tabs" role="tablist">
        <button role="tab" aria-selected={type === "all"} className={type === "all" ? "on" : ""} onClick={() => setType("all")}>
          All <em>{txs.length}</em>
        </button>
        {TYPES.map((t) => (
          <button key={t} role="tab" aria-selected={type === t} className={`${type === t ? "on" : ""} t-${t}`} onClick={() => setType(t)}>
            <i />
            {txLabel(t)} <em>{counts[t]}</em>
          </button>
        ))}
      </div>
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, SKU, roll ID or reference" aria-label="Search history" />
          </div>
          <select value={product} onChange={(e) => setProduct(e.target.value)} aria-label="Filter by product">
            <option value="all">All products</option>
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label className="date-range">
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            <span>to</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          </label>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No transactions found"
            text="Adjust the filters or date range to see more history."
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
                    <SortTh k="type" label="Transaction Type" sort={sort} onSort={onSort} />
                    <SortTh k="product" label="Product Name" sort={sort} onSort={onSort} />
                    <SortTh k="roll" label="Roll ID" sort={sort} onSort={onSort} />
                    <SortTh k="length" label="Quantity / Length" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="date" label="Date & Time" sort={sort} onSort={onSort} />
                    <th>Transaction Details</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.rows.map((t) => {
                    const p = productById.get(t.productId);
                    const dt = fmtDateTime(t.createdAt);
                    return (
                      <tr key={t.id}>
                        <td><TxBadge type={t.type} /></td>
                        <td>
                          <b>{p?.name ?? "Unknown product"}</b>
                          <small className="sub mono">{p?.sku}</small>
                        </td>
                        <td className="mono">{t.rollId}</td>
                        <td className="num">
                          <span className={`delta ${t.length >= 0 ? "pos" : "neg"}`}>
                            {t.length > 0 ? "+" : ""}
                            {fmtM(t.length)}
                          </span>
                          <small className="sub">
                            {fmtM(t.lengthBefore)} → {fmtM(t.lengthAfter)}
                          </small>
                        </td>
                        <td>
                          {dt.date}
                          <small className="sub">{dt.time}</small>
                        </td>
                        <td className="details">
                          {t.details}
                          <small className="sub">
                            {t.reference ? `Ref ${t.reference} · ` : ""}
                            {t.performedBy}
                          </small>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...pager} />
          </>
        )}
      </Card>
    </div>
  );
}
