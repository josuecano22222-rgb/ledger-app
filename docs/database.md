# Database

Ledger uses a single **SQLite** database file with **WAL journaling** and **foreign keys** enabled.

---

## File location

| Platform | Path |
|----------|------|
| Windows | `%APPDATA%\ledger-app\ledger.db` |
| macOS | `~/Library/Application Support/ledger-app/ledger.db` |
| Linux | `~/.config/ledger-app/ledger.db` |

Backups are stored in a `backups/` subdirectory under the same `userData` folder.

Set `LEDGER_DB` environment variable to point the seed script at a specific file.

---

## Migrations

Migrations live in `src/main/db/migrations/` and are applied automatically on startup by `migrate.js`. Applied versions are tracked in a `migrations` table.

| ID | Name | Description |
|----|------|-------------|
| 1 | `initial_schema` | Users, transactions, audit_log, sessions |
| 2 | `extended_features` | app_settings, recurring_transactions, filter_presets |
| 3 | `default_light_theme` | Theme default adjustment |

To add a migration:

1. Create `src/main/db/migrations/00N_description.js` exporting `{ id, name, up }`.
2. Implement `up(db)` with `db.exec()` or prepared statements.
3. Restart the app — migration runs once.

---

## Schema

### `users`

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | Auto-increment |
| `full_name` | TEXT | Display name |
| `username` | TEXT UNIQUE | Login identifier |
| `password_hash` | TEXT | bcrypt hash |
| `role` | TEXT | `administrator`, `manager`, `accountant`, `viewer` |
| `is_active` | INTEGER | 1 = active |
| `created_at` | TEXT | ISO datetime |
| `last_login_at` | TEXT | Nullable |

### `transactions`

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `name` | TEXT | Person, vendor, or label (indexed) |
| `amount` | REAL | Positive value; type determines sign in UI |
| `type` | TEXT | `income` or `expense` |
| `tx_date` | TEXT | Gregorian `YYYY-MM-DD` (indexed) |
| `notes` | TEXT | Default `''` |
| `color_label` | TEXT | Hex color or NULL |
| `created_by` | INTEGER FK → users | Who recorded the entry |
| `created_at` | TEXT | |
| `updated_at` | TEXT | |
| `is_deleted` | INTEGER | Soft delete flag (0 = active) |

**Indexes:** `tx_date`, `name`, `amount`, `type`

### `audit_log`

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `user_id` | INTEGER FK | Nullable for system actions |
| `action` | TEXT | e.g. `transaction_created`, `login` |
| `entity_type` | TEXT | e.g. `transaction`, `user`, `system` |
| `entity_id` | INTEGER | Nullable |
| `old_value` | TEXT | JSON snapshot |
| `new_value` | TEXT | JSON snapshot |
| `created_at` | TEXT | |

### `sessions`

| Column | Type | Notes |
|--------|------|-------|
| `token` | TEXT PK | 64-char hex |
| `user_id` | INTEGER FK | |
| `created_at` | TEXT | |
| `expires_at` | TEXT | 12-hour TTL from creation |

### `app_settings`

Key-value store for company configuration.

| Default key | Default value |
|-------------|---------------|
| `company_name` | Ledger Corp |
| `company_logo` | (empty) |
| `currency` | USD |
| `fiscal_year_start` | 01-01 |
| `theme` | light |
| `backup_schedule` | weekly |
| `session_timeout_hours` | 12 |
| `locale` | en |

### `recurring_transactions`

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `name`, `amount`, `type` | | Same semantics as transactions |
| `notes`, `color_label` | | Optional |
| `frequency` | TEXT | daily, weekly, monthly, quarterly, yearly |
| `next_date` | TEXT | Next scheduled run (Gregorian) |
| `is_active` | INTEGER | |
| `created_by` | INTEGER FK | |

### `filter_presets`

| Column | Type | Notes |
|--------|------|-------|
| `id` | INTEGER PK | |
| `user_id` | INTEGER FK | Owner |
| `name` | TEXT | User-defined label |
| `filters` | TEXT | JSON-serialized filter object |

---

## Search and filters

Transaction search is built dynamically in `transactions-repository.js` → `buildSearchClause()`.

Supported filter keys:

| Filter | Behavior |
|--------|----------|
| `query` | LIKE on name, notes, id, amount |
| `txId` | Exact ID |
| `type` | `income` or `expense` |
| `colorLabel` | Exact color hex |
| `person` | Exact match on `name` (statement filter) |
| `createdBy` | Legacy: filter by `created_by` user ID |
| `datePreset` | today, this_week, last_month, etc. |
| `dateFrom` / `dateTo` | Custom Gregorian range |
| `name` + `nameOp` | starts, ends, contains, exact |
| `notesKeyword` + `notesMode` | AND/OR keyword match in notes |
| `amountOp` | eq, gt, lt, between |
| `sortBy` / `sortDir` | date, amount, name, id, created |

Aggregates (count, totals, balance, min/max, avg) are computed in the same query pass.

---

## Soft delete

Transactions are never physically deleted. `is_deleted = 1` hides them from all queries. Audit log retains the full record of the deletion.

---

## First-run seeding

If the `users` table is empty, `connection.js` inserts the owner account:

- Username: `admin`
- Password: none. A random, unusable hash is stored and the `owner_setup_required` flag is set in `app_settings`
- Role: `administrator`
- `must_change_password = 1`

The owner sets the real password on the first-run setup screen (`authService.setupOwner`). Accounts that still use the pre-2.13.0 default password are flagged `must_change_password = 1` at startup and at login, and no session is issued until a new password is chosen.

## Pre-migration backups

Before any pending migration runs, `connection.js` writes a consistent copy of the database to `backups/pre-migration-<timestamp>.db` (WAL contents included). If the backup cannot be written, the failure is logged and the migration still runs.
