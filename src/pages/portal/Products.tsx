import { useMemo, useState } from "react";
import { Eye, Pencil, Plus, Power, PowerOff, Search, SearchX } from "lucide-react";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { CATEGORIES, CATEGORY_IMAGE, imageUrl } from "@/lib/inventory";
import { fmtINRExact, fmtNum } from "@/lib/format";
import type { Category, Product, ProductInput } from "@/lib/types";
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, PageSkeleton, Pagination, SortTh, StockBadge, TapeImage, compare, usePagination, useSort, useToast } from "@/components/ui";
import ProductDetail from "@/components/ProductDetail";

type SortKey = "name" | "category" | "price" | "min" | "rolls";

const empty = { name: "", sku: "", category: "" as Category | "", tapeType: "", width: "", thickness: "", brand: "Motobond", manufacturer: "Motobond Industries", standardRollLength: "", purchasePrice: "", sellingPrice: "", minStockLevel: "" };
type Form = typeof empty;
type Errors = Partial<Record<keyof Form, string>>;

function toForm(p: Product): Form {
  return { name: p.name, sku: p.sku, category: p.category, tapeType: p.tapeType, width: String(p.width), thickness: String(p.thickness), brand: p.brand, manufacturer: p.manufacturer, standardRollLength: String(p.standardRollLength), purchasePrice: String(p.purchasePrice), sellingPrice: String(p.sellingPrice), minStockLevel: String(p.minStockLevel) };
}

function validate(f: Form, products: Product[], id?: string): Errors {
  const e: Errors = {};
  const req: (keyof Form)[] = ["name", "sku", "category", "tapeType", "brand", "manufacturer"];
  req.forEach((k) => !String(f[k]).trim() && (e[k] = "This field is required."));
  if (f.sku.trim() && !/^[A-Za-z0-9-]{3,20}$/.test(f.sku.trim())) e.sku = "Use 3–20 letters, numbers or hyphens.";
  else if (products.some((p) => p.sku.toUpperCase() === f.sku.trim().toUpperCase() && p.id !== id)) e.sku = "This SKU is already used by another product.";
  (["width", "thickness", "standardRollLength"] as const).forEach((k) => {
    if (f[k] === "") e[k] = "Required.";
    else if (!(Number(f[k]) > 0)) e[k] = "Must be greater than 0.";
  });
  (["purchasePrice", "sellingPrice"] as const).forEach((k) => {
    if (f[k] === "") e[k] = "Required.";
    else if (!(Number(f[k]) >= 0)) e[k] = "Cannot be negative.";
  });
  if (f.minStockLevel === "") e.minStockLevel = "Required.";
  else if (!Number.isInteger(Number(f.minStockLevel)) || Number(f.minStockLevel) < 0) e.minStockLevel = "Enter a whole number of rolls.";
  return e;
}

