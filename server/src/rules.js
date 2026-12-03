import mongoose from "mongoose";
import { CATEGORIES, Counter, ENQUIRY_STATUSES, Enquiry, Product, Purchase, Roll, Transaction, Vendor } from "./models.js";

/** An error whose message is safe to show to users. */
export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const round = (n) => Math.round(n * 100) / 100;
const text = (v) => (typeof v === "string" ? v.trim() : "");
const num = (v) => (typeof v === "number" ? v : Number(v));

function requireText(value, label) {
  if (!text(value)) throw new ApiError(`${label} is required.`);
}
function requirePositive(value, label) {
  if (!Number.isFinite(num(value)) || num(value) <= 0) throw new ApiError(`${label} must be greater than zero.`);
}
function objectId(id, label) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(`${label} not found.`, 404);
  return id;
}

async function nextSequence(name, by = 1) {
  const c = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: by } }, { new: true, upsert: true });
  return c.seq;
}

function rollCode(sku) {
  const parts = String(sku).split("-").filter(Boolean);
  return (parts[1] || parts[0] || "TAPE").toUpperCase().slice(0, 4);
}

/* --------------------------------- Products -------------------------------- */

const IMAGE_FOR = {
  "Double-Sided": "double-sided",
  Foam: "foam",
  PVC: "pvc",
  Transparent: "transparent",
  "Aluminium Foil": "foil",
  Masking: "masking",
  Fabric: "fabric",
};

function productInput(body) {
  const input = {
    name: text(body.name),
    sku: text(body.sku).toUpperCase(),
    category: body.category,
    tapeType: text(body.tapeType),
    width: num(body.width),
    thickness: num(body.thickness),
    brand: text(body.brand),
    manufacturer: text(body.manufacturer),
    standardRollLength: num(body.standardRollLength),
    purchasePrice: num(body.purchasePrice),
    sellingPrice: num(body.sellingPrice),
    minStockLevel: num(body.minStockLevel),
  };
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
  if (!Number.isInteger(input.minStockLevel) || input.minStockLevel < 0) throw new ApiError("Minimum stock level must be a whole number of rolls.");
  input.image = IMAGE_FOR[input.category];
  return input;
}

async function assertUniqueSku(sku, id) {
  const clash = await Product.findOne({ sku, ...(id ? { _id: { $ne: id } } : {}) }).lean();
  if (clash) throw new ApiError(`SKU ${sku} is already assigned to another product.`, 409);
}

export async function createProduct(body) {
  const input = productInput(body);
  await assertUniqueSku(input.sku);
  return Product.create(input);
}

export async function updateProduct(id, body) {
  objectId(id, "Product");
  const input = productInput(body);
  await assertUniqueSku(input.sku, id);
  const product = await Product.findByIdAndUpdate(id, input, { new: true, runValidators: true });
  if (!product) throw new ApiError("Product not found.", 404);
  return product;
}

export async function setProductActive(id, active) {
  objectId(id, "Product");
  const product = await Product.findByIdAndUpdate(id, { active: !!active }, { new: true });
  if (!product) throw new ApiError("Product not found.", 404);
  return product;
}

/* ---------------------------------- Vendors -------------------------------- */

function vendorInput(body) {
  const input = { name: text(body.name), contactPerson: text(body.contactPerson), email: text(body.email), phone: text(body.phone), address: text(body.address) };
  requireText(input.name, "Vendor name");
  requireText(input.contactPerson, "Contact person");
  requireText(input.phone, "Phone number");
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ApiError("Enter a valid vendor email address.");
  return input;
}

async function assertUniqueVendor(name, id) {
  const clash = await Vendor.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), ...(id ? { _id: { $ne: id } } : {}) }).lean();
  if (clash) throw new ApiError("A vendor with this name already exists.", 409);
}

export async function createVendor(body) {
  const input = vendorInput(body);
  await assertUniqueVendor(input.name);
  return Vendor.create(input);
}

export async function updateVendor(id, body) {
  objectId(id, "Vendor");
  const input = vendorInput(body);
  await assertUniqueVendor(input.name, id);
  const vendor = await Vendor.findByIdAndUpdate(id, input, { new: true, runValidators: true });
  if (!vendor) throw new ApiError("Vendor not found.", 404);
  return vendor;
}

