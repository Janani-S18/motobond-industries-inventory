import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { catalogue } from "../src/seed.js";
import { Product, Roll, Transaction } from "../src/models.js";

// Requires a MongoDB instance: MONGODB_TEST_URI (default mongodb://127.0.0.1:27017/motobond_test)
const uri = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017/motobond_test";
let server;
let base;

const call = async (method, path, body) => {
  const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).init()));
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server?.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

let product;
let vendorA;
let vendorB;

test("catalogue supports 200+ products with unique SKUs", () => {
  const items = catalogue();
  assert.ok(items.length >= 200, `only ${items.length}`);
  assert.equal(new Set(items.map((p) => p.sku)).size, items.length);
});

test("products and vendors are created and validated", async () => {
  const p = await call("POST", "/products", { name: "Test Foil Tape", sku: "mb-tst-50", category: "Aluminium Foil", tapeType: "Foil", width: 50, thickness: 0.05, brand: "Motobond", manufacturer: "Motobond Industries", standardRollLength: 100, purchasePrice: 300, sellingPrice: 450, minStockLevel: 3 });
  assert.equal(p.status, 201);
  assert.equal(p.body.sku, "MB-TST-50");
  product = p.body;
  const dup = await call("POST", "/products", { ...p.body, name: "Dup" });
  assert.equal(dup.status, 409);
  const bad = await call("POST", "/products", { name: "" });
  assert.equal(bad.status, 400);
  vendorA = (await call("POST", "/vendors", { name: "Vendor A", contactPerson: "A", email: "a@example.com", phone: "+91 90000 00001" })).body;
  vendorB = (await call("POST", "/vendors", { name: "Vendor B", contactPerson: "B", email: "b@example.com", phone: "+91 90000 00002" })).body;
  assert.ok(vendorA.id && vendorB.id);
});

test("receiving stock creates individual roll records from multiple vendors", async () => {
  const base = { productId: product.id, lengthPerRoll: 100, pricePerRoll: 300, purchaseDate: "2025-06-01", referenceNumber: "GRN-1", purchaseOrder: "", invoiceNumber: "", notes: "", performedBy: "Employee" };
  const a = await call("POST", "/stock/receive", { ...base, vendorId: vendorA.id, rollCount: 2 });
  const b = await call("POST", "/stock/receive", { ...base, vendorId: vendorB.id, rollCount: 1, referenceNumber: "GRN-2" });
  assert.equal(a.status, 201);
  assert.equal(a.body.rolls.length, 2);
  assert.equal(b.body.rolls.length, 1);
  const ids = [...a.body.rolls, ...b.body.rolls].map((r) => r.id);
  assert.equal(new Set(ids).size, 3, "roll IDs are unique");
  assert.equal(await Roll.countDocuments({ productId: product.id }), 3);
  assert.equal(await Transaction.countDocuments({ type: "received" }), 3);
});

test("100 m roll cut by 35 m leaves 65 m on the same roll; over-cutting is rejected", async () => {
  const roll = await Roll.findOne({ productId: product.id }).sort({ _id: 1 });
  const before = await Roll.countDocuments();
  const cut = await call("POST", `/rolls/${roll._id}/cut`, { length: 35, reference: "JOB-1", notes: "", performedBy: "Employee" });
  assert.equal(cut.status, 200);
  assert.equal(cut.body.roll.id, roll._id);
  assert.equal(cut.body.roll.originalLength, 100);
  assert.equal(cut.body.roll.remainingLength, 65);
  assert.equal(cut.body.transaction.type, "consumed");
  assert.equal(await Roll.countDocuments(), before, "no new roll created");
  const over = await call("POST", `/rolls/${roll._id}/cut`, { length: 66, reference: "", notes: "", performedBy: "Employee" });
  assert.equal(over.status, 400);
  assert.equal((await Roll.findById(roll._id)).remainingLength, 65);
});

test("concurrent cuts can never exceed the available length", async () => {
  const roll = await Roll.findOne({ productId: product.id, remainingLength: 100 });
  const results = await Promise.all(Array.from({ length: 6 }, () => call("POST", `/rolls/${roll._id}/cut`, { length: 30, reference: "", notes: "", performedBy: "Employee" })));
  assert.equal(results.filter((r) => r.status === 200).length, 3);
  assert.equal((await Roll.findById(roll._id)).remainingLength, 10);
});

test("damaged rolls are excluded and adjustments are recorded", async () => {
  const roll = await Roll.findOne({ productId: product.id, remainingLength: 100 });
  const dmg = await call("POST", `/rolls/${roll._id}/damage`, { reason: "Crushed core", performedBy: "Admin" });
  assert.equal(dmg.body.roll.status, "damaged");
  const cutDamaged = await call("POST", `/rolls/${roll._id}/cut`, { length: 1, reference: "", notes: "", performedBy: "Employee" });
  assert.equal(cutDamaged.status, 400);
  const usable = await Roll.find({ productId: product.id, status: { $in: ["available", "in-use"] }, remainingLength: { $gt: 0 } });
  assert.ok(usable.every((r) => r.id !== roll._id));
  const other = usable[0];
  const adj = await call("POST", `/rolls/${other._id}/adjust`, { remainingLength: other.remainingLength - 2, reason: "Cycle count", performedBy: "Admin" });
  assert.equal(adj.body.transaction.type, "adjustment");
});

test("products can be deactivated and then cannot receive stock", async () => {
  const off = await call("PATCH", `/products/${product.id}/status`, { active: false });
  assert.equal(off.body.active, false);
  const r = await call("POST", "/stock/receive", { productId: product.id, vendorId: vendorA.id, rollCount: 1, lengthPerRoll: 100, pricePerRoll: 1, purchaseDate: "2025-06-01", referenceNumber: "X", performedBy: "Admin" });
  assert.equal(r.status, 400);
  await call("PATCH", `/products/${product.id}/status`, { active: true });
  assert.equal((await Product.findById(product.id)).active, true);
});

test("enquiries are saved with unique references and status can be updated", async () => {
  const bad = await call("POST", "/enquiries", { name: "A", email: "nope", message: "short" });
  assert.equal(bad.status, 400);
  const one = await call("POST", "/enquiries", { name: "Ananya Rao", email: "ananya@example.com", phone: "+91 98450 11223", company: "Rao Electricals", message: "Need 200 rolls of PVC tape monthly." });
  const two = await call("POST", "/enquiries", { name: "Vikram Iyer", email: "vikram@example.com", phone: "", company: "", message: "Quote for aluminium foil tape, 50 mm." });
  assert.equal(one.status, 201);
  assert.match(one.body.reference, /^ENQ-\d{4}-\d{4}$/);
  assert.notEqual(one.body.reference, two.body.reference);
  assert.equal(one.body.status, "new");
  const list = await call("GET", "/enquiries");
  assert.equal(list.body.length, 2);
  const upd = await call("PATCH", `/enquiries/${one.body.id}/status`, { status: "in-progress" });
  assert.equal(upd.body.status, "in-progress");
  const invalid = await call("PATCH", `/enquiries/${one.body.id}/status`, { status: "closed" });
  assert.equal(invalid.status, 400);
});
