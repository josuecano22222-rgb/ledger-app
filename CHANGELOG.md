# Changelog

All notable changes to Ledger are documented here. Bump the version in `package.json` before every release (`npm run version:patch`).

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
