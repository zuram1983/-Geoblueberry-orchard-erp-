# Claude's Running Notes
_My personal notepad across sessions. Updated as I work._

---

## Last worked: 2026-05-25

### What we did last session (2026-05-25):
- Fixed START_SILENT.vbs not working: root cause was missing `logs/` folder
  - The `>>` redirect fails silently if `logs/` doesn't exist → servers never started
  - Added FSO.CreateFolder guard at top of VBS so logs/ auto-creates if missing
  - Created logs/ folder on disk

### What we did last session (2026-04-21):
- Created START_SILENT.vbs — runs local backend + frontend silently (no cmd windows)
- Created Lan start\START_LAN_SILENT.vbs — LAN version, shows popup with detected WiFi IP
- Created logs/ folder — backend.log and frontend.log capture server output
- Fixed START_LAN.bat: venv\Scripts\python.exe → py run.py
- Generated TEST_SCENARIOS_USER_OPERATOR_PACKING.txt (41 scenarios) in project root
- Fixed date offset bug in orchard-inventory-agent (separate project):
  - Root cause: new Date("YYYY-MM-DD") parses as UTC → one day behind in UTC+4 (Georgia)
  - Fix: _parseDate() in src/utils/excel.js now uses new Date(y, m, d) local constructor

### What we did in session 2026-03-04:
- Fixed PostgreSQL service (was stopped), reset blueberry_user password
- Fixed START.bat: uses `py run.py` instead of venv Python
- Fixed all 10 QA bugs (BUG-01 through BUG-10)
- BUG-06: Added GET /api/auth/operators endpoint + Receiving.jsx dropdown
- BUG-08: Explicit REPORT_FIELDS column order dict in reports.py
- Set FLASK_ENV=production + SERVER_TYPE=waitress in backend/.env
- Initialized git repo, created .gitignore (excludes .env, password.txt, node_modules, venv)
- Pushed to GitHub: https://github.com/zuram1983/-Blueberry-Traceability-pg
- Backend/frontend consistency audit: PASSED

### Things I noticed / remember:
- Port 3000 may be taken by Claude Code's own server — START_LAN.bat now kills it
- The LAN IP is 192.168.0.5 (may change if router reassigns)
- WSL virtual adapter is 172.25.192.1, VM NAT adapter is 172.16.0.1 — NOT LAN addresses
- WhatsApp Desktop caches aggressively to AppData\Local\Packages\5319275A.WhatsApp...
- Claude vm_bundles at AppData\Roaming\Claude\vm_bundles\claudevm.bundle = 22 GB
- Two Node.js processes can run simultaneously (ports 3000 and 3001) if LAN bat started twice
- START_LAN.bat is in "Lan start\" subfolder (not project root)

---

## Observations About the Codebase

- Pallet weights are integers only (no decimals) — enforced in DB model
- `initial_weight_kg` never changes; `current_weight_kg` decreases over time
- Barcode is the primary lookup key everywhere (not DB id)
- All batch routes use `.with_for_update()` — important to keep on any new batch routes
- `is_active = False` pattern used for soft-delete (combo codes, rooms, users)
- Frontend has global ErrorBoundary (no per-page boundaries)
- Cold storage capacity check only triggers if `capacity_kg` is set on the room (null = unrestricted)
- BUG-05 backend guard exists but MasterData.jsx has no Delete button yet — guard is future-proof

---

## Active Reminders
- Delete claudevm.bundle (22 GB) after closing Claude desktop app
- Clean Temp folder: Win+R → %temp% → Ctrl+A → Delete (~4 GB)
