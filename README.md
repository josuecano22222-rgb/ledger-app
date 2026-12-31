# Ledger

**Advanced Financial & Transaction Management System**

Ledger is a cross-platform financial application for recording income and expenses, running financial statements, generating reports, and managing company settings. It is built with **Electron**, **React**, and **SQLite** for desktop, and **Capacitor** for **Android**. Supports **English**, **Arabic (RTL)**, and **French**, including **Gregorian and Hijri** calendars.

---

## Quick start

### Requirements

- **Node.js** 18 or later
- **npm** 9+

### Install and run

```bash
npm install
npm run dev
```

On first launch the app asks you to create the owner account yourself: choose a password of at least 8 characters and enter it twice. No default password ships with the app, and the default password used by earlier versions is refused.

| Field    | Value                       |
|----------|-----------------------------|
| Username | `admin` (fixed)             |
| Password | chosen by you on first run  |

Upgrading from an earlier version? Any account that still uses the old default password is forced to choose a new one at its next sign-in, before any data is shown.

### Build for production

Bump the version before each release (`npm run version:patch`), then build. See **[Production Guide](docs/production.md)** for full release builds, signing, and icons.

```bash
npm run prepare:production   # Sync versions + regenerate icons
npm run build:win              # Windows installer (NSIS)
npm run build:linux            # Linux AppImage + .deb
npm run build:mac              # macOS DMG
npm run build:desktop          # All desktop platforms
npm run build:production       # Desktop + Android release
```

### Build for Android

Requires **Android Studio** with SDK 34+, **JDK 17**, and an emulator or USB device.

```bash
npm install
npm run cap:android    # Build mobile web bundle + sync to Android project
npm run android:open   # Open in Android Studio
npm run android:run    # Build and run on device/emulator
npm run build:android:debug   # Debug APK → android/app/build/outputs/apk/debug/
npm run build:android         # Release APK → android/app/build/outputs/apk/release/
```

The Android app uses the same React UI and feature set as desktop (transactions, reports, import/export, backups, users, audit, i18n). Data is stored locally on the device via SQLite.

**Fully offline:** The Android app requires **no internet connection**. All assets (UI, fonts, SQLite engine) are bundled inside the APK. Data never leaves the device unless you explicitly export or share a file.

### Seed sample data

After running the app at least once and logging in:

```bash
npm run seed:test-data
# Replace existing transactions:
npm run seed:test-data -- --force
```

---

## Features at a glance

| Area | Capabilities |
|------|----------------|
| **Transactions** | Create, edit, soft-delete; color labels; smart search; advanced filters; saved filter presets |
| **Daily Totals** | Daily income and expenditure by weekday (Saturday – Friday) and date, with week navigation, date-range view, and Excel export |
| **Statements** | Date-range reports with Hijri/Gregorian calendar; filter by person (transaction name) |
| **Dashboard** | Income/expense summary, trends, insights, recent activity |
| **Reports** | Daily, weekly, monthly, quarterly, yearly, and custom reports with charts and export |
| **Import / Export** | Excel (.xlsx) primary — organized workbooks from filters; CSV/JSON import still supported |
| **PDF** | Filtered transaction/report PDFs with fixed multi-column layout (Windows-safe) |
| **Users & roles** | Administrator, Manager, Accountant, Viewer with permission matrix |
| **Remembered login** | Optional "Remember / remind me" button on the login screen to save username and password privately on the device |
| **Audit log** | Full trail of user and system actions |
| **Settings** | Company info, 40 currencies, theme, backups, recurring transactions |
| **i18n** | English, Arabic (RTL), French |

---

## Documentation

| Document | Description |

|----------|-------------|
| [User Guide](docs/user-guide.md) | How to use every screen and feature |
| [Developer Guide](docs/developer-guide.md) | Setup, project layout, conventions, extending the app |
| [Architecture](docs/architecture.md) | Process model, data flow, security |
| [Database](docs/database.md) | Schema, migrations, data location |
| [API Reference](docs/api-reference.md) | IPC channels and `window.api` surface |
| [Android Build](docs/android-build.md) | Android packaging, JDK, and APK output |
| [Production](docs/production.md) | Release builds, signing, icons, versioning |

---

## Project structure

```
ledger-app/
├── src/
│   ├── core/           # Shared business logic (db, services, API)
│   ├── platform/       # Electron + Capacitor platform adapters
│   ├── main/           # Electron main process entry + IPC
│   ├── preload/        # contextBridge → window.api (desktop)
│   ├── renderer/       # React UI (Vite)
│   └── shared/         # Code shared by all targets
├── android/            # Capacitor Android project (after cap add android)
├── dist/mobile/        # Mobile web build output
├── capacitor.config.ts
├── vite.mobile.config.js
├── scripts/            # Seed data, Electron install helper
├── build/              # App icons for electron-builder
├── electron.vite.config.js
└── package.json
```

---

## Offline independence

Both the **desktop** and **Android** apps are fully self-contained:

| Property | Desktop | Android |
|----------|---------|---------|
| Internet required | No | No |
| Data storage | Local SQLite file | Local SQLite (app-private) |
| Fonts & UI | Bundled in installer | Bundled in APK |
| Account / auth | Local users & sessions | Local users & sessions |
| Backups | Local `.db` files | Local `.db` files |
| Import / export | Local files only | Local files only (picker / download) |
| Cloud sync / telemetry | None | None |

Each installed copy is independent — no shared server, no external API, no online account system.

---

## Data storage

All application data is stored locally on the machine:

| Item | Location |
|------|----------|
| Database (desktop) | `%APPDATA%/ledger-app/ledger.db` (Windows) |
| Database (Android) | App-private Capacitor storage (`ledger.db`) |
| Backups | Platform data directory / `backups/` |
| User preferences | Browser `localStorage` (locale, calendar) |

Override the database path for seeding with `LEDGER_DB=/path/to/ledger.db`.

---

## Tech stack

- **Desktop runtime:** Electron 31
- **Mobile runtime:** Capacitor 6 (Android)
- **UI:** React 18, React Router, Tailwind CSS, Recharts, Lucide icons
- **State:** Zustand
- **i18n:** i18next / react-i18next
- **Database:** better-sqlite3 (desktop), sql.js + Capacitor Filesystem (Android)
- **Build:** electron-vite, Vite 5, electron-builder

---

## License

Private project — see `package.json` (`"private": true`).
