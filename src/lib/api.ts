import {
  ApiError,
  adjustRoll,
  createProduct,
  createSeedDatabase,
  createVendor,
  cutRoll,
  markRollDamaged,
  normalizeEnquiries,
  receiveStock,
  setProductActive,
  submitEnquiry,
  updateEnquiryStatus,
  updateProduct,
  updateVendor,
} from "./inventory";
import type { Actor, Database, Enquiry, EnquiryInput, EnquiryStatus, Product, ProductInput, Purchase, ReceiveStockInput, Roll, Snapshot, Transaction, Vendor, VendorInput } from "./types";

/**
 * Inventory API client.
 *
 * When VITE_API_URL is set (e.g. http://localhost:5000/api), every call is sent to the
 * Express/MongoDB backend using the REST endpoints below. Without it, the client uses a
 * browser-persisted database that applies the exact same inventory rules, so every
 * screen stays fully functional.
 */
const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
const STORAGE_KEY = "motobond-inventory-db-v1";

export const apiMode = API_URL ? "remote" : "local";

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: { "Content-Type": "application/json" }, ...init });
  } catch {
    throw new ApiError("Unable to reach the inventory server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.message || `Request failed (${res.status}).`);
  return body as T;
}

const post = <T>(path: string, data: unknown, method = "POST") => http<T>(path, { method, body: JSON.stringify(data) });

function loadDb(): Database {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Database;
      if (parsed.version === 1) {
        normalizeEnquiries(parsed);
        return parsed;
      }
    }
  } catch {
    /* fall through to a fresh database */
  }
  const db = createSeedDatabase();
  saveDb(db);
  return db;
}

function saveDb(db: Database) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

const latency = () => new Promise((r) => setTimeout(r, 180 + Math.random() * 160));

/** Runs a mutation atomically: changes are only persisted if every rule passes. */
async function local<T>(fn: (db: Database) => T): Promise<T> {
  await latency();
  const db = loadDb();
  const result = fn(db);
  saveDb(db);
  return structuredClone(result);
}

export const api = {
  async getSnapshot(): Promise<Snapshot> {
    if (API_URL) {
      const [products, vendors, rolls, purchases, transactions, enquiries] = await Promise.all([
        http<Product[]>("/products"),
        http<Vendor[]>("/vendors"),
        http<Roll[]>("/rolls"),
        http<Purchase[]>("/purchases"),
        http<Transaction[]>("/transactions"),
        http<Enquiry[]>("/enquiries"),
      ]);
      return { products, vendors, rolls, purchases, transactions, enquiries };
    }
    return local(({ products, vendors, rolls, purchases, transactions, enquiries }) => ({ products, vendors, rolls, purchases, transactions, enquiries }));
  },

  createProduct: (input: ProductInput) => (API_URL ? post<Product>("/products", input) : local((db) => createProduct(db, input))),
  updateProduct: (id: string, input: ProductInput) =>
    API_URL ? post<Product>(`/products/${id}`, input, "PUT") : local((db) => updateProduct(db, id, input)),
  setProductActive: (id: string, active: boolean) =>
    API_URL ? post<Product>(`/products/${id}/status`, { active }, "PATCH") : local((db) => setProductActive(db, id, active)),

  createVendor: (input: VendorInput) => (API_URL ? post<Vendor>("/vendors", input) : local((db) => createVendor(db, input))),
  updateVendor: (id: string, input: VendorInput) =>
    API_URL ? post<Vendor>(`/vendors/${id}`, input, "PUT") : local((db) => updateVendor(db, id, input)),

  receiveStock: (input: ReceiveStockInput) =>
    API_URL ? post<{ purchase: Purchase; rolls: Roll[] }>("/stock/receive", input) : local((db) => receiveStock(db, input)),
  cutRoll: (rollId: string, input: { length: number; reference: string; notes: string; performedBy: Actor }) =>
    API_URL
      ? post<{ roll: Roll; transaction: Transaction }>(`/rolls/${rollId}/cut`, input)
      : local((db) => cutRoll(db, rollId, input)),
  markRollDamaged: (rollId: string, input: { reason: string; performedBy: Actor }) =>
    API_URL
      ? post<{ roll: Roll; transaction: Transaction }>(`/rolls/${rollId}/damage`, input)
      : local((db) => markRollDamaged(db, rollId, input)),
  adjustRoll: (rollId: string, input: { remainingLength: number; reason: string; performedBy: Actor }) =>
    API_URL
      ? post<{ roll: Roll; transaction: Transaction }>(`/rolls/${rollId}/adjust`, input)
      : local((db) => adjustRoll(db, rollId, input)),

  /** Resolves only after the enquiry has been persisted; the saved record carries its reference number. */
  async submitEnquiry(input: EnquiryInput): Promise<Enquiry> {
    const saved = API_URL ? await post<Enquiry>("/enquiries", input) : await local((db) => submitEnquiry(db, input));
    if (!saved?.id || !saved.reference) throw new ApiError("The enquiry could not be confirmed as saved. Please try again.");
    return saved;
  },
  updateEnquiryStatus: (id: string, status: EnquiryStatus) =>
    API_URL ? post<Enquiry>(`/enquiries/${id}/status`, { status }, "PATCH") : local((db) => updateEnquiryStatus(db, id, status)),
};

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
