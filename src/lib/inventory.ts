import type {
  Actor,
  Category,
  Database,
  Enquiry,
  EnquiryInput,
  EnquiryStatus,
  ImageKey,
  Product,
  ProductInput,
  ProductStock,
  Purchase,
  ReceiveStockInput,
  Roll,
  StockStatus,
  Transaction,
  TransactionType,
  Vendor,
  VendorInput,
} from "./types";

export class ApiError extends Error {}

export const CATEGORIES: Category[] = [
  "Double-Sided",
  "Foam",
  "PVC",
  "Transparent",
  "Aluminium Foil",
  "Masking",
  "Fabric",
];

export const IMAGE_KEYS: ImageKey[] = ["double-sided", "foam", "pvc", "transparent", "foil", "masking", "fabric"];

export const CATEGORY_IMAGE: Record<Category, ImageKey> = {
  "Double-Sided": "double-sided",
  Foam: "foam",
  PVC: "pvc",
  Transparent: "transparent",
  "Aluminium Foil": "foil",
  Masking: "masking",
  Fabric: "fabric",
};

export const imageUrl = (key: ImageKey | "hero" | "detail") => `/assets/products/${key}.jpg`;

const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** A roll counts towards available stock only when it is usable and has length left. */
export const isAvailable = (roll: Roll) => roll.status !== "damaged" && roll.status !== "depleted" && roll.remainingLength > 0;

export function stockStatus(product: Product, availableRolls: number): StockStatus {
  if (!product.active) return "inactive";
  if (availableRolls === 0) return "out";
  if (availableRolls <= Math.floor(product.minStockLevel / 2)) return "critical";
  if (availableRolls < product.minStockLevel) return "low";
  return "in-stock";
}

export function computeStock(products: Product[], rolls: Roll[]): ProductStock[] {
  return products.map((product) => {
    const own = rolls.filter((r) => r.productId === product.id);
    const usable = own.filter(isAvailable);
    const availableMetres = usable.reduce((s, r) => s + r.remainingLength, 0);
    const value = usable.reduce((s, r) => s + (r.remainingLength / r.originalLength) * r.costPerRoll, 0);
    return {
      product,
      availableRolls: usable.length,
      availableMetres: round(availableMetres),
      damagedRolls: own.filter((r) => r.status === "damaged").length,
      value,
      status: stockStatus(product, usable.length),
    };
  });
}

export const isLowStock = (s: ProductStock) => s.status === "low" || s.status === "critical" || s.status === "out";

const round = (n: number) => Math.round(n * 100) / 100;

function rollCode(sku: string) {
  const parts = sku.split("-").filter(Boolean);
  return (parts[1] || parts[0] || "TAPE").toUpperCase().slice(0, 4);
}

function requireText(value: string, label: string) {
  if (!value || !value.trim()) throw new ApiError(`${label} is required.`);
}

function requirePositive(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0) throw new ApiError(`${label} must be greater than zero.`);
}

export function validateProduct(db: Database, input: ProductInput, id?: string) {
  requireText(input.name, "Product name");
  requireText(input.sku, "SKU");
  requireText(input.tapeType, "Tape type");
  requireText(input.brand, "Brand");
  requireText(input.manufacturer, "Manufacturer");
  if (!CATEGORIES.includes(input.category)) throw new ApiError("Select a valid category.");
  requirePositive(input.width, "Width");
  requirePositive(input.thickness, "Thickness");
  requirePositive(input.standardRollLength, "Standard roll length");
  if (!(input.purchasePrice >= 0)) throw new ApiError("Purchase price cannot be negative.");
  if (!(input.sellingPrice >= 0)) throw new ApiError("Selling price cannot be negative.");
  if (!Number.isInteger(input.minStockLevel) || input.minStockLevel < 0)
    throw new ApiError("Minimum stock level must be a whole number of rolls.");
  const sku = input.sku.trim().toUpperCase();
  if (db.products.some((p) => p.sku.toUpperCase() === sku && p.id !== id))
    throw new ApiError(`SKU ${sku} is already assigned to another product.`);
}

export function createProduct(db: Database, input: ProductInput, at = new Date().toISOString()): Product {
  validateProduct(db, input);
  const product: Product = {
    ...input,
    name: input.name.trim(),
    sku: input.sku.trim().toUpperCase(),
    id: uid("prd"),
    active: true,
    createdAt: at,
    updatedAt: at,
  };
  db.products.push(product);
  return product;
}

