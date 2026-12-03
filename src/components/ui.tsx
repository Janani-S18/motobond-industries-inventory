import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Package,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { StockStatus, TransactionType } from "@/lib/types";

/* ---------------------------------- Button --------------------------------- */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
};

export function Button({ variant = "primary", size = "md", icon: IconL, iconRight: IconR, loading, children, className = "", disabled, ...rest }: ButtonProps) {
  return (
    <button className={`btn btn-${variant} btn-${size} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="spin" size={16} /> : IconL ? <IconL size={16} /> : null}
      {children}
      {IconR && !loading ? <IconR size={16} /> : null}
    </button>
  );
}

export function IconButton({ icon: I, label, className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      <I size={17} />
    </button>
  );
}

/* ---------------------------------- Badges --------------------------------- */

export type Tone = "success" | "warning" | "danger" | "purple" | "neutral" | "info";

export function Badge({ tone = "neutral", children, dot = true }: { tone?: Tone; children: React.ReactNode; dot?: boolean }) {
  return (
    <span className={`badge badge-${tone}`}>
      {dot && <i />}
      {children}
    </span>
  );
}

const STOCK_META: Record<StockStatus, [Tone, string]> = {
  "in-stock": ["success", "In stock"],
  low: ["warning", "Low stock"],
  critical: ["danger", "Critical"],
  out: ["danger", "Out of stock"],
  inactive: ["neutral", "Inactive"],
};
export const stockLabel = (s: StockStatus) => STOCK_META[s][1];
export const StockBadge = ({ status }: { status: StockStatus }) => <Badge tone={STOCK_META[status][0]}>{STOCK_META[status][1]}</Badge>;

const TX_META: Record<TransactionType, [Tone, string]> = {
  received: ["success", "Received"],
  consumed: ["purple", "Consumed"],
  damaged: ["danger", "Damaged"],
  adjustment: ["warning", "Adjustment"],
};
export const TxBadge = ({ type }: { type: TransactionType }) => <Badge tone={TX_META[type][0]}>{TX_META[type][1]}</Badge>;
export const txLabel = (t: TransactionType) => TX_META[t][1];

/* ---------------------------------- Layout --------------------------------- */

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <span className="eyebrow-label">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, actions, children, className = "", padded = true }: { title?: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={`card ${padded ? "card-padded" : ""} ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function KpiCard({ icon: I, label, value, hint, tone = "purple", onClick }: { icon: LucideIcon; label: string; value: string; hint?: string; tone?: "purple" | "success" | "warning" | "danger" | "info"; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`kpi kpi-${tone} ${onClick ? "kpi-click" : ""}`} onClick={onClick}>
      <span className="kpi-icon">
        <I size={20} />
      </span>
      <span className="kpi-body">
        <span className="kpi-label">{label}</span>
        <strong>{value}</strong>
        {hint && <small>{hint}</small>}
      </span>
    </Tag>
  );
}

export function EmptyState({ icon: I = Package, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      <span>
        <I size={22} />
      </span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%", r = 8 }: { h?: number; w?: number | string; r?: number }) {
  return <span className="skeleton" style={{ height: h, width: w, borderRadius: r }} />;
}

export function PageSkeleton() {
  return (
    <div className="page-skeleton" aria-busy="true" aria-label="Loading inventory">
      <Skeleton h={34} w={280} />
      <div className="kpi-grid">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} h={108} r={18} />
        ))}
      </div>
      <Skeleton h={360} r={18} />
    </div>
  );
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "warning" | "danger" | "success"; title?: string; children?: React.ReactNode }) {
  const I = tone === "success" ? CheckCircle2 : tone === "danger" ? XCircle : tone === "warning" ? AlertTriangle : Info;
  return (
    <div className={`alert alert-${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <I size={18} />
      <div>
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}

/* ---------------------------------- Forms ---------------------------------- */

export function Field({ label, error, hint, required, children, className = "" }: { label: string; error?: string; hint?: string; required?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <label className={`field ${error ? "has-error" : ""} ${className}`}>
      <span className="field-label">
        {label}
        {required && <em>*</em>}
      </span>
      {children}
      {error ? <small className="field-error">{error}</small> : hint ? <small className="field-hint">{hint}</small> : null}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------- Tables --------------------------------- */

export type SortDir = "asc" | "desc";

export function SortTh<K extends string>({ k, label, sort, onSort, align }: { k: K; label: string; sort: { key: K; dir: SortDir }; onSort: (k: K) => void; align?: "right" }) {
  const active = sort.key === k;
  const I = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={align === "right" ? "num" : ""} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button className={`sort-th ${active ? "on" : ""}`} onClick={() => onSort(k)}>
        {label}
        <I size={12} />
      </button>
    </th>
  );
}

export function useSort<K extends string>(initial: K, dir: SortDir = "asc") {
  const [sort, setSort] = useState<{ key: K; dir: SortDir }>({ key: initial, dir });
  const onSort = (key: K) => setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));
  return { sort, onSort };
}

export function compare(a: string | number, b: string | number, dir: SortDir) {
  const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
  return dir === "asc" ? r : -r;
}

export function usePagination<T>(items: T[], pageSize = 8, resetKey = "") {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages);
  return { page: current, pages, setPage, rows: items.slice((current - 1) * pageSize, current * pageSize), total: items.length, pageSize };
}

export function Pagination({ page, pages, setPage, total, pageSize }: { page: number; pages: number; setPage: (n: number) => void; total: number; pageSize: number }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="pagination">
      <span>
        Showing <b>{from}–{to}</b> of <b>{total}</b>
      </span>
      <div>
        <IconButton icon={ChevronLeft} label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)} />
        <span className="page-num">
          {page} / {pages}
        </span>
        <IconButton icon={ChevronRight} label="Next page" disabled={page === pages} onClick={() => setPage(page + 1)} />
      </div>
    </div>
  );
}

/* ---------------------------------- Modal ---------------------------------- */

export function Modal({ open, onClose, title, subtitle, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; size?: "sm" | "md" | "lg" }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

/* --------------------------------- Images ---------------------------------- */

export function TapeImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed)
    return (
      <div className={`img-fallback ${className}`} role="img" aria-label={alt}>
        <Package size={26} />
      </div>
    );
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

/* --------------------------------- Toasts ---------------------------------- */

interface Toast {
  id: number;
  tone: "success" | "danger" | "info";
  title: string;
  text?: string;
}

const ToastContext = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list, { ...t, id }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4800);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => {
          const I = t.tone === "success" ? CheckCircle2 : t.tone === "danger" ? XCircle : Info;
          return (
            <div key={t.id} className={`toast toast-${t.tone}`}>
              <I size={18} />
              <div>
                <strong>{t.title}</strong>
                {t.text && <p>{t.text}</p>}
              </div>
              <button aria-label="Dismiss" onClick={() => setToasts((l) => l.filter((x) => x.id !== t.id))}>
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
