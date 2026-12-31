# Developer Guide

Guide for developers working on the Ledger codebase.

---

## Development setup

```bash
git clone <repository-url>
cd ledger-app
npm install
npm run dev
```

This starts **electron-vite** in development mode with hot reload for the renderer and rebuild for main/preload.

### Useful scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Development with HMR |
| `npm run build` | Production compile to `out/` |
| `npm run preview` | Preview production build |
| `npm run build:win` | Windows installer |
| `npm run seed:test-data` | Insert sample transactions |
| `npm run electron:install` | Re-download Electron binary |

### Environment variables

| Variable | Purpose |
|----------|---------|
| `LEDGER_DB` | Override database path for seed script |
| `ELECTRON_RENDERER_URL` | Set by electron-vite in dev |

---

## Project layout

```
src/
├── main/
│   ├── index.js                 # App entry, window, dependency wiring
│   ├── db/
│   │   ├── connection.js        # Singleton DB, first-admin seed
│   │   ├── migrate.js           # Migration runner
│   │   ├── migrations/          # Versioned schema changes
│   │   └── repositories/        # Data access
│   ├── services/                # Business logic
│   └── ipc/                     # ipcMain handlers
│       ├── auth-ipc.js
│       └── app-ipc.js
├── preload/
│   └── index.js                 # contextBridge API
├── renderer/
│   ├── index.html
│   └── src/
│       ├── app/                 # App shell, routing
│       ├── features/            # Page-level modules
│       │   ├── auth/
│       │   ├── dashboard/
│       │   ├── transactions/
│       │   ├── reports/
│       │   ├── settings/
│       │   └── audit/
│       ├── components/          # Reusable UI
│       ├── lib/                 # Utilities
│       ├── i18n/                # Translations
│       └── styles/
└── shared/                      # Cross-process modules
    ├── ipc-channels.js
    ├── permissions.js
    ├── locales.js
    ├── currencies.js
    ├── amount-limits.js
    └── import-export-fields.js
```

---

## Path aliases

Configured in `electron.vite.config.js`:

| Alias | Resolves to |
|-------|-------------|
| `@shared` | `src/shared` |
| `@renderer` | `src/renderer/src` |

---

## Conventions

### IPC

- Channel names use `namespace:action` format (e.g. `transactions:search`).
- Handlers return `{ ok, ... }` — never throw to the renderer.
- Authenticate on every call except `auth:login`.

### Services

- Throw typed errors (`PermissionError`, `ValidationError`, `NotFoundError`).
- Record significant actions in `auditRepo`.
- Never trust role checks from the renderer alone.

### Repositories

- Use prepared statements.
- Soft-delete transactions (`is_deleted = 1`).
- Export pure functions where useful (e.g. `dateRangeForPreset`, `buildSearchClause`).

### Renderer

- Feature folders contain page components and local helpers.
- Shared UI in `components/ui/` — `primitives.jsx` for buttons, inputs, panels.
- Formatting through `lib/format.js` — never hardcode currency/date formats.
- Error messages from backend → `translateError(t, res.error)`.
- Permission gates via `roleHasPermission(user?.role, PERMISSIONS.*)`.

### i18n

- All user-visible strings in `src/renderer/src/i18n/locales/*.json`.
- Add keys to **all three** locale files (en, ar, fr).
- Use `t('key', { param })` for interpolation.

---

## Adding a new page

1. Create `src/renderer/src/features/myfeature/MyPage.jsx`.
2. Add route in `src/renderer/src/app/App.jsx`.
3. Add nav item in `src/renderer/src/components/layout/Sidebar.jsx` (with optional `perm`).
4. Add translation keys under `nav.*` and page-specific keys.
5. If backend data is needed, add service + IPC + preload method.

---

## Adding a database migration

```javascript
// src/main/db/migrations/004_my_change.js
export const id = 4
export const name = 'my_change'

export function up(db) {
  db.exec(`ALTER TABLE transactions ADD COLUMN my_col TEXT DEFAULT NULL`)
}
```

Migrations run in ID order on every app start (already-applied are skipped).

---

## Calendar system

| File | Role |
|------|------|
| `lib/calendar-pref.js` | localStorage get/set; Arabic defaults to Hijri |
| `lib/hijri.js` | Hijri ↔ Gregorian conversion (Umm al-Qura algorithm) |
| `components/ui/CalendarPickers.jsx` | HijriPicker, GregorianPicker, CalendarToggle, DateField |
| `components/ui/DateRangeField.jsx` | From/to range wrapper |

Database always stores Gregorian `YYYY-MM-DD`. Conversion happens only in the UI layer.

---

## Import / export pipeline

1. **Select file** — native dialog via `importExportService.selectImportFile`.
2. **Parse** — detect format, read headers, `suggestColumnMapping()`.
3. **Preview** — validate rows, show errors per line.
4. **Commit** — `txRepo.insertMany()` with `createdBy` set to current user.

Export reverses the flow: `searchAll(filters)` → map fields → write file.

Field aliases and simulated Excel columns are in `import-export-fields.js`.

---

## Styling

- **Tailwind CSS** with custom theme in `tailwind.config.js`.
- CSS variables for theming (`--c-surface`, `--c-paper`, etc.) in `styles/global.css`.
- Theme switched via `document.documentElement.dataset.theme` (`dark` / `light`).
- RTL: `dir="rtl"` on `<html>` for Arabic; use logical properties (`start`/`end`, `border-s`, `ps-`).

---

## Testing and debugging

- Main process logs to the terminal running `npm run dev`.
- Renderer DevTools open automatically in development.
- Preload path resolution is logged in dev (`[main] preload: ...`).
- Database can be inspected with any SQLite client at the userData path.

### Reset database

Delete `ledger.db` from the userData folder and restart. Migrations and default admin will be recreated.

---

## Building releases

```bash
npm run build:win   # Creates NSIS installer in dist/
```

Configuration in `package.json` → `"build"` section:

- `appId`: `com.ledgerapp.desktop`
- `productName`: Ledger
- Icons: `build/icon.png`

Only `out/**/*` is packaged; source is not included in the distributable.

---

## Related documentation

- [Architecture](architecture.md) — process model and data flow
- [Database](database.md) — schema and migrations
- [API Reference](api-reference.md) — IPC / `window.api`
- [User Guide](user-guide.md) — end-user feature documentation