export function updateProduct(db: Database, id: string, input: ProductInput): Product {
  const product = db.products.find((p) => p.id === id);
  if (!product) throw new ApiError("Product not found.");
  validateProduct(db, input, id);
  Object.assign(product, input, { name: input.name.trim(), sku: input.sku.trim().toUpperCase(), updatedAt: new Date().toISOString() });
  return product;
}

export function setProductActive(db: Database, id: string, active: boolean): Product {
  const product = db.products.find((p) => p.id === id);
  if (!product) throw new ApiError("Product not found.");
  product.active = active;
  product.updatedAt = new Date().toISOString();
  return product;
}

function validateVendor(db: Database, input: VendorInput, id?: string) {
  requireText(input.name, "Vendor name");
  requireText(input.contactPerson, "Contact person");
  requireText(input.phone, "Phone number");
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ApiError("Enter a valid vendor email address.");
  if (db.vendors.some((v) => v.name.trim().toLowerCase() === input.name.trim().toLowerCase() && v.id !== id))
    throw new ApiError("A vendor with this name already exists.");
}

export function createVendor(db: Database, input: VendorInput, at = new Date().toISOString()): Vendor {
  validateVendor(db, input);
  const vendor: Vendor = { ...input, name: input.name.trim(), id: uid("vnd"), createdAt: at, updatedAt: at };
  db.vendors.push(vendor);
  return vendor;
}

export function updateVendor(db: Database, id: string, input: VendorInput): Vendor {
  const vendor = db.vendors.find((v) => v.id === id);
  if (!vendor) throw new ApiError("Vendor not found.");
  validateVendor(db, input, id);
  Object.assign(vendor, input, { name: input.name.trim(), updatedAt: new Date().toISOString() });
  return vendor;
}

function record(
  db: Database,
  type: TransactionType,
  roll: Roll,
  before: number,
  after: number,
  reference: string,
  details: string,
  performedBy: Actor,
  at: string,
): Transaction {
  const tx: Transaction = {
    id: uid("txn"),
    type,
    productId: roll.productId,
    rollId: roll.id,
    length: round(after - before),
    lengthBefore: before,
    lengthAfter: after,
    reference,
    details,
    performedBy,
    createdAt: at,
  };
  db.transactions.push(tx);
  return tx;
}

/** Receiving stock creates one individual roll record (and one transaction) per physical roll. */
export function receiveStock(db: Database, input: ReceiveStockInput, at = new Date().toISOString()) {
  const product = db.products.find((p) => p.id === input.productId);
  if (!product) throw new ApiError("Select a product to receive.");
  if (!product.active) throw new ApiError("This product is deactivated and cannot receive stock.");
  const vendor = db.vendors.find((v) => v.id === input.vendorId);
  if (!vendor) throw new ApiError("Select the vendor who supplied this stock.");
  if (!Number.isInteger(input.rollCount) || input.rollCount < 1 || input.rollCount > 500)
    throw new ApiError("Number of rolls must be a whole number between 1 and 500.");
  requirePositive(input.lengthPerRoll, "Length per roll");
  if (!(input.pricePerRoll >= 0)) throw new ApiError("Purchase price cannot be negative.");
  requireText(input.referenceNumber, "Reference number");
  requireText(input.purchaseDate, "Purchase date");

  const purchase: Purchase = {
    id: uid("pur"),
    productId: product.id,
    vendorId: vendor.id,
    rollCount: input.rollCount,
    lengthPerRoll: input.lengthPerRoll,
    pricePerRoll: input.pricePerRoll,
    purchaseOrder: input.purchaseOrder.trim(),
    invoiceNumber: input.invoiceNumber.trim(),
    purchaseDate: input.purchaseDate,
    referenceNumber: input.referenceNumber.trim(),
    notes: input.notes.trim(),
    rollIds: [],
    createdAt: at,
  };
  const created: Roll[] = [];
  for (let i = 0; i < input.rollCount; i++) {
    db.rollSequence += 1;
    const roll: Roll = {
      id: `RL-${rollCode(product.sku)}-${String(db.rollSequence).padStart(5, "0")}`,
      productId: product.id,
      vendorId: vendor.id,
      purchaseId: purchase.id,
      originalLength: input.lengthPerRoll,
      remainingLength: input.lengthPerRoll,
      costPerRoll: input.pricePerRoll,
      status: "available",
      receivedAt: at,
      updatedAt: at,
    };
    db.rolls.push(roll);
    created.push(roll);
    purchase.rollIds.push(roll.id);
    record(db, "received", roll, 0, roll.originalLength, purchase.referenceNumber, `Received from ${vendor.name}`, input.performedBy, at);
  }
  db.purchases.push(purchase);
  return { purchase, rolls: created };
}

