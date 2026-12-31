# Architecture

Ledger follows the standard **Electron three-process model** with a strict security boundary between the UI and the system.

---

## Process model

```
┌─────────────────────────────────────────────────────────────┐
│                     Renderer (React)                        │
│  Pages · Components · Zustand stores · i18n · format.js    │
│                         window.api                          │
└──────────────────────────┬──────────────────────────────────┘
                           │ contextBridge (preload)
┌──────────────────────────▼──────────────────────────────────┐
│                     Preload script                            │
│  Maps IPC channels → typed api.auth, api.transactions, …    │
└──────────────────────────┬──────────────────────────────────┘
                           │ ipcRenderer.invoke
┌──────────────────────────▼──────────────────────────────────┐
│                     Main process (Node.js)                    │
│  IPC handlers · Services · Repositories · SQLite            │
└─────────────────────────────────────────────────────────────┘
```

### Security boundaries

| Setting | Value |
|---------|-------|
| `contextIsolation` | `true` |
| `nodeIntegration` | `false` |
| `sandbox` | `false` (required for native `better-sqlite3`) |

The renderer never touches the filesystem or database directly. All operations go through `window.api`, exposed by `src/preload/index.js`.

---

## Layered main process

```
IPC handlers (ipc/)
    ↓ authenticate token, map errors
Services (services/)
    ↓ permissions, validation, audit
Repositories (db/repositories/)
    ↓ SQL
SQLite (ledger.db)
```

### IPC handlers

Located in `src/main/ipc/`:

- `auth-ipc.js` — login, logout, sessions, user management
- `app-ipc.js` — transactions, dashboard, audit, reports, settings, import/export

Every handler (except login) expects `{ token, ...payload }` and resolves the user via `authService.getUserForToken(token)`.

### Services

Business logic and permission checks:

| Service | Responsibility |
|---------|----------------|
| `auth-service` | Sessions, bcrypt passwords, user registration |
| `transactions-service` | CRUD, validation, dashboard aggregates |
| `reports-service` | Period reports, statistics, insights, export |
| `settings-service` | App settings key-value store, notifications |
| `backup-service` | File-based DB backup/restore |
| `import-export-service` | Parse/write CSV/JSON/XML, column mapping |

### Repositories

Thin data-access layer over `better-sqlite3`:

- `users-repository`
- `transactions-repository` — search builder, aggregates, reports
- `audit-repository`
- `settings-repository` — settings, filter presets, recurring transactions

---

## Renderer architecture

```
src/renderer/src/
├── app/              App.jsx, main.jsx, routing
├── features/         Feature pages (dashboard, transactions, …)
├── components/       Shared UI (layout, primitives, pickers)
├── lib/              format, hijri, i18n helpers, print
└── i18n/locales/     en.json, ar.json, fr.json
```

### State management

| Store | Purpose |
|-------|---------|
| `auth-store` (Zustand) | Session token, user, login/logout |
| `settings-store` (Zustand) | Company settings, theme application |

Page-level state uses React `useState` / `useEffect`. Data is fetched via `window.api` on mount and after mutations.

### Routing

React Router v6, protected by `ProtectedRoute` in `App.jsx`:

| Path | Page |
|------|------|
| `/login` | LoginPage |
| `/` | DashboardPage |
| `/transactions` | TransactionsPage |
| `/reports` | ReportsPage |
| `/settings` | SettingsPage |
| `/audit` | AuditPage |

---

## Shared code (`src/shared/`)

Modules imported by both main and renderer via the `@shared` alias:

| Module | Purpose |
|--------|---------|
| `ipc-channels.js` | Channel name constants |
| `permissions.js` | Roles, permission matrix |
| `locales.js` | Locale metadata (dir, date/number locale) |
| `currencies.js` | ISO 4217 codes for settings |
| `amount-limits.js` | MIN/MAX amount bounds |
| `import-export-fields.js` | Field definitions and column mapping |

---

## Authentication flow

1. User submits credentials → `auth:login` IPC.
2. Main verifies bcrypt hash, creates session row with random 32-byte hex token (12-hour TTL).
3. Renderer stores token in `auth-store` (memory + session persistence via restore on load).
4. Every API call includes `token`; main rejects expired or missing sessions.
5. Logout deletes the session row.

Passwords are hashed with **bcrypt** (cost factor 10). User objects returned to the renderer never include `password_hash`.

---

## Data flow example: transaction search

```
TransactionFilters.onSearch(filters)
  → TransactionsPage.loadTransactions(filters)
    → window.api.transactions.search({ token, filters })
      → IPC TX_SEARCH
        → txService.search(user, filters)
          → txRepo.search(filters)  // builds dynamic WHERE clause
        ← { transactions, total, aggregates }
      ← { ok: true, ... }
    → setTransactions, setAggregates
  → Table re-renders with formatDate / formatCurrency
```

---

## Internationalization

- **i18next** loads JSON bundles per language.
- Locale stored in `localStorage` (`ledger-locale`).
- `document.documentElement.dir` set to `rtl` for Arabic.
- `format.js` uses `Intl` APIs with explicit calendar (`gregory` vs `islamic-umalqura`) — required because `ar-SA` defaults to Hijri.
- Calendar preference stored in `localStorage` (`ledger_calendar`).

---

## Build pipeline

**electron-vite** compiles three targets:

| Target | Input | Output |
|--------|-------|--------|
| main | `src/main/index.js` | `out/main/index.js` |
| preload | `src/preload/index.js` | `out/preload/index.cjs` (CJS) |
| renderer | `src/renderer/index.html` | `out/renderer/` |

**electron-builder** packages `out/**/*` into platform installers.

---

## Startup sequence

1. `app.whenReady()`
2. `wireDependencies()` — open DB, run migrations, seed admin if empty, register all IPC handlers
3. `recurringService.processDue()` — post any due recurring transactions
4. `createMainWindow()` — load dev URL or `out/renderer/index.html`

---

## Error handling

IPC handlers return a consistent shape:

```javascript
{ ok: true, ...data }   // success
{ ok: false, error: 'Human-readable message' }  // failure
```

Service-layer errors (`PermissionError`, `ValidationError`, `NotFoundError`) are mapped to messages in IPC handlers. The renderer translates known error strings via `translate-error.js`.
