import "dotenv/config";
import mongoose from "mongoose";
import { Counter, Enquiry, Product, Purchase, Roll, Transaction, Vendor } from "./models.js";
import { createProduct, createVendor, cutRoll, markRollDamaged, receiveStock } from "./rules.js";

/**
 * Seeds a realistic Motobond Industries catalogue (200+ tape products) with stock receipts and
 * cuts generated through the same business rules the API uses. Enquiries are never seeded.
 * Usage: npm run seed            (refuses to run if products already exist)
 *        npm run seed -- --reset (clears inventory collections first)
 */

export function catalogue() {
  const items = [];
  const add = (p) => items.push({ brand: "Motobond", manufacturer: "Motobond Industries", ...p });
  const pad = (n) => String(n).replace(".", "");
  const COLOUR = { Blue: "BLU", Red: "RED", Black: "BLK", Yellow: "YEL", Green: "GRN", White: "WHT", Grey: "GRY", "Yellow-Black": "YBK" };

  for (const [w, len] of [[6, 50], [9, 50], [12, 50], [18, 50], [24, 50], [36, 50], [48, 50]])
    add({ name: `Double-Sided Tissue Tape ${w} mm`, sku: `MB-DST-${w}`, category: "Double-Sided", tapeType: "Tissue carrier, acrylic adhesive", width: w, thickness: 0.15, standardRollLength: len, purchasePrice: 4 * w + 50, sellingPrice: 6 * w + 75, minStockLevel: 20 });
  for (const w of [6, 9, 12, 18, 24, 36, 48])
    add({ name: `Double-Sided Polyester Film Tape ${w} mm`, sku: `MB-DPF-${w}`, category: "Double-Sided", tapeType: "Polyester film carrier, acrylic adhesive", width: w, thickness: 0.1, standardRollLength: 50, purchasePrice: 5 * w + 60, sellingPrice: 7 * w + 90, minStockLevel: 15 });
  for (const w of [6, 9, 12, 18, 24, 36, 48])
    add({ name: `Acrylic Transfer Tape ${w} mm`, sku: `MB-ATT-${w}`, category: "Double-Sided", tapeType: "Carrier-free acrylic transfer adhesive", width: w, thickness: 0.13, standardRollLength: 33, purchasePrice: 6 * w + 70, sellingPrice: 9 * w + 100, minStockLevel: 12 });
  for (const colour of ["Black", "White"])
    for (const t of [0.8, 1.1, 1.6, 3])
      for (const w of [6, 9, 12, 18, 24])
        add({ name: `${colour} PE Foam Tape ${w} mm × ${t} mm`, sku: `MB-F${colour[0]}-${w}-${pad(t)}`, category: "Foam", tapeType: "Closed-cell PE foam, double-coated", width: w, thickness: t, standardRollLength: t >= 3 ? 5 : 10, purchasePrice: Math.round(3 * w + 40 * t + 40), sellingPrice: Math.round(4.5 * w + 60 * t + 60), minStockLevel: 15 });
  for (const colour of ["Blue", "Red", "Black", "Yellow", "Green", "White", "Grey"])
    for (const w of [12, 18, 19, 25])
      add({ name: `${colour} PVC Insulation Tape ${w} mm`, sku: `MB-PVC-${COLOUR[colour]}-${w}`, category: "PVC", tapeType: "Flame-retardant PVC, rubber adhesive", width: w, thickness: 0.13, standardRollLength: 20, purchasePrice: w + 10, sellingPrice: Math.round(w * 1.6 + 16), minStockLevel: 25 });
  for (const colour of ["Yellow", "Red", "Green", "Blue", "White", "Black", "Yellow-Black"])
    for (const w of [48, 50, 75, 100])
      add({ name: `${colour} PVC Floor Marking Tape ${w} mm`, sku: `MB-FMT-${COLOUR[colour]}-${w}`, category: "PVC", tapeType: "Abrasion-resistant PVC, rubber adhesive", width: w, thickness: 0.15, standardRollLength: 33, purchasePrice: 2 * w + 40, sellingPrice: 3 * w + 60, minStockLevel: 20 });
  for (const t of [0.04, 0.045, 0.05])
    for (const w of [12, 18, 24, 36, 48, 60, 72])
      add({ name: `Crystal Clear BOPP Tape ${w} mm × ${t * 1000} µm`, sku: `MB-CLR-${w}-${t * 1000}`, category: "Transparent", tapeType: "BOPP film, acrylic adhesive", width: w, thickness: t, standardRollLength: 65, purchasePrice: Math.round(w * 1.1 + 8), sellingPrice: Math.round(w * 1.7 + 12), minStockLevel: 20 });
  for (const t of [0.03, 0.05, 0.08])
    for (const w of [25, 38, 50, 75, 100])
      add({ name: `Aluminium Foil Tape ${w} mm × ${t * 1000} µm`, sku: `MB-ALU-${w}-${t * 1000}`, category: "Aluminium Foil", tapeType: "Aluminium foil, acrylic adhesive, liner", width: w, thickness: t, standardRollLength: 45, purchasePrice: Math.round(w * 5 + t * 1000), sellingPrice: Math.round(w * 7.5 + t * 1500), minStockLevel: 15 });
  for (const grade of ["General Purpose", "High-Temperature", "Fine-Line"])
    for (const w of [12, 18, 24, 36, 48, 72])
      add({ name: `${grade} Masking Tape ${w} mm`, sku: `MB-MSK-${grade.slice(0, 2).toUpperCase()}-${w}`, category: "Masking", tapeType: grade === "High-Temperature" ? "Crepe paper, rubber adhesive, 120 °C" : grade === "Fine-Line" ? "Washi paper, acrylic adhesive" : "Crepe paper, rubber adhesive", width: w, thickness: 0.13, standardRollLength: 50, purchasePrice: Math.round(w * 1.2 + (grade === "General Purpose" ? 4 : 20)), sellingPrice: Math.round(w * 1.9 + (grade === "General Purpose" ? 8 : 32)), minStockLevel: 20 });
  for (const colour of ["Grey", "Black", "White", "Red", "Blue", "Green"])
    for (const w of [25, 38, 48, 50, 72])
      add({ name: `${colour} Industrial Cloth Tape ${w} mm`, sku: `MB-CLT-${COLOUR[colour]}-${w}`, category: "Fabric", tapeType: "PE-coated cloth, rubber adhesive", width: w, thickness: 0.28, standardRollLength: 25, purchasePrice: Math.round(w * 3.2 + 10), sellingPrice: Math.round(w * 4.8 + 16), minStockLevel: 20 });
  return items;
}

