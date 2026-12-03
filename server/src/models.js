import mongoose from "mongoose";

const { Schema, model } = mongoose;

/** Serialise documents with `id` instead of `_id`, matching the frontend types. */
const toJSON = {
  virtuals: false,
  versionKey: false,
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

export const CATEGORIES = ["Double-Sided", "Foam", "PVC", "Transparent", "Aluminium Foil", "Masking", "Fabric"];
export const IMAGE_KEYS = ["double-sided", "foam", "pvc", "transparent", "foil", "masking", "fabric"];
export const ROLL_STATUSES = ["available", "in-use", "depleted", "damaged"];
export const TRANSACTION_TYPES = ["received", "consumed", "damaged", "adjustment"];
export const ENQUIRY_STATUSES = ["new", "in-progress", "resolved"];
const ACTORS = ["Employee", "Admin"];

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true, uppercase: true, unique: true },
    category: { type: String, required: true, enum: CATEGORIES },
    tapeType: { type: String, required: true, trim: true },
    width: { type: Number, required: true, min: 0.001 },
    thickness: { type: Number, required: true, min: 0.001 },
    brand: { type: String, required: true, trim: true },
    manufacturer: { type: String, required: true, trim: true },
    standardRollLength: { type: Number, required: true, min: 0.001 },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    minStockLevel: { type: Number, required: true, min: 0 },
    image: { type: String, enum: IMAGE_KEYS, required: true },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, toJSON },
);
productSchema.index({ name: "text", sku: "text" });
productSchema.index({ category: 1 });

const vendorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    contactPerson: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, default: "", trim: true },
  },
  { timestamps: true, toJSON },
);

/** One document per physical roll; `_id` is the human-readable unique Roll ID. */
const rollSchema = new Schema(
  {
    _id: { type: String },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true, index: true },
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", required: true },
    originalLength: { type: Number, required: true, min: 0.001 },
    remainingLength: { type: Number, required: true, min: 0 },
    costPerRoll: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ROLL_STATUSES, default: "available", index: true },
    receivedAt: { type: Date, required: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { toJSON },
);

const purchaseSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true, index: true },
    rollCount: { type: Number, required: true, min: 1 },
    lengthPerRoll: { type: Number, required: true, min: 0.001 },
    pricePerRoll: { type: Number, required: true, min: 0 },
    purchaseOrder: { type: String, default: "" },
    invoiceNumber: { type: String, default: "" },
    purchaseDate: { type: String, required: true },
    referenceNumber: { type: String, required: true },
    notes: { type: String, default: "" },
    rollIds: [{ type: String }],
    createdAt: { type: Date, default: Date.now },
  },
  { toJSON },
);

const transactionSchema = new Schema(
  {
    type: { type: String, enum: TRANSACTION_TYPES, required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    rollId: { type: String, required: true, index: true },
    length: { type: Number, required: true },
    lengthBefore: { type: Number, required: true },
    lengthAfter: { type: Number, required: true },
    reference: { type: String, default: "" },
    details: { type: String, default: "" },
    performedBy: { type: String, enum: ACTORS, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { toJSON },
);
transactionSchema.index({ createdAt: -1 });

const enquirySchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    company: { type: String, default: "", trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ENQUIRY_STATUSES, default: "new", index: true },
  },
  { timestamps: true, toJSON },
);

/** Atomic sequences for Roll IDs and enquiry reference numbers. */
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });

export const Product = model("Product", productSchema);
export const Vendor = model("Vendor", vendorSchema);
export const Roll = model("Roll", rollSchema);
export const Purchase = model("Purchase", purchaseSchema);
export const Transaction = model("Transaction", transactionSchema);
export const Enquiry = model("Enquiry", enquirySchema);
export const Counter = model("Counter", counterSchema);
