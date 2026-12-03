import { useEffect, useMemo, useState } from "react";
import { Boxes, CheckCircle2, PackagePlus, RotateCcw } from "lucide-react";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { imageUrl } from "@/lib/inventory";
import { fmtINR, fmtM, fmtNum } from "@/lib/format";
import { navigate } from "@/lib/router";
import type { Purchase, Roll } from "@/lib/types";
import { Alert, Button, Card, EmptyState, Field, PageHeader, PageSkeleton, StockBadge, TapeImage, useToast } from "@/components/ui";
import type { PortalKind } from "@/components/PortalLayout";

const today = () => new Date().toISOString().slice(0, 10);
const blank = { productId: "", vendorId: "", rollCount: "", lengthPerRoll: "", pricePerRoll: "", purchaseOrder: "", invoiceNumber: "", purchaseDate: today(), referenceNumber: "", notes: "" };
type Form = typeof blank;
type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (!f.productId) e.productId = "Select the product you are receiving.";
  if (!f.vendorId) e.vendorId = "Select the vendor who supplied this stock.";
  const rolls = Number(f.rollCount);
  if (!f.rollCount) e.rollCount = "Enter the number of rolls received.";
  else if (!Number.isInteger(rolls) || rolls < 1 || rolls > 500) e.rollCount = "Enter a whole number between 1 and 500.";
  const len = Number(f.lengthPerRoll);
  if (!f.lengthPerRoll) e.lengthPerRoll = "Enter the length of each roll.";
  else if (!(len > 0)) e.lengthPerRoll = "Length must be greater than 0 m.";
  if (f.pricePerRoll === "") e.pricePerRoll = "Enter the purchase price per roll.";
  else if (!(Number(f.pricePerRoll) >= 0)) e.pricePerRoll = "Price cannot be negative.";
  if (!f.purchaseDate) e.purchaseDate = "Select the purchase date.";
  else if (f.purchaseDate > today()) e.purchaseDate = "Purchase date cannot be in the future.";
  if (!f.referenceNumber.trim()) e.referenceNumber = "Enter a goods receipt or reference number.";
  return e;
}

