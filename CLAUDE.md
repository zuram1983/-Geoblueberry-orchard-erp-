# Blueberry Traceability System — CLAUDE.md

This file is read automatically by Claude Code at the start of every session.
It contains everything needed to resume work without reading session logs.

---

## What This Project Is

A full-stack web application for tracking blueberry pallets through a factory:
**Receiving → Cold Storage → Packing → Export**

- Backend: Flask (Python) + PostgreSQL
- Frontend: React 18 + Vite
- Auth: Flask-Login (server-side session cookies)
- No public registration — admin creates all users

---

## How to Start

**Local (single computer):**
```
Double-click START.bat
```

**LAN (multiple computers on WiFi):**
```
Double-click: Lan start/START_LAN.bat
```
Firewall setup (once only, admin): `Lan start/OPEN_FIREWALL.bat` → right-click → Run as administrator

**Manual start:**
```bash
# Backend
cd backend && venv/Scripts/python.exe run.py

# Frontend (local)
cd frontend && npm run dev

# Frontend (LAN)
cd frontend && npm run dev:lan
```

URLs:
- Local: http://localhost:3000
- LAN: http://192.168.0.5:3000  (WiFi IP — may change if router reassigns)

---

## Project Structure

```
blueberry-traceability-pg/
├── START.bat                    Local launcher
├── Lan start/
│   ├── START_LAN.bat            LAN launcher (auto-detects WiFi IP)
│   └── OPEN_FIREWALL.bat        Firewall setup (admin, once)
├── backend/
│   ├── run.py                   Flask entry point (binds 0.0.0.0:5000)
│   ├── .env                     SECRET_KEY, DATABASE_URL, CORS_ORIGINS
│   ├── requirements.txt
│   └── app/
│       ├── __init__.py          App factory, CORS, Flask-Login setup
│       ├── config/config.py     Dev/prod config, session lifetime (12h)
│       ├── models/__init__.py   All SQLAlchemy models
│       ├── routes/
│       │   ├── auth.py          Login, logout, user CRUD (admin only)
│       │   ├── receiving.py     Pallet registration + movement
│       │   ├── cold_storage.py  Room inventory, pallet/output movement
│       │   ├── packing.py       Packing batch creation/deletion
│       │   ├── export.py        Export batch creation/deletion
│       │   ├── reports.py       All report endpoints
│       │   └── master_data.py   Combination codes, cold storage rooms
│       └── utils/init_data.py   Default seed data on first run
└── frontend/
    ├── vite.config.js           Port 3000, proxy /api → localhost:5000
    ├── package.json             dev / dev:lan / build scripts
    └── src/
        ├── App.jsx              Routes + ProtectedRoute role mapping
        ├── services/
        │   ├── api.js           All axios API calls (authAPI, receivingAPI, etc.)
        │   └── AuthContext.jsx  Auth state, role helpers (useAuth hook)
        ├── components/
        │   ├── Layout.jsx       Sidebar nav (per-role links)
        │   ├── ProtectedRoute.jsx  Role-based route guard
        │   ├── BarcodeDisplay.jsx  Pallet barcode renderer (CODE128)
        │   └── OutputBarcodes.jsx  Packing/export output barcodes
        └── pages/
            ├── Login.jsx
            ├── Dashboard.jsx
            ├── Receiving.jsx    3-day rolling window + date picker
            ├── ColdStorage.jsx
            ├── Packing.jsx
            ├── Export.jsx
            ├── Reports.jsx
            ├── MasterData.jsx
            └── Users.jsx
```

---

## Database

```
Host:     localhost:5432
Name:     blueberry_traceability
User:     blueberry_user
Pass:     in backend/.env
```

### Models (backend/app/models/__init__.py)

| Model | Table | Key fields |
|---|---|---|
| User | users | username, role, employee_id, internal_number, is_active |
| CombinationCode | combination_codes | code, lot_number, flag_color, variety, is_active |
| Pallet | pallets | barcode, status, current_weight_kg, initial_weight_kg, current_location |
| PalletMovement | pallet_movements | pallet_id, from_location, to_location, movement_type |
| ColdStorageRoom | cold_storage_rooms | room_number, room_name, capacity_kg, is_active |
| PackingBatch | packing_batches | unique_id, packing_date, total_input_kg, total_output_kg |
| PackingBatchInput | packing_batch_inputs | batch_id, pallet_id, used_kg |
| PackingOutput | packing_outputs | barcode, output_type (P/S/SP/W), weight_kg, status |
| ExportBatch | export_batches | unique_id, destination, container_number |
| ExportBatchPalletInput | export_batch_pallet_inputs | batch_id, pallet_id, used_kg |
| ExportBatchOutputInput | export_batch_output_inputs | batch_id, output_id, used_kg |
| ExportOutput | export_outputs | barcode, output_type (CARTON/PALLET/CONTAINER), weight_kg |

