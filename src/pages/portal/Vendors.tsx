import { useMemo, useState } from "react";
import { Eye, Mail, MapPin, Pencil, Phone, Plus, Search, SearchX, UserRound } from "lucide-react";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { fmtDate, fmtINR, fmtM, fmtNum } from "@/lib/format";
import type { Vendor, VendorInput } from "@/lib/types";
import { Alert, Button, Card, EmptyState, Field, Modal, PageHeader, PageSkeleton, Pagination, SortTh, compare, usePagination, useSort, useToast } from "@/components/ui";

type SortKey = "name" | "products" | "purchases" | "value" | "last";
const empty: VendorInput = { name: "", contactPerson: "", email: "", phone: "", address: "" };
type Errors = Partial<Record<keyof VendorInput, string>>;

function validate(f: VendorInput, vendors: Vendor[], id?: string): Errors {
  const e: Errors = {};
  if (!f.name.trim()) e.name = "Vendor name is required.";
  else if (vendors.some((v) => v.name.trim().toLowerCase() === f.name.trim().toLowerCase() && v.id !== id)) e.name = "A vendor with this name already exists.";
  if (!f.contactPerson.trim()) e.contactPerson = "Contact person is required.";
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = "Enter a valid email address.";
  if (!/^[+\d][\d\s-]{7,}$/.test(f.phone.trim())) e.phone = "Enter a valid phone number.";
  if (!f.address.trim()) e.address = "Address is required.";
  return e;
}