/* ----------------------------------- Stock --------------------------------- */

/** Receiving stock creates one roll document and one "received" transaction per physical roll. */
export async function receiveStock(body, at = new Date()) {
  objectId(body.productId, "Product");
  const product = await Product.findById(body.productId);
  if (!product) throw new ApiError("Select a product to receive.");
  if (!product.active) throw new ApiError("This product is deactivated and cannot receive stock.");
  if (!mongoose.isValidObjectId(body.vendorId)) throw new ApiError("Select the vendor who supplied this stock.");
  const vendor = await Vendor.findById(body.vendorId);
  if (!vendor) throw new ApiError("Select the vendor who supplied this stock.");
  const rollCount = num(body.rollCount);
  if (!Number.isInteger(rollCount) || rollCount < 1 || rollCount > 500) throw new ApiError("Number of rolls must be a whole number between 1 and 500.");
  const lengthPerRoll = num(body.lengthPerRoll);
  requirePositive(lengthPerRoll, "Length per roll");
  const pricePerRoll = num(body.pricePerRoll);
  if (!(pricePerRoll >= 0)) throw new ApiError("Purchase price cannot be negative.");
  requireText(body.referenceNumber, "Reference number");
  requireText(body.purchaseDate, "Purchase date");
  const performedBy = body.performedBy === "Admin" ? "Admin" : "Employee";

  const last = await nextSequence("roll", rollCount);
  const first = last - rollCount + 1;
  const purchaseId = new mongoose.Types.ObjectId();
  const code = rollCode(product.sku);
  const rolls = Array.from({ length: rollCount }, (_, i) => ({
    _id: `RL-${code}-${String(first + i).padStart(5, "0")}`,
    productId: product._id,
    vendorId: vendor._id,
    purchaseId,
    originalLength: lengthPerRoll,
    remainingLength: lengthPerRoll,
    costPerRoll: pricePerRoll,
    status: "available",
    receivedAt: at,
    updatedAt: at,
  }));
  const purchase = await Purchase.create({
    _id: purchaseId,
    productId: product._id,
    vendorId: vendor._id,
    rollCount,
    lengthPerRoll,
    pricePerRoll,
    purchaseOrder: text(body.purchaseOrder),
    invoiceNumber: text(body.invoiceNumber),
    purchaseDate: text(body.purchaseDate),
    referenceNumber: text(body.referenceNumber),
    notes: text(body.notes),
    rollIds: rolls.map((r) => r._id),
    createdAt: at,
  });
  const created = await Roll.insertMany(rolls);
  await Transaction.insertMany(
    rolls.map((r) => ({
      type: "received",
      productId: product._id,
      rollId: r._id,
      length: lengthPerRoll,
      lengthBefore: 0,
      lengthAfter: lengthPerRoll,
      reference: purchase.referenceNumber,
      details: `Received from ${vendor.name}`,
      performedBy,
      createdAt: at,
    })),
  );
  return { purchase, rolls: created };
}

/**
 * Cutting updates the same roll document. The update is atomic and conditional, so a cut can
 * never exceed the remaining length even if two people cut the same roll at the same time.
 */
export async function cutRoll(rollId, body, at = new Date()) {
  const length = round(num(body.length));
  requirePositive(length, "Cutting length");
  const before = await Roll.findOneAndUpdate(
    { _id: rollId, status: { $in: ["available", "in-use"] }, remainingLength: { $gte: length } },
    [
      {
        $set: {
          remainingLength: { $round: [{ $subtract: ["$remainingLength", length] }, 2] },
          status: { $cond: [{ $lte: [{ $subtract: ["$remainingLength", length] }, 0] }, "depleted", "in-use"] },
          updatedAt: at,
        },
      },
    ],
    { new: false },
  );
  if (!before) {
    const roll = await Roll.findById(rollId).lean();
    if (!roll) throw new ApiError("Roll not found.", 404);
    if (roll.status === "damaged" || roll.status === "depleted") throw new ApiError(`Roll ${roll._id} is ${roll.status} and cannot be cut.`);
    throw new ApiError(`Cutting length exceeds the ${roll.remainingLength} m available on ${roll._id}.`);
  }
  const roll = await Roll.findById(rollId);
  const transaction = await Transaction.create({
    type: "consumed",
    productId: roll.productId,
    rollId: roll._id,
    length: round(roll.remainingLength - before.remainingLength),
    lengthBefore: before.remainingLength,
    lengthAfter: roll.remainingLength,
    reference: text(body.reference),
    details: text(body.notes) || "Tape cut issued",
    performedBy: body.performedBy === "Admin" ? "Admin" : "Employee",
    createdAt: at,
  });
  return { roll, transaction };
}