/** Cutting always updates the existing roll; it never creates a new one. */
export function cutRoll(
  db: Database,
  rollId: string,
  input: { length: number; reference: string; notes: string; performedBy: Actor },
  at = new Date().toISOString(),
) {
  const roll = db.rolls.find((r) => r.id === rollId);
  if (!roll) throw new ApiError("Roll not found.");
  if (!isAvailable(roll)) throw new ApiError(`Roll ${roll.id} is ${roll.status} and cannot be cut.`);
  requirePositive(input.length, "Cutting length");
  const length = round(input.length);
  if (length > roll.remainingLength)
    throw new ApiError(`Cutting length exceeds the ${roll.remainingLength} m available on ${roll.id}.`);
  const before = roll.remainingLength;
  roll.remainingLength = round(before - length);
  roll.status = roll.remainingLength === 0 ? "depleted" : "in-use";
  roll.updatedAt = at;
  const tx = record(db, "consumed", roll, before, roll.remainingLength, input.reference.trim(), input.notes.trim() || "Tape cut issued", input.performedBy, at);
  return { roll, transaction: tx };
}

/** Damaged rolls are excluded from all available-stock calculations. */
export function markRollDamaged(db: Database, rollId: string, input: { reason: string; performedBy: Actor }, at = new Date().toISOString()) {
  const roll = db.rolls.find((r) => r.id === rollId);
  if (!roll) throw new ApiError("Roll not found.");
  if (roll.status === "damaged") throw new ApiError("This roll is already marked as damaged.");
  if (roll.status === "depleted") throw new ApiError("A fully consumed roll cannot be marked as damaged.");
  requireText(input.reason, "Damage reason");
  const before = roll.remainingLength;
  roll.status = "damaged";
  roll.updatedAt = at;
  const tx = record(db, "damaged", roll, before, 0, "", input.reason.trim(), input.performedBy, at);
  return { roll, transaction: tx };
}

export function adjustRoll(
  db: Database,
  rollId: string,
  input: { remainingLength: number; reason: string; performedBy: Actor },
  at = new Date().toISOString(),
) {
  const roll = db.rolls.find((r) => r.id === rollId);
  if (!roll) throw new ApiError("Roll not found.");
  if (roll.status === "damaged") throw new ApiError("Damaged rolls cannot be adjusted.");
  const next = round(input.remainingLength);
  if (!Number.isFinite(next) || next < 0) throw new ApiError("Remaining length cannot be negative.");
  if (next > roll.originalLength) throw new ApiError(`Remaining length cannot exceed the original ${roll.originalLength} m.`);
  if (next === roll.remainingLength) throw new ApiError("The new length is the same as the current length.");
  requireText(input.reason, "Adjustment reason");
  const before = roll.remainingLength;
  roll.remainingLength = next;
  roll.status = next === 0 ? "depleted" : next === roll.originalLength ? "available" : "in-use";
  roll.updatedAt = at;
  const tx = record(db, "adjustment", roll, before, next, "", input.reason.trim(), input.performedBy, at);
  return { roll, transaction: tx };
}

/* ------------------------------------------------------------------ */
/* Seed data — generated through the same rules used by the live API.  */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Enquiries                                                           */
/* ------------------------------------------------------------------ */

export const ENQUIRY_STATUSES: EnquiryStatus[] = ["new", "in-progress", "resolved"];