export default function Products() {
  const { data, stock, loading, mutate } = useInventory();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const { sort, onSort } = useSort<SortKey>("name");
  const [view, setView] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [toggle, setToggle] = useState<Product | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stock
      .filter((s) => !q || [s.product.name, s.product.sku, s.product.tapeType, s.product.brand].some((v) => v.toLowerCase().includes(q)))
      .filter((s) => category === "all" || s.product.category === category)
      .filter((s) => status === "all" || (status === "active" ? s.product.active : !s.product.active))
      .sort((a, b) => {
        const v = (s: typeof a): string | number => ({ name: s.product.name, category: s.product.category, price: s.product.sellingPrice, min: s.product.minStockLevel, rolls: s.availableRolls })[sort.key];
        return compare(v(a), v(b), sort.dir);
      });
  }, [stock, search, category, status, sort]);
  const pager = usePagination(rows, 8, `${search}|${category}|${status}|${sort.key}${sort.dir}`);
  if (loading || !data) return <PageSkeleton />;

  const openForm = (p: Product | "new") => {
    setEditing(p);
    setForm(p === "new" ? empty : toForm(p));
    setErrors({});
    setServerError("");
  };
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const save = async () => {
    const id = editing && editing !== "new" ? editing.id : undefined;
    const v = validate(form, data.products, id);
    setErrors(v);
    if (Object.keys(v).length) return;
    const input: ProductInput = {
      name: form.name.trim(),
      sku: form.sku.trim().toUpperCase(),
      category: form.category as Category,
      tapeType: form.tapeType.trim(),
      width: Number(form.width),
      thickness: Number(form.thickness),
      brand: form.brand.trim(),
      manufacturer: form.manufacturer.trim(),
      standardRollLength: Number(form.standardRollLength),
      purchasePrice: Number(form.purchasePrice),
      sellingPrice: Number(form.sellingPrice),
      minStockLevel: Number(form.minStockLevel),
      image: CATEGORY_IMAGE[form.category as Category],
    };
    setSaving(true);
    setServerError("");
    try {
      await mutate(() => (id ? api.updateProduct(id, input) : api.createProduct(input)));
      toast({ tone: "success", title: id ? "Product updated" : "Product added", text: `${input.name} (${input.sku}) has been saved.` });
      setEditing(null);
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    if (!toggle) return;
    setSaving(true);
    try {
      await mutate(() => api.setProductActive(toggle.id, !toggle.active));
      toast({ tone: "success", title: toggle.active ? "Product deactivated" : "Product reactivated", text: toggle.name });
      setToggle(null);
    } catch (e) {
      toast({ tone: "danger", title: "Update failed", text: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  const margin = Number(form.sellingPrice) - Number(form.purchasePrice);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Catalogue"
        title="Product Management"
        description={`${data.products.filter((p) => p.active).length} active and ${data.products.filter((p) => !p.active).length} inactive tape products.`}
        actions={
          <Button icon={Plus} onClick={() => openForm("new")}>
            Add product
          </Button>
        }
      />
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, SKU, type or brand" aria-label="Search products" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={SearchX} title="No products found" text="Change the filters or add a new product." action={<Button size="sm" icon={Plus} onClick={() => openForm("new")}>Add product</Button>} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh k="name" label="Product" sort={sort} onSort={onSort} />
                    <SortTh k="category" label="Category / Type" sort={sort} onSort={onSort} />
                    <th>Specification</th>
                    <SortTh k="price" label="Purchase / Selling" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="min" label="Min. Stock" sort={sort} onSort={onSort} align="right" />
                    <SortTh k="rolls" label="Stock" sort={sort} onSort={onSort} />
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.rows.map((s) => {
                    const p = s.product;
                    return (
                      <tr key={p.id} className={p.active ? "" : "inactive-row"}>
                        <td>
                          <div className="product-cell">
                            <TapeImage src={imageUrl(p.image)} alt="" className="thumb" />
                            <div>
                              <b>{p.name}</b>
                              <small className="sub mono">{p.sku}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          {p.category}
                          <small className="sub">{p.tapeType}</small>
                        </td>
                        <td>
                          {p.width} mm × {p.thickness} mm
                          <small className="sub">{p.standardRollLength} m roll · {p.brand}</small>
                        </td>
                        <td className="num">
                          {fmtINRExact(p.purchasePrice)}
                          <small className="sub">{fmtINRExact(p.sellingPrice)}</small>
                        </td>
                        <td className="num">{fmtNum(p.minStockLevel)} rolls</td>
                        <td>
                          <div className="stock-cell">
                            <StockBadge status={s.status} />
                            <small className="sub">{s.availableRolls} rolls</small>
                          </div>
                        </td>
                        <td className="num">
                          <div className="row-actions">
                            <button title="View product" onClick={() => setView(p.id)}>
                              <Eye size={15} />
                            </button>
                            <button title="Edit product" onClick={() => openForm(p)}>
                              <Pencil size={15} />
                            </button>
                            <button title={p.active ? "Deactivate product" : "Reactivate product"} className={p.active ? "danger" : "success"} onClick={() => setToggle(p)}>
                              {p.active ? <PowerOff size={15} /> : <Power size={15} />}
                            </button>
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

      <ProductDetail productId={view} onClose={() => setView(null)} portal="admin" />

      <Modal
        open={!!editing}
        onClose={() => !saving && setEditing(null)}
        size="lg"
        title={editing === "new" ? "Add product" : "Edit product"}
        subtitle="Specification, pricing and minimum stock level"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={save}>
              {editing === "new" ? "Add product" : "Save changes"}
            </Button>
          </>
        }
      >
        <div className="product-form">
          <div className="product-form-img">
            {form.category ? <TapeImage src={imageUrl(CATEGORY_IMAGE[form.category as Category])} alt={`${form.category} tape`} /> : <div className="img-fallback">Select a category</div>}
            <small>Category image</small>
          </div>
          <div className="form-grid">
            <Field label="Product name" required error={errors.name} className="span-2"><input value={form.name} onChange={set("name")} placeholder="e.g. Black PE Foam Tape" /></Field>
            <Field label="SKU" required error={errors.sku}><input value={form.sku} onChange={set("sku")} placeholder="MB-FMB-12" /></Field>
            <Field label="Category" required error={errors.category}>
              <select value={form.category} onChange={set("category")}>
                <option value="">Select…</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Tape type" required error={errors.tapeType} className="span-2"><input value={form.tapeType} onChange={set("tapeType")} placeholder="e.g. Closed-cell PE foam, double-coated" /></Field>
            <Field label="Width (mm)" required error={errors.width}><input type="number" min={0} step="0.1" value={form.width} onChange={set("width")} /></Field>
            <Field label="Thickness (mm)" required error={errors.thickness}><input type="number" min={0} step="0.001" value={form.thickness} onChange={set("thickness")} /></Field>
            <Field label="Brand" required error={errors.brand}><input value={form.brand} onChange={set("brand")} /></Field>
            <Field label="Manufacturer" required error={errors.manufacturer}><input value={form.manufacturer} onChange={set("manufacturer")} /></Field>
            <Field label="Standard roll length (m)" required error={errors.standardRollLength}><input type="number" min={0} step="0.1" value={form.standardRollLength} onChange={set("standardRollLength")} /></Field>
            <Field label="Minimum stock level (rolls)" required error={errors.minStockLevel} hint="Low-stock alerts use this value."><input type="number" min={0} step={1} value={form.minStockLevel} onChange={set("minStockLevel")} /></Field>
            <Field label="Purchase price (₹ / roll)" required error={errors.purchasePrice}><input type="number" min={0} step="0.01" value={form.purchasePrice} onChange={set("purchasePrice")} /></Field>
            <Field label="Selling price (₹ / roll)" required error={errors.sellingPrice} hint={form.purchasePrice && form.sellingPrice ? `Margin ${fmtINRExact(margin)} per roll` : undefined}><input type="number" min={0} step="0.01" value={form.sellingPrice} onChange={set("sellingPrice")} /></Field>
          </div>
        </div>
        {serverError && <Alert tone="danger">{serverError}</Alert>}
      </Modal>

      <Modal
        open={!!toggle}
        onClose={() => !saving && setToggle(null)}
        size="sm"
        title={toggle?.active ? "Deactivate product?" : "Reactivate product?"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToggle(null)} disabled={saving}>Cancel</Button>
            <Button variant={toggle?.active ? "danger" : "primary"} loading={saving} onClick={confirmToggle}>
              {toggle?.active ? "Deactivate" : "Reactivate"}
            </Button>
          </>
        }
      >
        {toggle && (
          <p className="modal-text">
            {toggle.active ? (
              <>
                <b>{toggle.name}</b> will be hidden from stock receipts and the employee inventory. Existing rolls and history are kept and can still be cut.
              </>
            ) : (
              <>
                <b>{toggle.name}</b> will be available for stock receipts again.
              </>
            )}
          </p>
        )}
        {toggle && <Badge tone="neutral" dot={false}>{toggle.sku}</Badge>}
      </Modal>
    </div>
  );
}
