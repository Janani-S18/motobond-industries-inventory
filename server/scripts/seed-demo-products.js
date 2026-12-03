const API = "http://localhost:5000/api";

const categories = [
  { category: "Double-Sided", type: "Double-Sided Adhesive Tape", code: "DS" },
  { category: "Foam", type: "Foam Adhesive Tape", code: "FM" },
  { category: "PVC", type: "PVC Insulation Tape", code: "PVC" },
  { category: "Transparent", type: "Transparent Adhesive Tape", code: "TR" },
  { category: "Aluminium Foil", type: "Aluminium Foil Tape", code: "AF" },
  { category: "Masking", type: "Masking Tape", code: "MK" },
  { category: "Fabric", type: "Cloth Fabric Tape", code: "FB" },
];

const widths = [6, 9, 12, 15, 18, 20, 24, 25, 30, 36, 48, 50];
const thicknesses = [0.05, 0.08, 0.1, 0.12, 0.15, 0.2];
const lengths = [10, 20, 25, 30, 45, 50, 65, 75, 90, 100];

async function main() {
  const health = await fetch(`${API}/health`);
  if (!health.ok) throw new Error("Backend is not available.");

  const response = await fetch(`${API}/products`);
  if (!response.ok) throw new Error("Could not read existing products.");

  const existingProducts = await response.json();
  const existingSkus = new Set(existingProducts.map(p => p.sku));

  let added = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < 200; i++) {
    const item = categories[i % categories.length];
    const serial = String(i + 1).padStart(3, "0");
    const sku = `DEMO-${item.code}-${serial}`;

    if (existingSkus.has(sku)) {
      skipped++;
      continue;
    }

    const width = widths[i % widths.length];
    const thickness = thicknesses[i % thicknesses.length];
    const length = lengths[i % lengths.length];
    const purchasePrice = 40 + (i % 20) * 8;

    const product = {
      name: `${item.type} ${width}mm x ${length}m - Demo ${serial}`,
      sku,
      category: item.category,
      tapeType: item.type,
      width,
      thickness,
      brand: "Demo Series",
      manufacturer: "Demo Manufacturer",
      standardRollLength: length,
      purchasePrice,
      sellingPrice: purchasePrice + 20,
      minStockLevel: 5,
    };

    try {
      const result = await fetch(`${API}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(product),
      });

      if (!result.ok) {
        const message = await result.text();
        console.error(`FAILED ${sku}: ${message}`);
        failed++;
      } else {
        added++;
      }
    } catch (error) {
      console.error(`FAILED ${sku}: ${error.message}`);
      failed++;
    }
  }

  const finalResponse = await fetch(`${API}/products`);
  const finalProducts = await finalResponse.json();

  console.log("\n--- DEMO PRODUCT SEED SUMMARY ---");
  console.log("New products added:", added);
  console.log("Already existed/skipped:", skipped);
  console.log("Failed:", failed);
  console.log("Total products in database:", finalProducts.length);
}

main().catch(error => {
  console.error("Seed stopped:", error.message);
  process.exitCode = 1;
});
