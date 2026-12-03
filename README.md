# Motobond Industries – Industrial Adhesive Tape Inventory Management System

A full-stack MERN web application for **Motobond Industries**, combining a public B2B industrial adhesive tape website (with interactive 3D WebGL tape roll visuals) and two directly accessible operational portals (**Admin Portal** and **Employee Portal**) featuring roll-level inventory traceability.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Portal Features](#portal-features)
- [Technologies Used](#technologies-used)
- [Prerequisites](#prerequisites)
- [Project Folder Structure](#project-folder-structure)
- [Environment Variables Setup](#environment-variables-setup)
- [Installation & Running Locally](#installation--running-locally)
- [MongoDB Database Setup](#mongodb-database-setup)
- [API Endpoints Summary](#api-endpoints-summary)
- [Deployment Links](#deployment-links)

---

## Project Overview

Motobond Industries supplies seven industrial adhesive tape categories: **Double-Sided**, **Foam**, **PVC**, **Transparent**, **Aluminium Foil**, **Masking**, and **Fabric**.

The application provides:
1. **Public Company Website (`/`)**:
   - Interactive Three.js 3D hero composition with photorealistic tape rolls, rotating centrepiece roll, unwinding strip, and scroll-reactive camera movement (with image fallback when WebGL is unavailable).
   - Product category showcase with live catalogue specifications modal.
   - Alternating Industries showcase, Capabilities matrix, Why Motobond section, and a validated Enquiry form generating unique enquiry reference numbers (`ENQ-YYMM-XXXX`).
2. **Employee Portal (`/employee/dashboard`)**: Shift operations for stock visibility, stock receiving, atomic tape cutting, and transaction history.
3. **Admin Portal (`/admin/dashboard`)**: Full catalogue, vendor, stock, low-stock alert, and enquiry management.

Both portals are directly accessible from the website navigation and footer without login credentials, and both share the same Express + MongoDB backend (or browser `localStorage` fallback when `VITE_API_URL` is unset).

---

## Portal Features

### Employee Portal (`/employee/*`)
- **Dashboard (`/employee/dashboard`)**: Shift overview with active products, available rolls, available metres, low-stock counts, recent movements, and quick actions.
- **Inventory Overview (`/employee/inventory`)**: Searchable stock table across all products with drill-down modal (`ProductDetail`) showing individual Roll IDs (`RL-XXXX-00001`), original vs. remaining lengths, vendor info, and roll actions.
- **Add Stock (`/employee/add-stock`)**: Receive stock from approved vendors; automatically generates one unique Roll ID document and one `"received"` transaction per physical roll.
- **Tape Cutting (`/employee/cutting`)**: Select a product and physical roll, preview the cut in a 3D Three.js visualization (`CuttingScene`), and deduct cut metres atomically on the same roll with over-cut prevention.
- **Stock History (`/employee/history`)**: Searchable and filterable audit log of `received`, `consumed`, `damaged`, and `adjustment` transactions.

### Admin Portal (`/admin/*`)
Includes all Employee Portal workflows plus:
- **Products Management (`/admin/products`)**: Create, edit, and activate/deactivate tape products (SKU uniqueness enforced, minimum stock levels configured).
- **Vendors Management (`/admin/vendors`)**: Add and edit supplier records, contact details, and view vendor-wise purchase history.
- **Low Stock Alerts (`/admin/low-stock`)**: Monitors available usable rolls (excluding `damaged` and `depleted` rolls) against each product's `minStockLevel`.
- **Enquiries Management (`/admin/enquiries`)**: Review customer enquiries submitted from the homepage and update status (`new`, `in-progress`, `resolved`).
- **Damaged Stock & Adjustments**: Mark rolls as `damaged` (immediately excluded from available stock) or record length `adjustment` transactions with required reasons.

---

## Technologies Used

### Frontend
- **React 19** & **React DOM 19**
- **TypeScript 5.7**
- **Vite 8** (`@vitejs/plugin-react`)
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Three.js (`0.187.0`)** (3D hero tape rolls and 3D tape cutting scene)
- **Lucide React** (icons)

### Backend & Database
- **Node.js** (`>= 20`, ESM)
- **Express 4** (`^4.21.2`)
- **MongoDB** & **Mongoose 8** (`^8.9.0`)
- **CORS** (`^2.8.5`) & **dotenv** (`^16.4.5`)
- **Node Built-in Test Runner** (`node --test`) for integration tests

---

## Prerequisites

- **Node.js** v20.0.0 or higher
- **npm** (or **pnpm**)
- **MongoDB** (local MongoDB Community Server on port `27017` or a MongoDB Atlas cluster)

---

## Project Folder Structure

```text
Motobond Inventory Experience (1)/
├── .env.example                  # Frontend environment template
├── index.html                    # Vite HTML entry shell
├── package.json                  # Frontend dependencies & scripts
├── tsconfig.json                 # TypeScript configuration
├── vite.config.ts                # Vite + Tailwind v4 configuration
├── public/
│   └── assets/products/          # Product & category photography
├── database/
│   └── sample-data.json          # Safe demo dataset & MongoDB export instructions
├── server/
│   ├── .env.example              # Backend environment template
│   ├── package.json              # Backend dependencies & scripts
│   ├── README.md                 # Backend API quick-start guide
│   ├── src/
│   │   ├── index.js              # Server entry point & MongoDB connection
│   │   ├── app.js                # Express app, CORS, JSON parser & error handler
│   │   ├── models.js             # Mongoose schemas (Product, Vendor, Roll, Purchase, Transaction, Enquiry, Counter)
│   │   ├── routes.js             # REST endpoints mounted under /api
│   │   ├── rules.js              # Inventory validation & atomic cutting rules
│   │   └── seed.js               # Catalogue & sample receipt/cut seeder
│   └── test/
│       └── api.test.js           # Backend integration tests
└── src/
    ├── main.tsx                  # React entry point
    ├── App.tsx                   # Route & portal switcher
    ├── index.css                 # Light-theme design system & Tailwind CSS
    ├── components/
    │   ├── Logo.tsx
    │   ├── PortalLayout.tsx      # Shared Admin/Employee sidebar & topbar
    │   ├── ProductDetail.tsx     # Roll-level detail modal & actions
    │   ├── ui.tsx                # Shared buttons, badges, inputs, tables & modals
    │   └── three/                # HeroTapes.tsx, CuttingScene.tsx, tapeKit.ts, support.ts, SceneBoundary.tsx
    ├── lib/
    │   ├── api.ts                # Fetch API client (remote API or localStorage fallback)
    │   ├── inventory.ts          # Stock & low-stock calculation helpers
    │   ├── store.tsx             # React Context inventory state provider
    │   ├── router.ts             # Client-side router hook
    │   ├── format.ts             # Date, currency & unit formatters
    │   └── types.ts              # Shared TypeScript interfaces
    └── pages/
        ├── Website.tsx           # Public Motobond Industries website
        └── portal/               # Dashboard, Inventory, AddStock, TapeCutting, History, Products, Vendors, LowStock, Enquiries
```

---

## Environment Variables Setup

Never commit `.env` or `.env.local` files containing credentials. Use the provided `.env.example` templates.

### 1. Backend (`server/.env.example`)
Create `server/.env` based on `server/.env.example`:
```env
MONGODB_URI=mongodb://127.0.0.1:27017/motobond
PORT=5000
CORS_ORIGIN=http://localhost:5173,http://localhost:8443
```
- `MONGODB_URI`: Local MongoDB URI or your MongoDB Atlas connection string.
- `PORT`: API server port (default `5000`).
- `CORS_ORIGIN`: Comma-separated list of allowed frontend origins (include `http://localhost:8443`).

### 2. Frontend (`.env.example`)
Create `.env.local` in the project root based on `.env.example`:
```env
VITE_API_URL=http://localhost:5000/api
```
- When `VITE_API_URL` is set, the frontend communicates with the Express + MongoDB API.
- When `VITE_API_URL` is omitted, the frontend automatically runs in `"local"` mode using `localStorage` with identical inventory rules.

---

## Installation & Running Locally

### 1. Install & Start Backend
```bash
cd server
npm install
# Create server/.env from server/.env.example and set MONGODB_URI
npm start
```
For watch-mode development inside `server/`:
```bash
npm run dev
```
The API listens on `http://localhost:5000/api` (health check: `GET http://localhost:5000/api/health`).

### 2. Install & Start Frontend
From the project root:
```bash
npm install
npm run dev
```
Vite serves the frontend on `http://localhost:8443` by default (configured in `vite.config.ts`).

To create a production build and type-check:
```bash
npx tsc --noEmit
npm run build
```

---

## MongoDB Database Setup

1. Ensure MongoDB is running locally on `127.0.0.1:27017` or configure your MongoDB Atlas `MONGODB_URI` in `server/.env`.
2. Collections are automatically created by Mongoose (`products`, `vendors`, `rolls`, `purchases`, `transactions`, `enquiries`, `counters`) when the server connects and receives writes.
3. Optional: To populate an empty database with the built-in demo catalogue (`server/src/seed.js`), run inside `server/`:
   ```bash
   npm run seed
   ```
   *(Use `npm run seed -- --reset` only when intentionally replacing existing non-enquiry collections.)*
4. A standalone demo dataset and `mongoexport` instructions are also provided in `database/sample-data.json`.

---

## API Endpoints Summary

All backend routes are mounted under `/api` in `server/src/routes.js`:

- `GET /api/health` — API health status
- `GET /api/products`, `POST /api/products`, `PUT /api/products/:id`, `PATCH /api/products/:id/status`
- `GET /api/vendors`, `POST /api/vendors`, `PUT /api/vendors/:id`
- `GET /api/rolls`, `POST /api/stock/receive`
- `POST /api/rolls/:id/cut`, `POST /api/rolls/:id/damage`, `POST /api/rolls/:id/adjust`
- `GET /api/purchases`, `GET /api/transactions`
- `GET /api/enquiries`, `POST /api/enquiries`, `PATCH /api/enquiries/:id/status`

---

## Deployment Links

- **Local Frontend (Vite Dev Server)**: `http://localhost:8443`
- **Local Employee Portal**: `http://localhost:8443/employee/dashboard`
- **Local Admin Portal**: `http://localhost:8443/admin/dashboard`
- **Local Backend API**: `http://localhost:5000/api`
- **Production URLs**: *Not yet deployed to a remote hosting provider (add live frontend/backend URLs here once deployed).*