const VENDORS = [
  { name: "Apex Industrial Supply", contactPerson: "Neha Sharma", email: "neha.sharma@apexindustrial.in", phone: "+91 98100 24118", address: "Plot 42, MIDC Bhosari, Pune 411026" },
  { name: "Metalink Supply Co.", contactPerson: "Karan Desai", email: "karan@metalinksupply.in", phone: "+91 98200 24218", address: "Unit 7, GIDC Vatva, Ahmedabad 382445" },
  { name: "Precision Materials Ltd.", contactPerson: "Priya Nair", email: "priya.nair@precisionmaterials.in", phone: "+91 98300 24318", address: "18 Industrial Estate, Peenya, Bengaluru 560058" },
  { name: "Unity Packaging Traders", contactPerson: "Imran Shaikh", email: "imran@unitypackaging.in", phone: "+91 98400 24418", address: "Shed 3, Sector 59, Faridabad 121004" },
];

export async function seed({ reset = false, log = console.log } = {}) {
  if (reset) await Promise.all([Product, Vendor, Roll, Purchase, Transaction, Counter].map((m) => m.deleteMany({})));
  else if (await Product.estimatedDocumentCount()) throw new Error("Products already exist. Re-run with --reset to replace inventory data.");

  let s = 20250618;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const daysAgo = (d) => new Date(Date.now() - d * 86400000 - Math.floor(rand() * 8) * 3600000);

  const vendors = [];
  for (const v of VENDORS) vendors.push(await createVendor(v));
  const products = [];
  for (const p of catalogue()) products.push(await createProduct(p));
  log(`Created ${vendors.length} vendors and ${products.length} products.`);

  let po = 1100;
  for (const p of products) {
    // Most products are well stocked; a handful sit below their minimum level.
    const target = rand() < 0.08 ? Math.max(1, Math.floor(p.minStockLevel * 0.5)) : Math.ceil(p.minStockLevel * (1.1 + rand() * 0.8));
    const receipts = rand() < 0.5 ? 2 : 1;
    for (let r = 0; r < receipts; r++) {
      const count = Math.max(1, Math.round(target / receipts));
      const d = 160 - r * 70 - Math.floor(rand() * 40);
      po += 1;
      await receiveStock(
        { productId: p.id, vendorId: vendors[Math.floor(rand() * vendors.length)].id, rollCount: count, lengthPerRoll: p.standardRollLength, pricePerRoll: p.purchasePrice, purchaseOrder: `PO-25-${po}`, invoiceNumber: `INV-${88000 + po}`, purchaseDate: daysAgo(d + 2).toISOString().slice(0, 10), referenceNumber: `GRN-${5000 + po}`, notes: "", performedBy: "Admin" },
        daysAgo(d),
      );
    }
    // A few partial cuts per product so rolls show realistic remaining lengths.
    const rolls = await Roll.find({ productId: p.id }).sort({ receivedAt: 1 }).limit(3);
    for (const roll of rolls) {
      const length = Math.max(1, Math.round(roll.originalLength * (0.15 + rand() * 0.5)));
      await cutRoll(roll._id, { length, reference: `JOB-${4000 + Math.floor(rand() * 900)}`, notes: "Issued to production line", performedBy: "Employee" }, daysAgo(Math.floor(rand() * 60)));
    }
  }
  const sample = await Roll.find({ status: "available" }).limit(2);
  for (const r of sample) await markRollDamaged(r._id, { reason: "Edge contamination found during inspection", performedBy: "Employee" }, daysAgo(5));
  log(`Seeded ${await Roll.countDocuments()} rolls and ${await Transaction.countDocuments()} transactions. Enquiries: ${await Enquiry.countDocuments()} (never seeded).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/motobond");
  try {
    await Product.init();
    await seed({ reset: process.argv.includes("--reset") });
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
