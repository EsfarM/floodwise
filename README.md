# FloodWise

**Know your home's flood risk, elevation, and estimated insurance cost in seconds.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20FloodWise-10B981?style=for-the-badge&logo=googlecloud&logoColor=white)](https://floodwise-1091879164591.us-east1.run.app/)
[![CI](https://github.com/EsfarM/floodwise/actions/workflows/ci.yml/badge.svg)](https://github.com/EsfarM/floodwise/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker-Cloud%20Run%20Ready-2496ED?logo=docker&logoColor=white)](./Dockerfile)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981.svg)](./LICENSE)

> [!TIP]
> **Try the Live App:** [**Launch FloodWise Demo ->**](https://floodwise-1091879164591.us-east1.run.app/)
> Click **Try Demo Account** on the login screen or header to jump straight into a pre-seeded homeowner portfolio with 5 US properties spanning High (`AE`), Moderate (`X500`), and Low (`X`) flood zones.

FloodWise is a full-stack PERN + TypeScript homeowner flood risk and insurance planning portal powered entirely by free, public federal APIs (FEMA NFHL, USGS 3DEP, OpenFEMA, National Weather Service, and OpenStreetMap Nominatim).

---

## Screenshots

| Interactive Flood Map & My Homes Dashboard | Slide-Over Home Risk Report |
| --- | --- |
| ![FloodWise Map Overview](docs/map-overview.png) | ![FloodWise Home Risk Report](docs/risk-report.png) |

| Flood Insurance Cost Estimator & Mitigation ROI Simulator |
| --- |
| ![FloodWise Insurance Estimator](docs/insurance-estimator.png) |

---

## Key Features

- **Interactive FEMA Flood Map (Leaflet + NFHL ArcGIS MapServer):** Toggle live Flood Hazard Zones (`S_Fld_Haz_Ar`), Base Flood Elevation lines (`S_BFE`), FIRM Map Panels (`S_FIRM_Pan`), Saved Homes pins, and Street / Light / Satellite basemaps.
- **Instant Home Risk Reports (No Login Required):** Click anywhere on the map or search any US address (or `lat, lng` coordinates) to inspect FEMA flood zone status, SFHA mortgage lender requirements, USGS ground elevation vs. FEMA Base Flood Elevation (freeboard), active NWS weather/flood alerts, neighborhood NFIP claims history, and county/state federal disaster declarations.
- **Flood Insurance Cost Estimator & Mitigation ROI Simulator:** Interactive calculator backed by OpenFEMA local NFIP policy benchmarks (with transparent zone-based fallbacks) and Risk Rating 2.0-style multipliers for building/contents coverage, deductible, first-floor height offset, and foundation type. Includes What-If mitigation toggles (engineered flood vents, elevating HVAC/water heater, raising deductible to $5,000, backflow preventers) showing estimated annual savings and rough payback periods.
- **Homeowner Auth + 1-Click Demo Account:** Real email/password registration and login (`bcryptjs` + `HttpOnly`, `SameSite=Lax` JWT cookies) alongside a 1-click **Try Demo Account** button pre-loaded with 5 synthetic US homes, custom notes, saved insurance scenarios, and interactive flood-preparedness checklists stored in PostgreSQL.
- **Side-by-Side Home Comparison:** Select 2 to 3 saved properties from the **My Homes** sidebar to compare flood zone, SFHA mandate, ground elevation/freeboard, estimated annual & monthly NFIP premiums, local NFIP claims history, and preparedness progress.
- **Resilient Government API Integration:** Every upstream request enforces a 6.5-second timeout, caches responses in PostgreSQL (`risk_cache`) to stay well below OpenFEMA's 200 req/5-min limit, and falls back gracefully with a visible **Estimated / Fallback Data** badge if an upstream government endpoint is down.

---

## Architecture

```mermaid
flowchart LR
  User["Homeowner Browser (React + TS + Tailwind + Leaflet)"]
  App["Cloud Run Single Container (Express API + Static React SPA)"]
  DB[("PostgreSQL (users, properties, risk_cache)")]

  FEMA["FEMA NFHL ArcGIS MapServer"]
  USGS["USGS 3DEP Elevation EPQS"]
  OFEMA["OpenFEMA (Policies, Claims, Disasters)"]
  NWS["National Weather Service Active Alerts"]
  NOM["OpenStreetMap Nominatim Geocoder"]

  User <-->|"HTTPS + HttpOnly JWT Cookie"| App
  User -.->|"Direct Map Tile Overlays (S_Fld_Haz_Ar, S_BFE, S_FIRM_Pan)"| FEMA
  App <-->|"SQL Migrations, CRUD, JSONB, TTL Cache"| DB
  App -->|"Point Query (6.5s timeout)"| FEMA
  App -->|"Elevation Query"| USGS
  App -->|"ZIP/State Aggregates ($top=100)"| OFEMA
  App -->|"Active Alerts (User-Agent)"| NWS
  App -->|"Cached Address Search"| NOM
```

---

## Quickstart

### Option 1: One-Command Docker Compose (Recommended)

Requires Docker and Docker Compose. Starts PostgreSQL 16 and the production multi-stage FloodWise container on port `8080`:

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:8080` in your browser. Migrations and the 5-property demo homeowner account run automatically on startup.

### Option 2: Local Development (Hot Reload)

1. Start a local PostgreSQL database (or use `docker compose up -d postgres`) and configure `server/.env` from `.env.example`.
2. Start the Express TypeScript API server:

```bash
cd server
npm install
npm run dev
```

3. In a second terminal, start the React Vite frontend (proxies `/api` to `http://localhost:8080`):

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

### Running Tests, Lint, and Typechecks

```bash
# Backend (Vitest + Supertest + in-process PostgreSQL)
cd server && npm run typecheck && npm run lint && npm test && npm run build

# Frontend (Vitest + React Testing Library)
cd client && npm run typecheck && npm run lint && npm test && npm run build
```

---

## Cloud Run Deployment

FloodWise is engineered for low-cost deployment on **Google Cloud Run** (`us-central1`) with `--min-instances=0 --max-instances=3 --memory=512Mi` so idle compute stays at $0.

See [deploy/GCP_DEPLOYMENT.md](deploy/GCP_DEPLOYMENT.md) and [deploy/gcp-deploy.sh](deploy/gcp-deploy.sh) for step-by-step instructions covering serverless PostgreSQL (Neon/Supabase), Cloud SQL Unix socket connections, Secret Manager, and GCP billing budget alerts.

---

## Design Decisions & Tradeoffs

1. **Single-Container Cloud Run Deployment:** Serving the compiled React Vite bundle directly from Express eliminates cross-origin cookie friction, cuts cold-start surfaces in half, and keeps idle hosting at $0 with `--min-instances=0`.
2. **PostgreSQL `risk_cache` Table Instead of Redis:** Caching FEMA NFHL (7 days), USGS elevation (30 days), OpenFEMA aggregates (24 hours), and NWS alerts (15 minutes) in PostgreSQL JSONB respects OpenFEMA's 200 requests per 5-minute rate limit without adding a separate paid Redis service.
3. **Transparent Educational Insurance Model:** Rather than presenting opaque black-box numbers, FloodWise blends cached OpenFEMA local policy samples (when `>= 5` local policies exist) with documented zone baselines and explicit multipliers for coverage, deductible, elevation/freeboard, foundation type, and mitigation upgrades, paired with a prominent non-binding disclaimer.
4. **Zero-Friction Recruiter Demo Auth:** Full `bcryptjs` + `HttpOnly` JWT cookie authentication is implemented end-to-end with strict per-user SQL ownership checks, while an idempotent startup seed powers the 1-click **Try Demo Account** flow.

---

## Public Data Attribution

FloodWise is an independent public web application powered by open federal data (FEMA NFHL, USGS 3DEP, OpenFEMA, NWS). For educational purposes only; not an official FEMA system.

Data sources:
- FEMA National Flood Hazard Layer (NFHL) ArcGIS MapServer
- USGS National Map Elevation Point Query Service (EPQS / 3DEP)
- OpenFEMA (`v3/NfipPolicies`, `v3/NfipClaims`, `v2/DisasterDeclarationsSummaries`)
- National Weather Service (`api.weather.gov`)
- OpenStreetMap Nominatim

## License

Released under the [MIT License](./LICENSE).
