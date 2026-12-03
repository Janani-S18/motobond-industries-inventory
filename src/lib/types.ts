export type Category =
  | "Double-Sided"
  | "Foam"
  | "PVC"
  | "Transparent"
  | "Aluminium Foil"
  | "Masking"
  | "Fabric";

export type ImageKey =
  | "double-sided"
  | "foam"
  | "pvc"
  | "transparent"
  | "foil"
  | "masking"
  | "fabric";

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: Category;
  tapeType: string;
  width: number; // mm
  thickness: number; // mm
  brand: string;
  manufacturer: string;
  standardRollLength: number; // metres
  purchasePrice: number; // per roll, INR
  sellingPrice: number; // per roll, INR
  minStockLevel: number; // rolls
  image: ImageKey;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProductInput = Omit<Product, "id" | "active" | "createdAt" | "updatedAt">;

export interface Vendor {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

export type VendorInput = Omit<Vendor, "id" | "createdAt" | "updatedAt">;

export type RollStatus = "available" | "in-use" | "depleted" | "damaged";

export interface Roll {
  id: string; // unique Roll ID, e.g. RL-DST-00012
  productId: string;
  vendorId: string;
  purchaseId: string;
  originalLength: number;
  remainingLength: number;
  costPerRoll: number;
  status: RollStatus;
  receivedAt: string;
  updatedAt: string;
}

export interface Purchase {
  id: string;
  productId: string;
  vendorId: string;
  rollCount: number;
  lengthPerRoll: number;
  pricePerRoll: number;
  purchaseOrder: string;
  invoiceNumber: string;
  purchaseDate: string;
  referenceNumber: string;
  notes: string;
  rollIds: string[];
  createdAt: string;
}

export interface ReceiveStockInput {
  productId: string;
  vendorId: string;
  rollCount: number;
  lengthPerRoll: number;
  pricePerRoll: number;
  purchaseOrder: string;
  invoiceNumber: string;
  purchaseDate: string;
  referenceNumber: string;
  notes: string;
  performedBy: Actor;
}

export type TransactionType = "received" | "consumed" | "damaged" | "adjustment";
export type Actor = "Employee" | "Admin";

export interface Transaction {
  id: string;
  type: TransactionType;
  productId: string;
  rollId: string;
  length: number; // signed metre change
  lengthBefore: number;
  lengthAfter: number;
  reference: string;
  details: string;
  performedBy: Actor;
  createdAt: string;
}

export type EnquiryStatus = "new" | "in-progress" | "resolved";

export interface Enquiry {
  id: string;
  reference: string; // e.g. ENQ-2506-0001
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
  status: EnquiryStatus;
  createdAt: string;
  updatedAt: string;
}

export type EnquiryInput = Pick<Enquiry, "name" | "email" | "phone" | "company" | "message">;

export interface Database {
  version: number;
  rollSequence: number;
  enquirySequence?: number;
  products: Product[];
  vendors: Vendor[];
  rolls: Roll[];
  purchases: Purchase[];
  transactions: Transaction[];
  enquiries: Enquiry[];
}

export type Snapshot = Omit<Database, "version" | "rollSequence" | "enquirySequence">;

export type StockStatus = "in-stock" | "low" | "critical" | "out" | "inactive";

export interface ProductStock {
  product: Product;
  availableRolls: number;
  availableMetres: number;
  damagedRolls: number;
  value: number;
  status: StockStatus;
}