export default function Vendors() {
  const { data, loading, mutate, productById } = useInventory();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const { sort, onSort } = useSort<SortKey>("name");
  const [view, setView] = useState<Vendor | null>(null);
  const [editing, setEditing] = useState<Vendor | "new" | null>(null);
  const [form, setForm] = useState<VendorInput>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    const map = new Map<string, { purchases: number; value: number; products: Set<string>; last: string }>();
    for (const v of data?.vendors ?? []) map.set(v.id, { purchases: 0, value: 0, products: new Set(), last: "" });
    for (const p of data?.purchases ?? []) {
      const s = map.get(p.vendorId);
      if (!s) continue;
      s.purchases += 1;
      s.value += p.rollCount * p.pricePerRoll;
      s.products.add(p.productId);
      if (p.purchaseDate > s.last) s.last = p.purchaseDate;
    }
    return map;
  }, [data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.vendors ?? [])
      .filter((v) => !q || [v.name, v.contactPerson, v.email, v.phone].some((x) => x.toLowerCase().includes(q)))
      .sort((a, b) => {
        const v = (x: Vendor): string | number => {
          const s = stats.get(x.id)!;
          return { name: x.name, products: s.products.size, purchases: s.purchases, value: s.value, last: s.last }[sort.key];
        };
        return compare(v(a), v(b), sort.dir);
      });
  }, [data, search, sort, stats]);
  const pager = usePagination(rows, 8, `${search}|${sort.key}${sort.dir}`);
  if (loading || !data) return <PageSkeleton />;

  const openForm = (v: Vendor | "new") => {
    setEditing(v);
    setForm(v === "new" ? empty : { name: v.name, contactPerson: v.contactPerson, email: v.email, phone: v.phone, address: v.address });
    setErrors({});
    setServerError("");
  };
  const set = (k: keyof VendorInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const save = async () => {
    const id = editing && editing !== "new" ? editing.id : undefined;
    const v = validate(form, data.vendors, id);
    setErrors(v);
    if (Object.keys(v).length) return;
    setSaving(true);
    setServerError("");
    try {
      const input = { ...form, email: form.email.trim(), phone: form.phone.trim() };
      const saved = await mutate(() => (id ? api.updateVendor(id, input) : api.createVendor(input)));
      toast({ tone: "success", title: id ? "Vendor updated" : "Vendor added", text: saved.name });
      if (view && id === view.id) setView(saved);
      setEditing(null);
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const vendorPurchases = view ? data.purchases.filter((p) => p.vendorId === view.id).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate)) : [];
  const vendorProducts = view
    ? [...new Set(vendorPurchases.map((p) => p.productId))].map((pid) => {
        const list = vendorPurchases.filter((p) => p.productId === pid);
        return { product: productById.get(pid), rolls: list.reduce((s, p) => s + p.rollCount, 0), metres: list.reduce((s, p) => s + p.rollCount * p.lengthPerRoll, 0), value: list.reduce((s, p) => s + p.rollCount * p.pricePerRoll, 0) };
      })
    : [];
  const vs = view ? stats.get(view.id) : undefined;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Supply chain"
        title="Vendor Management"
        description="Suppliers, contact details and vendor-wise purchase history. A product can be purchased from multiple vendors."
        actions={<Button icon={Plus} onClick={() => openForm("new")}>Add vendor</Button>}
      />
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search vendor, contact, email or phone" aria-label="Search vendors" />
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={SearchX} title="No vendors found" text="Try another search or add a vendor." action={<Button size="sm" icon={Plus} onClick={() => openForm("new")}>Add vendor</Button>} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh k="name" label="Vendor" sort={sort} onSort={onSort} />
                    <th>Contact</th>
                    <SortTh k="products" label="Products" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="purchases" label="Purchases" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="value" label="Purchase Value" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="last" label="Last Purchase" sort={sort} onSort={onSort} />
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.rows.map((v) => {
                    const s = stats.get(v.id)!;
                    return (
                      <tr key={v.id} className="clickable" onClick={() => setView(v)}>
                        <td>
                          <div className="product-cell">
                            <span className="vendor-avatar">{v.name.slice(0, 2).toUpperCase()}</span>
                            <div>
                              <b>{v.name}</b>
                              <small className="sub">{v.address}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          {v.contactPerson}
                          <small className="sub">{v.email} · {v.phone}</small>
                        </td>
                        <td className="num">{s.products.size}</td>
                        <td className="num">{s.purchases}</td>
                        <td className="num"><b>{fmtINR(s.value)}</b></td>
                        <td>{s.last ? fmtDate(s.last) : <span className="muted">No purchases</span>}</td>
                        <td className="num" onClick={(e) => e.stopPropagation()}>
                          <div className="row-actions">
                            <button title="View vendor" onClick={() => setView(v)}><Eye size={15} /></button>
                            <button title="Edit vendor" onClick={() => openForm(v)}><Pencil size={15} /></button>
                          </div>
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

      <Modal
        open={!!view && !editing}
        onClose={() => setView(null)}
        size="lg"
        title={view?.name ?? ""}
        subtitle="Vendor details and purchase history"
        footer={view && <Button variant="secondary" icon={Pencil} onClick={() => openForm(view)}>Edit vendor</Button>}
      >
        {view && vs && (
          <div className="stack">
            <div className="vendor-contact">
              <span><UserRound size={16} />{view.contactPerson}</span>
              <a href={`mailto:${view.email}`}><Mail size={16} />{view.email}</a>
              <a href={`tel:${view.phone.replace(/\s/g, "")}`}><Phone size={16} />{view.phone}</a>
              <span><MapPin size={16} />{view.address}</span>
            </div>
            <div className="roll-summary">
              <div><small>Purchases</small><b>{vs.purchases}</b></div>
              <div><small>Products supplied</small><b>{vs.products.size}</b></div>
              <div><small>Total purchase value</small><b>{fmtINR(vs.value)}</b></div>
            </div>
            <h3 className="section-title">Products purchased</h3>
            {vendorProducts.length === 0 ? (
              <EmptyState title="No products purchased yet" text="Stock received from this vendor will appear here." />
            ) : (
              <div className="table-wrap">
                <table className="table compact">
                  <thead><tr><th>Product</th><th className="num">Rolls</th><th className="num">Metres</th><th className="num">Value</th></tr></thead>
                  <tbody>
                    {vendorProducts.map((r) => (
                      <tr key={r.product?.id}>
                        <td><b>{r.product?.name}</b><small className="sub mono">{r.product?.sku}</small></td>
                        <td className="num">{fmtNum(r.rolls)}</td>
                        <td className="num">{fmtM(r.metres)}</td>
                        <td className="num">{fmtINR(r.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <h3 className="section-title">Purchase history</h3>
            {vendorPurchases.length > 0 && (
              <div className="table-wrap">
                <table className="table compact">
                  <thead><tr><th>Date</th><th>Product</th><th>PO / Invoice</th><th>Reference</th><th className="num">Quantity</th><th className="num">Value</th></tr></thead>
                  <tbody>
                    {vendorPurchases.map((p) => (
                      <tr key={p.id}>
                        <td>{fmtDate(p.purchaseDate)}</td>
                        <td>{productById.get(p.productId)?.name}</td>
                        <td>{p.purchaseOrder || "—"}<small className="sub">{p.invoiceNumber || "—"}</small></td>
                        <td className="mono">{p.referenceNumber}</td>
                        <td className="num">{p.rollCount} × {fmtM(p.lengthPerRoll)}</td>
                        <td className="num">{fmtINR(p.rollCount * p.pricePerRoll)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => !saving && setEditing(null)}
        title={editing === "new" ? "Add vendor" : "Edit vendor"}
        subtitle="Vendor contact information"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
            <Button loading={saving} onClick={save}>{editing === "new" ? "Add vendor" : "Save changes"}</Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Vendor name" required error={errors.name} className="span-2"><input value={form.name} onChange={set("name")} placeholder="e.g. Apex Industrial Supply" /></Field>
          <Field label="Contact person" required error={errors.contactPerson}><input value={form.contactPerson} onChange={set("contactPerson")} /></Field>
          <Field label="Phone" required error={errors.phone}><input type="tel" value={form.phone} onChange={set("phone")} placeholder="+91 98000 00000" /></Field>
          <Field label="Email" required error={errors.email} className="span-2"><input type="email" value={form.email} onChange={set("email")} placeholder="name@vendor.com" /></Field>
          <Field label="Address" required error={errors.address} className="span-2"><textarea rows={2} value={form.address} onChange={set("address")} /></Field>
        </div>
        {serverError && <Alert tone="danger">{serverError}</Alert>}
      </Modal>
    </div>
  );
}