### Pallet Status Flow
```
received → in_cold_storage → in_packing → ready_for_export → exported
```

### Weight Fields
- `initial_weight_kg` — original weight, never changes
- `current_weight_kg` — decreases as weight is consumed in packing/export
- All weights are **integers** (no decimals)

---

## Role System

| Role | Dashboard | Receiving | Cold Storage | Packing | Export | Reports | Master Data | Users |
|---|---|---|---|---|---|---|---|---|
| admin | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| operator | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | - | - |
| operator_receiving | ✓ | ✓ | - | - | - | ✓ | - | - |
| operator_packing | ✓ | - | -* | ✓ | - | ✓ | - | - |
| operator_ce | ✓ | - | ✓ | - | ✓ | ✓ | - | - |
| user | ✓ | - | - | - | - | ✓ | - | - |

**\* operator_packing** cannot open the Cold Storage PAGE but CAN call these 4 API routes
(because Packing.jsx needs them internally):
- `POST /api/cold-storage/receive-pallet`
- `POST /api/cold-storage/receive-output`
- `POST /api/cold-storage/move-to-packing`
- `POST /api/cold-storage/return-from-packing`

### Frontend Auth Helpers (useAuth hook)
```js
const { isAdmin, isOperator, canReceive, canPack, canColdStorageExport } = useAuth();
```

### Backend Role Check Pattern
```python
if current_user.role not in ['admin', 'operator', 'operator_receiving']:
    return jsonify({'error': 'Unauthorized'}), 403
```

---

## Concurrency Protection

All batch creation routes use PostgreSQL row-level locking to prevent weight
race conditions between simultaneous users:

```python
# packing.py and export.py
pallet = Pallet.query.filter_by(barcode=...).with_for_update().first()
output = PackingOutput.query.filter_by(barcode=...).with_for_update().first()
```

This prevents two users from simultaneously consuming the same pallet weight.

---

## Barcode Formats

**Pallet:** `CC-DDMM-EEHHMMWWWW`
- CC = Combination Code (e.g. B4)
- DDMM = harvest day+month (e.g. 1802)
- EE = employee internal number
- HHMM = receiving time
- WWWW = weight kg

**Packing output:** `TYPE-BATCHID-CC-DDMM-UNITTYPE-TIMESTAMP`

**Export output:** `EX-BATCHID-CC-DDMM-UNITSTYPE-TIMESTAMP`

All barcodes are CODE128, rendered with `jsbarcode`.

---

## Key Patterns & Conventions

### API Proxy
Vite proxies all `/api/*` requests to `http://localhost:5000`.
CORS is set to `localhost:3000` only — this is correct because LAN users
go through Vite proxy (same-origin), not directly to Flask.

### Soft Delete
CombinationCode and ColdStorageRoom use `is_active = False` instead of
deletion. Deactivated codes are hidden from dropdowns but existing data is preserved.

### Receiving Page — 3-Day Window
`Receiving.jsx` shows pallets from a 3-day rolling window (end date = selected date,
start = end - 2 days). Default end date = today. User can change via date picker.

### LAN IP Detection (START_LAN.bat)
Uses `netsh interface ip show address "Wi-Fi"` to get the correct WiFi IP,
avoiding VM/WSL virtual adapter IPs (172.16.x.x, 172.25.x.x).

---

## Known Bugs (from QA — 2026-02-19)

**Medium priority:**
- BUG-01: Dashboard silently swallows API errors (no user feedback)
- BUG-02: Dashboard variety stats use `initial_weight_kg` instead of `current_weight_kg`
- BUG-03: Reports use `alert()` for load errors (blocks UI)
- BUG-04: Reports filters not reset when switching report type
- BUG-05: No warning when deactivating a combo code with active pallets

**Low priority:**
- BUG-06: `responsible_employee` not validated against actual user list in Receiving
- BUG-07: Packing weight input allows negative numbers (no `min="0"`)
- BUG-08: Reports CSV column order is non-deterministic (`Object.keys()`)
- BUG-09: No minimum password length enforced on user creation
- BUG-10: Cold storage room capacity not enforced (soft limit only)

---

## Environment — backend/.env

```
FLASK_ENV=development
FLASK_APP=run.py
SECRET_KEY=<set — sessions persist across restarts>
DATABASE_URL=postgresql://blueberry_user:Blueberry@localhost:5432/blueberry_traceability
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SERVER_TYPE=flask
```

---

## Development History

Full session logs:
- `SESSION_LOG.txt` — parts 1–3 (initial build)
- `SESSION_LOG_after_user_auth.txt` — parts 4+ (role separation onward)

Other docs in project root:
- `INSTRUCTIONS.txt` — user & admin guide
- `QA_TEST_RESULTS.txt` — full QA audit (2026-02-19)
- `LAN_MULTIUSER_SETUP.txt` — LAN setup guide
