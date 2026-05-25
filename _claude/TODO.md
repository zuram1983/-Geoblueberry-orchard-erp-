# Development TODO
_Bugs to fix, features to add. Updated each session._

---

## Bugs — Medium Priority

_(all fixed 2026-03-03)_

## Bugs — Low Priority

_(all fixed 2026-03-03)_

---

## Deployment / Infrastructure

- [ ] Install Tailscale on factory PC + manager device for remote access
- [ ] Enable 2FA on the Google account used for Tailscale

## Feature Requests / Improvements

- [ ] LAN test: test with real second computer on same WiFi
- [ ] Password: add show/hide toggle on login and user forms
- [ ] Reports: add export to PDF (not just CSV)
- [ ] Dashboard: add real-time refresh (auto-reload stats every 60s)
- [ ] Receiving: add camera-based barcode scanning support

---

## Completed

- [x] BUG-01: Dashboard silently swallows API errors → added error state + inline alert
- [x] BUG-02: Dashboard variety stats used initial_weight_kg → changed to current_weight_kg
- [x] BUG-03: Reports used alert() for errors → replaced with inline error state
- [x] BUG-04: Reports filters not reset on type change → reset on select change
- [x] BUG-05: No warning deactivating combo code with active pallets → backend 409 guard added
- [x] BUG-06: responsible_employee free text → replaced with dropdown via /api/auth/active-employees
- [x] BUG-07: Packing weight inputs allowed negatives → added min="0"
- [x] BUG-08: Reports CSV column order non-deterministic → explicit COLUMN_ORDER per report type
- [x] BUG-09: No minimum password length → minLength=6 on frontend + backend validation
- [x] BUG-10: Cold storage room capacity not enforced → backend rejects if over capacity
- [x] Role separation (6 roles: admin, operator, op_receiving, op_packing, op_ce, user)
- [x] Concurrency fix: .with_for_update() on all batch creation routes
- [x] Receiving page: 3-day rolling window + date picker
- [x] LAN mode: START_LAN.bat + OPEN_FIREWALL.bat
- [x] Two-version config: npm run dev vs npm run dev:lan
- [x] Fixed START_LAN.bat IP detection (WiFi only, not VM adapters)
- [x] Fixed START_LAN.bat to kill existing servers before starting
- [x] Created CLAUDE.md (project context for Claude auto-read)
- [x] Created _claude/ folder (this workspace)
