import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Enquiry, Product, Purchase, Roll, Transaction, Vendor } from "../src/models.js";

const serverDir = path.resolve(import.meta.dirname, "..");
const outFile = path.resolve(serverDir, "../database/actual-sample-data.json");

// Load server/.env using the same environment configuration as the backend server.
dotenv.config({ path: path.join(serverDir, ".env") });

const uri = process.env.MONGODB_URI?.trim();
const isDemoText = /^DEMO|\bDEMO\b/i;
const isDemoEntity = /demo|sample|test/i;

function serialize(docs) {
  return docs.map((d) => d.toJSON());
}

async function run() {
  if (!uri) {
    console.error("Error: MONGODB_URI is missing in server/.env. Aborting export.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  } catch (err) {
    console.error("Failed to connect to MongoDB. Please verify server/.env MONGODB_URI and ensure MongoDB is running.");
    console.error(`Reason: ${err instanceof Error ? err.message : "Unknown connection error"}`);
    process.exitCode = 1;
    return;
  }

  try {
    // 1. Products: strictly export DEMO-prefixed products only (no fallback to genuine records).
    const productDocs = await Product.find({ $or: [{ sku: isDemoText }, { name: isDemoText }] })
      .sort({ sku: 1 })
      .limit(12);
    if (productDocs.length === 0) {
      console.error("No clearly identified DEMO products found. Aborting safely without exporting genuine business records.");
      process.exitCode = 1;
      return;
    }
    const productIds = productDocs.map((p) => p._id);

    // 2. Purchases: strictly export DEMO-prefixed purchases linked to the demo products.
    let purchaseDocs = await Purchase.find({
      $and: [
        { productId: { $in: productIds } },
        { $or: [{ referenceNumber: isDemoText }, { purchaseOrder: isDemoText }, { invoiceNumber: isDemoText }] },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(12);
    if (purchaseDocs.length === 0) {
      console.error("No clearly identified DEMO purchases found for the demo products. Aborting safely without exporting genuine business records.");
      process.exitCode = 1;
      return;
    }

    // 3. Vendors: strictly export DEMO vendors only, preserving relationships with demo purchases.
    const candidateVendorIds = [...new Set(purchaseDocs.map((p) => String(p.vendorId)))];
    const vendorDocs = await Vendor.find({
      _id: { $in: candidateVendorIds },
      $or: [{ name: isDemoEntity }, { contactPerson: isDemoEntity }, { email: /demo|sample|test|example\./i }],
    }).sort({ name: 1 });
    if (vendorDocs.length === 0) {
      console.error("No clearly identified DEMO vendors found for the demo purchases. Aborting safely without exporting genuine supplier records.");
      process.exitCode = 1;
      return;
    }

    const demoVendorIds = new Set(vendorDocs.map((v) => String(v._id)));
    purchaseDocs = purchaseDocs.filter((p) => demoVendorIds.has(String(p.vendorId)));
    const purchaseIds = purchaseDocs.map((p) => p._id);

    // 4. Rolls: strictly export rolls linked to the exported demo products, vendors, and purchases.
    const rollDocs = await Roll.find({
      purchaseId: { $in: purchaseIds },
      productId: { $in: productIds },
      vendorId: { $in: [...demoVendorIds] },
    })
      .sort({ receivedAt: -1 })
      .limit(24);
    const rollIds = rollDocs.map((r) => r._id);

    // 5. Transactions: export transactions tied directly to the exported demo rolls.
    const transactionDocs = rollIds.length > 0
      ? await Transaction.find({ rollId: { $in: rollIds }, productId: { $in: productIds } })
          .sort({ createdAt: -1 })
          .limit(40)
      : [];

    // 6. Enquiries: ONLY export records clearly marked as demo/test/sample.
    const enquiryDocs = await Enquiry.find({
      $or: [
        { name: isDemoEntity },
        { company: isDemoEntity },
        { email: /demo|sample|test|example\./i },
        { message: isDemoEntity },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(10);

    const payload = {
      _meta: {
        label: "SAMPLE / DEMO DATA EXPORT",
        isDemoData: true,
        source: "Motobond Industries MongoDB (read-only DEMO-only export)",
        exportedAt: new Date().toISOString(),
        counts: {
          products: productDocs.length,
          vendors: vendorDocs.length,
          purchases: purchaseDocs.length,
          rolls: rollDocs.length,
          transactions: transactionDocs.length,
          enquiries: enquiryDocs.length,
        },
        note: "Contains only clearly identified DEMO records. No credentials, environment variables, or genuine business/customer data included.",
      },
      products: serialize(productDocs),
      vendors: serialize(vendorDocs),
      purchases: serialize(purchaseDocs),
      rolls: serialize(rollDocs),
      transactions: serialize(transactionDocs),
      enquiries: serialize(enquiryDocs),
    };

    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await fs.writeFile(outFile, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

    console.log("Demo sample data exported successfully to database/actual-sample-data.json");
    console.log("Exported counts:", payload._meta.counts);
  } finally {
    await mongoose.disconnect();
  }
}

run();