/** Damaged rolls are excluded from available stock. */
export async function markRollDamaged(rollId, body, at = new Date()) {
  requireText(body.reason, "Damage reason");
  const before = await Roll.findOneAndUpdate({ _id: rollId, status: { $in: ["available", "in-use"] } }, { status: "damaged", updatedAt: at }, { new: false });
  if (!before) {
    const roll = await Roll.findById(rollId).lean();
    if (!roll) throw new ApiError("Roll not found.", 404);
    throw new ApiError(roll.status === "damaged" ? "This roll is already marked as damaged." : "A fully consumed roll cannot be marked as damaged.");
  }
  const roll = await Roll.findById(rollId);
  const transaction = await Transaction.create({
    type: "damaged",
    productId: roll.productId,
    rollId: roll._id,
    length: -before.remainingLength,
    lengthBefore: before.remainingLength,
    lengthAfter: 0,
    reference: "",
    details: text(body.reason),
    performedBy: body.performedBy === "Admin" ? "Admin" : "Employee",
    createdAt: at,
  });
  return { roll, transaction };
}

export async function adjustRoll(rollId, body, at = new Date()) {
  const roll = await Roll.findById(rollId);
  if (!roll) throw new ApiError("Roll not found.", 404);
  if (roll.status === "damaged") throw new ApiError("Damaged rolls cannot be adjusted.");
  const next = round(num(body.remainingLength));
  if (!Number.isFinite(next) || next < 0) throw new ApiError("Remaining length cannot be negative.");
  if (next > roll.originalLength) throw new ApiError(`Remaining length cannot exceed the original ${roll.originalLength} m.`);
  if (next === roll.remainingLength) throw new ApiError("The new length is the same as the current length.");
  requireText(body.reason, "Adjustment reason");
  const before = roll.remainingLength;
  roll.remainingLength = next;
  roll.status = next === 0 ? "depleted" : next === roll.originalLength ? "available" : "in-use";
  roll.updatedAt = at;
  await roll.save();
  const transaction = await Transaction.create({
    type: "adjustment",
    productId: roll.productId,
    rollId: roll._id,
    length: round(next - before),
    lengthBefore: before,
    lengthAfter: next,
    reference: "",
    details: text(body.reason),
    performedBy: body.performedBy === "Admin" ? "Admin" : "Employee",
    createdAt: at,
  });
  return { roll, transaction };
}

/* --------------------------------- Enquiries ------------------------------- */

export async function submitEnquiry(body, at = new Date()) {
  const input = { name: text(body.name), email: text(body.email), phone: text(body.phone), company: text(body.company), message: text(body.message) };
  if (input.name.length < 2) throw new ApiError("Please enter your name.");
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ApiError("Please enter a valid email address.");
  if (input.phone && !/^[+\d][\d\s-]{7,}$/.test(input.phone)) throw new ApiError("Please enter a valid phone number.");
  if (input.message.length < 10) throw new ApiError("Please describe your requirement (at least 10 characters).");
  const seq = await nextSequence("enquiry");
  const stamp = `${String(at.getFullYear()).slice(2)}${String(at.getMonth() + 1).padStart(2, "0")}`;
  return Enquiry.create({ ...input, reference: `ENQ-${stamp}-${String(seq).padStart(4, "0")}`, status: "new" });
}

export async function updateEnquiryStatus(id, status) {
  objectId(id, "Enquiry");
  if (!ENQUIRY_STATUSES.includes(status)) throw new ApiError("Select a valid enquiry status.");
  const enquiry = await Enquiry.findByIdAndUpdate(id, { status }, { new: true });
  if (!enquiry) throw new ApiError("Enquiry not found.", 404);
  return enquiry;
}
