# Motobond Industries – Inventory API (Express + MongoDB)

Backend for the Motobond Industries Industrial Adhesive Tape Inventory Management System.
The React frontend talks to this API when `VITE_API_URL` is set.

## Run locally

```bash
cd server
cp .env.example .env          # set MONGODB_URI, PORT, CORS_ORIGIN
pnpm install                  # or npm install
pnpm run seed -- --reset      # 201 tape products, 4 vendors, receipts and cuts (no enquiries)
pnpm start                    # http://localhost:5000/api
```

Then start the frontend with the API URL:

```bash
# project root
echo "VITE_API_URL=http://localhost:5000/api" > .env.local
pnpm dev
```

Without `VITE_API_URL`, the frontend uses its built-in browser database with the same rules.

## Tests

Integration tests run against a real MongoDB (`MONGODB_TEST_URI`, default `mongodb://127.0.0.1:27017/motobond_test`):

```bash
pnpm test
```

They cover: 200+ unique SKUs, individual roll creation from multiple vendors, 100 m − 35 m = 65 m on
the same roll, over-cut rejection, concurrent cuts, damaged-stock exclusion, adjustments, product
deactivation, and enquiry references and statuses.

## Endpoints (`/api`)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/products?search=&category=&active=` | List / search products |
| POST | `/products` | Add product |
| PUT | `/products/:id` | Edit product |
| PATCH | `/products/:id/status` | Activate / deactivate (`{ active }`) |
| GET / POST | `/vendors` | List / add vendors |
| PUT | `/vendors/:id` | Edit vendor |
| GET | `/rolls?productId=` | Individual rolls |
| GET | `/purchases` | Stock receipts (vendor-wise purchase history) |
| GET | `/transactions` | Stock history |
| POST | `/stock/receive` | Receive stock (creates one roll per physical roll) |
| POST | `/rolls/:id/cut` | Cut tape (atomic; updates the same roll) |
| POST | `/rolls/:id/damage` | Mark roll damaged (excluded from availability) |
| POST | `/rolls/:id/adjust` | Stock adjustment |
| GET / POST | `/enquiries` | List / submit website enquiries (returns reference number) |
| PATCH | `/enquiries/:id/status` | `new`, `in-progress` or `resolved` |

Errors are returned as `{ "message": "…" }` with an appropriate HTTP status.
