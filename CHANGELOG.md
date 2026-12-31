# Changelog

All notable changes to Ledger are documented here. Bump the version in `package.json` before every release (`npm run version:patch`).

## [2.13.0] — 2026-12-31

Security and data-safety remediation from the audit (Phase 1 + H-05).

### Fixed
- **Desktop backups are now complete.** Backups are written as a consistent SQLite snapshot (`VACUUM INTO`), so committed data still in the write-ahead log is included instead of being silently dropped.
- **Desktop restore now really restores.** The chosen file is validated first (integrity check and required tables), a safety copy of current data is kept, the live connection is closed, WAL/SHM sidecars are cleared, the file is replaced, and the app relaunches.
- **Mobile never overwrites a database it could not read.** A read error (permissions, storage failure) now stops startup with an explanation; only a genuinely missing file creates a new database. A corrupt or non-SQLite file is refused instead of being replaced with an empty database.
- **Mobile restore leaves the app usable.** The debounced writer is cancelled, the open handle is closed, the restored file is written atomically and reopened, and the view reloads.
- **Stricter import parsing.** Amounts support decimal commas (`12,50`), thousands separators (`1.234,56`, `1,234.56`, spaces), accounting parentheses (`(100)` → −100) and Arabic-Indic digits; malformed values are rejected instead of being parsed into a wrong number. Only real `YYYY-MM-DD` calendar dates are accepted for transactions, imports and recurring entries (for example `2026-02-30` and `12/31/2026` are refused).
- **Sessions expire correctly.** Expiry is compared as a real timestamp (the old text comparison could keep expired sessions alive) and expired rows are deleted.
- **Changing a password revokes other sessions** for that account.
- **At least one active administrator is always kept.** Demoting or deactivating the last active administrator is rejected by the database layer and the API.
- **Password hashes never reach the interface.** User-management responses are stripped of `password_hash`.
- **Filter presets are private.** Presets can only be listed, updated or deleted by their owner; cross-user edits are rejected.
- **Patched spreadsheet parser.** The vulnerable `xlsx@0.18.5` dependency (CVE-2023-30533, CVE-2024-22363) is replaced with `@e965/xlsx@0.20.3`.

### Added
- **First-run owner setup.** New installations ship no password: the app opens a setup screen where the owner chooses a password of at least 8 characters, entered twice, for the fixed `admin` username. The old default password is rejected.
- **Forced password change on upgrade.** Any account still using the old default password must choose a new one at its next sign-in — enforced in the service layer, so no session is issued before the change. Forced and manual password changes update the password saved by "Remember / remind me".
- **Saved-password warning** on the login screen (English, French, Arabic): anyone who can use this device can sign in and reveal the saved password.
- **Data check panel in Settings** for administrators: lists stored dates that are not real `YYYY-MM-DD` days and amounts that look misparsed (sub-cent fractions, zeros, implausible values). The list is read-only — nothing is edited or deleted automatically.
- **Consistent pre-migration backup.** Before any pending schema migration, a `pre-migration-<timestamp>.db` snapshot is written to the backups folder.
- Automated regression tests (`tests/*.test.js`, run with `npm test`) covering backup/restore, mobile persistence, authentication, imports, dates, presets and locale surfaces.

### Changed
- The login screen no longer shows the default credentials; the startup console log no longer prints a password, and the documentation describes the setup flow instead.

### Important
- **Backups created by versions earlier than 2.13.0 on desktop may be incomplete** (they could miss transactions still in the WAL) and should not be relied on. Create a new backup after upgrading.
- Invalid dates and suspicious amounts already stored in your database are reported, never rewritten; existing records are left for you to review and fix.

## [2.12.0] — 2026-12-31

### Added
- **Daily Totals export** to Excel (`.xlsx`) with weekday, date, total income, total expenditure, net balance, and transaction count; localized headers and mobile save-location picker
- **Remember / remind me** button on the login screen to permanently save a username and password inside the app (AES-GCM encrypted with a local key), auto-fill them on future logins, show/hide the password, and forget saved credentials
- Remembered passwords are updated automatically when changing your password in Settings

## [2.11.0] — 2026-12-31

### Added
- New **Daily Totals** tab showing daily total income and total expenditure alongside the day of the week (Saturday → Friday) and the date
- Week navigation (previous/next week, jump to date, current week) plus a date-range mode for daily breakdowns over a chosen period
- Summary totals for the selected period, Gregorian/Hijri calendar support, and localized weekday names (English, Arabic, French)

## [2.0.1] — 2026-07-09

### Added
- Native device save picker for exports on Android (choose folder and filename, like import)
- Automatic version sync across desktop, mobile, and Android builds
- App version shown in Settings

### Changed
- Export default destination is now "Choose on device" instead of app folder or share sheet

## [2.0.0] — 2026-07-09

### Added
- Cross-platform Ledger app (Electron desktop + Capacitor Android)
- Transactions, reports, import/export, backups, users, audit log
- English, Arabic (RTL), and French with Gregorian and Hijri calendars
- Mobile card-based UI, bulk actions, smart amount display