/** Saves a website enquiry and issues a unique, human-readable reference number. */
export function submitEnquiry(db: Database, input: EnquiryInput, at = new Date().toISOString()): Enquiry {
  if (!input.name || input.name.trim().length < 2) throw new ApiError("Please enter your name.");
  if (!/^\S+@\S+\.\S+$/.test((input.email || "").trim())) throw new ApiError("Please enter a valid email address.");
  if (input.phone && input.phone.trim() && !/^[+\d][\d\s-]{7,}$/.test(input.phone.trim())) throw new ApiError("Please enter a valid phone number.");
  if (!input.message || input.message.trim().length < 10) throw new ApiError("Please describe your requirement (at least 10 characters).");
  db.enquirySequence = (db.enquirySequence ?? db.enquiries.length) + 1;
  const d = new Date(at);
  const stamp = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}`;
  let reference = `ENQ-${stamp}-${String(db.enquirySequence).padStart(4, "0")}`;
  while (db.enquiries.some((e) => e.reference === reference)) {
    db.enquirySequence += 1;
    reference = `ENQ-${stamp}-${String(db.enquirySequence).padStart(4, "0")}`;
  }
  const enquiry: Enquiry = {
    id: uid("enq"),
    reference,
    name: input.name.trim(),
    email: input.email.trim(),
    phone: (input.phone || "").trim(),
    company: (input.company || "").trim(),
    message: input.message.trim(),
    status: "new",
    createdAt: at,
    updatedAt: at,
  };
  db.enquiries.push(enquiry);
  return enquiry;
}

export function updateEnquiryStatus(db: Database, id: string, status: EnquiryStatus): Enquiry {
  const enquiry = db.enquiries.find((e) => e.id === id);
  if (!enquiry) throw new ApiError("Enquiry not found.");
  if (!ENQUIRY_STATUSES.includes(status)) throw new ApiError("Select a valid enquiry status.");
  enquiry.status = status;
  enquiry.updatedAt = new Date().toISOString();
  return enquiry;
}

/** Upgrades enquiries saved before reference numbers and statuses existed (never discards them). */
export function normalizeEnquiries(db: Database) {
  let seq = db.enquirySequence ?? 0;
  db.enquiries = (db.enquiries ?? []).map((e) => {
    const raw = e as Partial<Enquiry> & { id: string; createdAt: string };
    if (raw.reference && raw.status) return e;
    seq += 1;
    const d = new Date(raw.createdAt);
    return {
      ...raw,
      reference: raw.reference ?? `ENQ-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}-${String(seq).padStart(4, "0")}`,
      status: raw.status ?? "new",
      updatedAt: raw.updatedAt ?? raw.createdAt,
      phone: raw.phone ?? "",
      company: raw.company ?? "",
    } as Enquiry;
  });
  db.enquirySequence = Math.max(seq, db.enquiries.length);
}

/* ------------------------------------------------------------------ */
/* Seed data (continued)                                               */
/* ------------------------------------------------------------------ */

export function createSeedDatabase(): Database {
  const db: Database = { version: 1, rollSequence: 0, products: [], vendors: [], rolls: [], purchases: [], transactions: [], enquiries: [] };
  let seed = 20250618;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const now = Date.now();
  const daysAgo = (d: number, hour = 10) => {
    const date = new Date(now - d * 86400000);
    date.setHours(hour, Math.floor(rand() * 60), 0, 0);
    return date.toISOString();
  };
  const start = daysAgo(190);

  const vendors = [
    { name: "Apex Industrial Supply", contactPerson: "Neha Sharma", email: "neha.sharma@apexindustrial.in", phone: "+91 98100 24118", address: "Plot 42, MIDC Bhosari, Pune 411026" },
    { name: "Metalink Supply Co.", contactPerson: "Karan Desai", email: "karan@metalinksupply.in", phone: "+91 98200 24218", address: "Unit 7, GIDC Vatva, Ahmedabad 382445" },
    { name: "Precision Materials Ltd.", contactPerson: "Priya Nair", email: "priya.nair@precisionmaterials.in", phone: "+91 98300 24318", address: "18 Industrial Estate, Peenya, Bengaluru 560058" },
    { name: "Unity Packaging Traders", contactPerson: "Imran Shaikh", email: "imran@unitypackaging.in", phone: "+91 98400 24418", address: "Shed 3, Sector 59, Faridabad 121004" },
  ].map((v) => createVendor(db, v, start));

  const base = { brand: "Motobond", manufacturer: "Motobond Industries" };
  const products = [
    { name: "Double-Sided Tissue Tape", sku: "MB-DST-24", category: "Double-Sided", tapeType: "Tissue carrier, acrylic adhesive", width: 24, thickness: 0.15, standardRollLength: 50, purchasePrice: 145, sellingPrice: 210, minStockLevel: 20, image: "double-sided" },
    { name: "Black PE Foam Tape", sku: "MB-FMB-12", category: "Foam", tapeType: "Closed-cell PE foam, double-coated", width: 12, thickness: 1, standardRollLength: 10, purchasePrice: 120, sellingPrice: 175, minStockLevel: 30, image: "foam" },
    { name: "White PE Foam Tape", sku: "MB-FMW-18", category: "Foam", tapeType: "Closed-cell PE foam, double-coated", width: 18, thickness: 1.6, standardRollLength: 10, purchasePrice: 135, sellingPrice: 190, minStockLevel: 25, image: "foam" },
    { name: "PVC Insulation Tape", sku: "MB-PVC-18", category: "PVC", tapeType: "Flame-retardant PVC, rubber adhesive", width: 18, thickness: 0.13, standardRollLength: 20, purchasePrice: 28, sellingPrice: 45, minStockLevel: 60, image: "pvc" },
    { name: "Crystal Clear Packaging Tape", sku: "MB-CLR-48", category: "Transparent", tapeType: "BOPP film, acrylic adhesive", width: 48, thickness: 0.045, standardRollLength: 65, purchasePrice: 62, sellingPrice: 95, minStockLevel: 40, image: "transparent" },
    { name: "Aluminium Foil Tape", sku: "MB-ALU-50", category: "Aluminium Foil", tapeType: "Aluminium foil, acrylic adhesive, liner", width: 50, thickness: 0.08, standardRollLength: 45, purchasePrice: 310, sellingPrice: 450, minStockLevel: 15, image: "foil" },
    { name: "Crepe Masking Tape", sku: "MB-MSK-36", category: "Masking", tapeType: "Crepe paper, rubber adhesive", width: 36, thickness: 0.13, standardRollLength: 50, purchasePrice: 48, sellingPrice: 75, minStockLevel: 40, image: "masking" },
    { name: "Industrial Cloth Tape", sku: "MB-CLT-48", category: "Fabric", tapeType: "PE-coated cloth, rubber adhesive", width: 48, thickness: 0.28, standardRollLength: 25, purchasePrice: 165, sellingPrice: 240, minStockLevel: 20, image: "fabric" },
  ].map((p) => createProduct(db, { ...base, ...p } as ProductInput, start));

  // [productIndex, vendorIndex, rolls, daysAgo]
  const receipts: [number, number, number, number][] = [
    [0, 0, 18, 170], [0, 2, 26, 60], [1, 2, 30, 160], [1, 0, 34, 45], [2, 2, 26, 120], [2, 1, 26, 30],
    [3, 0, 40, 150], [3, 3, 40, 40], [4, 3, 40, 140], [4, 3, 30, 35], [5, 1, 10, 130],
    [5, 1, 6, 28], [6, 3, 35, 110], [6, 0, 25, 22], [7, 0, 14, 100], [7, 2, 26, 18],
  ];
  receipts
    .sort((a, b) => b[3] - a[3])
    .forEach(([pi, vi, count, d], i) => {
      const p = products[pi];
      receiveStock(
        db,
        {
          productId: p.id,
          vendorId: vendors[vi].id,
          rollCount: count,
          lengthPerRoll: p.standardRollLength,
          pricePerRoll: p.purchasePrice,
          purchaseOrder: `PO-25-${String(1101 + i)}`,
          invoiceNumber: `INV-${String(88400 + i * 7)}`,
          purchaseDate: daysAgo(d + 2).slice(0, 10),
          referenceNumber: `GRN-${String(5201 + i)}`,
          notes: "",
          performedBy: "Admin",
        },
        daysAgo(d, 11),
      );
    });

  const consumption = [0.35, 0.6, 0.45, 0.9, 0.3, 0.4, 0.55, 0.4];
  let job = 4100;
  for (let d = 165; d >= 0; d -= 1) {
    const cutsToday = 1 + Math.floor(rand() * 4);
    for (let c = 0; c < cutsToday; c++) {
      const pi = Math.floor(rand() * products.length);
      const p = products[pi];
      const at = daysAgo(d, 9 + Math.floor(rand() * 8));
      const candidates = db.rolls.filter((r) => r.productId === p.id && isAvailable(r) && r.receivedAt < at);
      if (!candidates.length) continue;
      // Operators finish partially used rolls first.
      candidates.sort((a, b) => a.remainingLength - b.remainingLength);
      const roll = candidates[0];
      const wanted = Math.max(1, Math.round(p.standardRollLength * consumption[pi] * (0.5 + rand())));
      const length = Math.min(wanted, roll.remainingLength);
      job += 1;
      cutRoll(db, roll.id, { length, reference: `JOB-${job}`, notes: "Issued to production line", performedBy: "Employee" }, at);
    }
  }

  const damage = db.rolls.filter((r) => isAvailable(r));
  markRollDamaged(db, damage[3].id, { reason: "Edge contamination found during inspection", performedBy: "Employee" }, daysAgo(12, 15));
  markRollDamaged(db, damage[40].id, { reason: "Crushed core during handling", performedBy: "Employee" }, daysAgo(4, 14));
  const adjust = db.rolls.find((r) => isAvailable(r) && r.remainingLength > 5 && r.remainingLength < r.originalLength);
  if (adjust) adjustRoll(db, adjust.id, { remainingLength: adjust.remainingLength - 2, reason: "Cycle count correction", performedBy: "Admin" }, daysAgo(2, 16));

  return db;
}
