import { Router } from "express";
import { Enquiry, Product, Purchase, Roll, Transaction, Vendor } from "./models.js";
import * as rules from "./rules.js";

const router = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

router.get("/health", (_req, res) => res.json({ ok: true }));

// Products: list supports optional ?search=, ?category=, ?active= filters.
router.get(
  "/products",
  wrap(async (req, res) => {
    const q = {};
    if (req.query.category) q.category = req.query.category;
    if (req.query.active !== undefined) q.active = req.query.active === "true";
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      q.$or = [{ name: rx }, { sku: rx }];
    }
    res.json(await Product.find(q).sort({ name: 1 }));
  }),
);
router.post("/products", wrap(async (req, res) => res.status(201).json(await rules.createProduct(req.body))));
router.put("/products/:id", wrap(async (req, res) => res.json(await rules.updateProduct(req.params.id, req.body))));
router.patch("/products/:id/status", wrap(async (req, res) => res.json(await rules.setProductActive(req.params.id, req.body.active))));

router.get("/vendors", wrap(async (_req, res) => res.json(await Vendor.find().sort({ name: 1 }))));
router.post("/vendors", wrap(async (req, res) => res.status(201).json(await rules.createVendor(req.body))));
router.put("/vendors/:id", wrap(async (req, res) => res.json(await rules.updateVendor(req.params.id, req.body))));

router.get(
  "/rolls",
  wrap(async (req, res) => {
    const q = req.query.productId ? { productId: req.query.productId } : {};
    res.json(await Roll.find(q).sort({ receivedAt: 1 }));
  }),
);
router.get("/purchases", wrap(async (_req, res) => res.json(await Purchase.find().sort({ createdAt: -1 }))));
router.get("/transactions", wrap(async (_req, res) => res.json(await Transaction.find().sort({ createdAt: -1 }))));

router.post("/stock/receive", wrap(async (req, res) => res.status(201).json(await rules.receiveStock(req.body))));
router.post("/rolls/:id/cut", wrap(async (req, res) => res.json(await rules.cutRoll(req.params.id, req.body))));
router.post("/rolls/:id/damage", wrap(async (req, res) => res.json(await rules.markRollDamaged(req.params.id, req.body))));
router.post("/rolls/:id/adjust", wrap(async (req, res) => res.json(await rules.adjustRoll(req.params.id, req.body))));

router.get("/enquiries", wrap(async (_req, res) => res.json(await Enquiry.find().sort({ createdAt: -1 }))));
router.post("/enquiries", wrap(async (req, res) => res.status(201).json(await rules.submitEnquiry(req.body))));
router.patch("/enquiries/:id/status", wrap(async (req, res) => res.json(await rules.updateEnquiryStatus(req.params.id, req.body.status))));

export default router;
