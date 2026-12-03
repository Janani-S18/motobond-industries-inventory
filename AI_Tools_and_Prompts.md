# AI Tools and Prompts Documentation

This document records the AI tools and representative prompts used during the design, frontend refinement, backend verification, and documentation of the **Motobond Industries Inventory Management System**, along with a clear distinction between AI-assisted output and manually/command-verified functionality.

---

## 1. AI Tools Used & How Each Was Used

| Tool / Platform | Role in Project | Specific Usage |
| --- | --- | --- |
| **Figma Make (AI UI Generation)** | Initial frontend scaffolding & design system | Generated the initial React + Vite + Tailwind CSS v4 project structure, lavender-and-white design tokens (`src/index.css`), and initial homepage/portal page layouts. |
| **Antigravity (AI Coding & Engineering Assistant)** | Iterative UI/UX refinement, Three.js 3D scene engineering, backend/database verification, debugging, and documentation | Refined Three.js procedural tape materials (`src/components/three/tapeKit.ts`), hero 3D roll composition and unwinding animation (`src/components/three/HeroTapes.tsx`), enlarged the 3D tape cutting visualization (`src/components/three/CuttingScene.tsx`), redesigned the homepage into an editorial B2B layout (`src/pages/Website.tsx`), locked the permanent light theme (`index.html`, `src/index.css`), audited the Express/MongoDB backend (`server/`), and authored submission documentation. |

---

## 2. Representative Prompts Used

### A. Frontend Design & 3D Visuals
> *"Upgrade ONLY the Motobond Industries homepage hero visual using realistic industrial adhesive tape rolls. Create photorealistic 3D rolls with realistic tape material, cardboard cores, edges, reflections, and shadows. One main lavender tape roll should rotate slowly while a section of tape unwinds smoothly into a natural curve. Keep the lavender, white, and silver Motobond identity."*

> *"Redesign the Motobond Industries homepage using strong editorial typography, an asymmetric 12-column product category bento grid, alternating left/right industry showcases, and a structured capabilities matrix while preserving all existing product categories, enquiry form functionality, and portal routes."*

### B. Backend & Database Verification
> *"Act as a senior MERN stack developer and database architect. Inspect the existing Express server (`server/src/index.js`, `app.js`, `routes.js`, `rules.js`, `models.js`), verify all API endpoints, MongoDB schema relationships, atomic roll-cutting validation, and frontend API integration readiness without modifying database records or exposing credentials."*

### C. Debugging & Theme Consistency
> *"Fix the dark mode visibility issue across the entire Motobond Industries website so that when the user's laptop or browser is in dark mode, the website consistently uses its lavender-white light theme (`color-scheme: light only`) with appropriate foreground and background contrast across all inputs, dropdowns, tables, and portals."*

> *"Replace the repeated grid/checkerboard pattern on the homepage fabric tape texture in `tapeKit.ts` with a realistic fine woven cloth warp/weft texture."*

### D. Documentation
> *"Create `README.md`, `AI_Tools_and_Prompts.md`, and `database/sample-data.json` reflecting the actual project structure, scripts, endpoints, and safe demo records without modifying application logic or exposing secrets."*

---

## 3. AI-Assisted Work vs. Verified Functionality

### Verified via Tooling & Code Inspection
The following items were directly verified in this workspace by inspecting source files and executing build/typecheck/CLI checks:
- **TypeScript Compilation**: `npx tsc --noEmit` passed with 0 errors after all frontend changes.
- **Production Bundle Build**: `npm run build` (`vite build`) succeeded with 0 errors, generating the production `dist/` bundle (`HeroTapes`, `CuttingScene`, `tapeKit`, CSS, and main app chunks).
- **Backend Code & Schema Audit**: Verified `server/src/models.js`, `server/src/routes.js`, `server/src/rules.js`, `server/src/app.js`, and `server/src/index.js` implement all CRUD routes, unique sequential Roll IDs (`RL-XXXX-00001`), atomic over-cut protection (`Roll.findOneAndUpdate` with `remainingLength >= length`), damaged roll exclusion, stock adjustment logs, and enquiry reference generation (`ENQ-YYMM-XXXX`).
- **Frontend-Backend Route Alignment**: Verified `src/lib/api.ts` endpoints and payloads match `server/src/routes.js` 1-to-1.

### Requires Live Manual Browser / Server Verification
The following items depend on running the local MongoDB service, Express server, and browser session manually and were **not** executed automatically inside an automated headless browser:
- Visual rendering and frame-rate inspection of the Three.js WebGL scenes (`HeroTapes`, `CuttingScene`) across physical desktop, tablet, and mobile devices, including OS Dark Mode switching in the user's local browser.
- Live end-to-end persistence against a running MongoDB instance (`POST /api/stock/receive`, `POST /api/rolls/:id/cut`, `POST /api/enquiries`, and `npm test` inside `server/`).