export default function AddStock({ portal, query }: { portal: PortalKind; query: URLSearchParams }) {
  const { data, stock, loading, mutate, vendorById } = useInventory();
  const toast = useToast();
  const [form, setForm] = useState<Form>(blank);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [result, setResult] = useState<{ purchase: Purchase; rolls: Roll[] } | null>(null);

  const products = useMemo(() => (data?.products ?? []).filter((p) => p.active).sort((a, b) => a.name.localeCompare(b.name)), [data]);
  const product = products.find((p) => p.id === form.productId);
  const entry = stock.find((s) => s.product.id === form.productId);

  const setProduct = (id: string) => {
    const p = products.find((x) => x.id === id);
    setForm((f) => ({ ...f, productId: id, lengthPerRoll: p ? String(p.standardRollLength) : "", pricePerRoll: p ? String(p.purchasePrice) : "" }));
    setErrors((e) => ({ ...e, productId: undefined }));
  };

  useEffect(() => {
    const pre = query.get("product");
    if (pre && products.some((p) => p.id === pre) && !form.productId) setProduct(pre);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products.length]);

  if (loading || !data) return <PageSkeleton />;

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const rollCount = Number(form.rollCount) || 0;
  const length = Number(form.lengthPerRoll) || 0;
  const price = Number(form.pricePerRoll) || 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError("");
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;
    setSubmitting(true);
    try {
      const res = await mutate(() =>
        api.receiveStock({
          productId: form.productId,
          vendorId: form.vendorId,
          rollCount,
          lengthPerRoll: length,
          pricePerRoll: price,
          purchaseOrder: form.purchaseOrder,
          invoiceNumber: form.invoiceNumber,
          purchaseDate: form.purchaseDate,
          referenceNumber: form.referenceNumber,
          notes: form.notes,
          performedBy: portal === "admin" ? "Admin" : "Employee",
        }),
      );
      setResult(res);
      toast({ tone: "success", title: "Stock received", text: `${res.rolls.length} roll records created for ${product?.name}.` });
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setResult(null);
    setForm({ ...blank, purchaseDate: today() });
    setErrors({});
  };

  if (result) {
    const p = data.products.find((x) => x.id === result.purchase.productId);
    return (
      <div className="page">
        <PageHeader eyebrow="Goods receipt" title="Add Stock" />
        <Card className="success-card">
          <div className="success-head">
            <span>
              <CheckCircle2 size={26} />
            </span>
            <div>
              <h2>Stock receipt recorded</h2>
              <p>
                {result.rolls.length} individual roll{result.rolls.length > 1 ? "s" : ""} of <b>{p?.name}</b> from {vendorById.get(result.purchase.vendorId)?.name} were added to inventory · Ref {result.purchase.referenceNumber}
              </p>
            </div>
          </div>
          <div className="roll-chips">
            {result.rolls.map((r) => (
              <span key={r.id} className="mono">
                {r.id} · {fmtM(r.originalLength)}
              </span>
            ))}
          </div>
          <div className="success-actions">
            <Button icon={RotateCcw} onClick={reset}>
              Receive more stock
            </Button>
            <Button variant="secondary" icon={Boxes} onClick={() => navigate(`/${portal}/inventory?product=${result.purchase.productId}`)}>
              View rolls in inventory
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Goods receipt" title="Add Stock" description="Receive rolls against an existing product. Each physical roll is stored as its own record with a unique Roll ID." />
      {products.length === 0 ? (
        <Card>
          <EmptyState title="No active products" text="An administrator must add or reactivate a product before stock can be received." />
        </Card>
      ) : (
        <form className="form-layout" onSubmit={submit} noValidate>
          <div className="stack">
            <Card title="Product & quantity" subtitle="What was received">
              <div className="form-grid">
                <Field label="Select existing product" required error={errors.productId} className="span-2">
                  <select value={form.productId} onChange={(e) => setProduct(e.target.value)}>
                    <option value="">Choose a product…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.sku}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Number of rolls" required error={errors.rollCount} hint="One Roll ID is created per roll.">
                  <input type="number" min={1} max={500} step={1} value={form.rollCount} onChange={set("rollCount")} placeholder="e.g. 12" />
                </Field>
                <Field label="Length per roll (m)" required error={errors.lengthPerRoll} hint={product ? `Standard: ${product.standardRollLength} m` : undefined}>
                  <input type="number" min={0} step="0.1" value={form.lengthPerRoll} onChange={set("lengthPerRoll")} placeholder="e.g. 50" />
                </Field>
                <Field label="Vendor" required error={errors.vendorId} className="span-2">
                  <select value={form.vendorId} onChange={set("vendorId")}>
                    <option value="">Choose a vendor…</option>
                    {data.vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </Card>
            <Card title="Purchase details" subtitle="Commercial and audit references">
              <div className="form-grid">
                <Field label="Purchase price per roll (₹)" required error={errors.pricePerRoll}>
                  <input type="number" min={0} step="0.01" value={form.pricePerRoll} onChange={set("pricePerRoll")} placeholder="0.00" />
                </Field>
                <Field label="Purchase date" required error={errors.purchaseDate}>
                  <input type="date" max={today()} value={form.purchaseDate} onChange={set("purchaseDate")} />
                </Field>
                <Field label="Purchase order number">
                  <input value={form.purchaseOrder} onChange={set("purchaseOrder")} placeholder="e.g. PO-25-1184" />
                </Field>
                <Field label="Invoice number">
                  <input value={form.invoiceNumber} onChange={set("invoiceNumber")} placeholder="e.g. INV-88521" />
                </Field>
                <Field label="Reference number" required error={errors.referenceNumber} hint="Goods receipt note (GRN) or delivery reference." className="span-2">
                  <input value={form.referenceNumber} onChange={set("referenceNumber")} placeholder="e.g. GRN-5230" />
                </Field>
                <Field label="Notes" className="span-2">
                  <textarea rows={3} value={form.notes} onChange={set("notes")} placeholder="Optional delivery or quality notes" />
                </Field>
              </div>
            </Card>
            {serverError && <Alert tone="danger" title="Stock could not be received">{serverError}</Alert>}
          </div>

          <aside className="summary sticky">
            <Card title="Receipt summary">
              {product && entry ? (
                <div className="summary-product">
                  <TapeImage src={imageUrl(product.image)} alt={product.name} className="summary-img" />
                  <div>
                    <b>{product.name}</b>
                    <small className="mono">{product.sku}</small>
                    <StockBadge status={entry.status} />
                  </div>
                </div>
              ) : (
                <p className="muted small">Select a product to preview the stock change.</p>
              )}
              <dl className="summary-list">
                <div><dt>New roll records</dt><dd>{fmtNum(rollCount)}</dd></div>
                <div><dt>Metres received</dt><dd>{fmtM(Math.round(rollCount * length * 100) / 100)}</dd></div>
                <div><dt>Purchase value</dt><dd>{fmtINR(rollCount * price)}</dd></div>
                {entry && (
                  <>
                    <div className="divider" />
                    <div><dt>Available rolls</dt><dd>{entry.availableRolls} → <b className="accent">{entry.availableRolls + rollCount}</b></dd></div>
                    <div><dt>Available metres</dt><dd>{fmtM(entry.availableMetres)} → <b className="accent">{fmtM(Math.round((entry.availableMetres + rollCount * length) * 100) / 100)}</b></dd></div>
                  </>
                )}
              </dl>
              <Button type="submit" size="lg" icon={PackagePlus} loading={submitting} className="full">
                Submit stock receipt
              </Button>
            </Card>
          </aside>
        </form>
      )}
    </div>
  );
}
