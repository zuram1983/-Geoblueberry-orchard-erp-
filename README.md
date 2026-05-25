# Blueberry Traceability System (PostgreSQL Edition)

A comprehensive web-based traceability system for tracking blueberries from orchard through receiving, storage, sorting/packing, and export operations. This version uses **PostgreSQL** for concurrent multi-user support and includes security improvements.

## Features

- **Pallet Receiving** - Register pallets with barcode generation (Code 128)
- **Cold Storage Management** - Track pallets in cold storage with barcode scanning
- **Packing & Sorting** - Create packing batches with multi-pallet mixing support
- **Export Management** - Create export batches with destination tracking
- **Full Traceability** - Output barcode -> batch -> source pallets -> lot/variety/harvest
- **Reports & CSV Export** - Comprehensive reports with filtering
- **Barcode Scanner Support** - Keyboard-wedge mode scanner integration
- **Role-Based Access** - Admin, Operator, and User roles
- **Master Data Management** - Combination codes and cold storage rooms

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Backend | Python 3.10+, Flask 3.0, SQLAlchemy 2.0 |
| Database | **PostgreSQL 16+** |
| Frontend | React 18, Vite 5, Axios |
| Barcodes | JsBarcode (Code 128) |
| Auth | Flask-Login (session-based) |
| Migrations | Flask-Migrate (Alembic) |

## Quick Start

**Full setup guide:** See [SETUP_POSTGRESQL.md](SETUP_POSTGRESQL.md)

### Prerequisites
- Python 3.10+
- Node.js 18+
- PostgreSQL 16+ (see setup guide for installation)

### Quick Setup (if PostgreSQL is already installed)

1. **Create database:**
   ```sql
   psql -U postgres
   CREATE USER blueberry_user WITH PASSWORD 'blueberry_pass';
   CREATE DATABASE blueberry_traceability OWNER blueberry_user;
   \c blueberry_traceability
   GRANT ALL ON SCHEMA public TO blueberry_user;
   \q
   ```

2. **Backend setup:**
   ```bash
   cd backend
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```

3. **Configure:** Edit `backend/.env` with your database credentials

4. **Frontend setup:**
   ```bash
   cd frontend
   npm install
   ```

5. **Run:** Double-click `START.bat` or start both servers manually

6. **First login:** Check the backend terminal for the generated admin password

## Project Structure

```
blueberry-traceability-pg/
├── backend/
│   ├── app/
│   │   ├── config/         # Database & app configuration
│   │   ├── models/         # SQLAlchemy models (12 tables)
│   │   ├── routes/         # API endpoints (7 blueprints)
│   │   └── utils/          # Barcode generation, seed data
│   ├── .env                # Environment configuration
│   ├── .env.example        # Configuration template
│   ├── requirements.txt    # Python dependencies
│   └── run.py              # Entry point
├── frontend/
│   ├── src/
│   │   ├── pages/          # React page components
│   │   ├── components/     # Shared components
│   │   ├── services/       # API client & auth context
│   │   └── utils/          # Barcode scanner utility
│   └── vite.config.js      # Vite config with API proxy
├── START.bat               # One-click launcher
├── STOP.bat                # One-click shutdown
└── SETUP_POSTGRESQL.md     # Detailed setup guide
```

## Security Improvements (vs SQLite version)

- No hardcoded default passwords - admin password randomly generated on first run
- No credential hints on login page
- SECRET_KEY loaded from environment (no hardcoded fallback)
- CORS restricted to localhost by default (not wildcard)
- Production server option (Waitress) instead of Flask dev server
- Environment configuration via `.env` file (excluded from version control)
- PostgreSQL connection pooling enabled

## User Roles

| Role | Permissions |
|------|------------|
| **Admin** | Full access: manage users, master data, all operations, reports |
| **Operator** | Receiving, cold storage, packing, export, reports |
| **User** | Read-only: view and export reports |
