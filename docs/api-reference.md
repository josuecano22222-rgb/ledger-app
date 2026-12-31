# API Reference

The renderer communicates with the main process through `window.api`, exposed by the preload script. All methods return a **Promise**.

## Response shape

```typescript
// Success
{ ok: true, ...payload }

// Failure
{ ok: false, error: string }
```

Authenticated calls require `{ token: string, ... }` where `token` is the session token from login.

---

## `api.auth`

| Method | Channel | Payload | Returns |
|--------|---------|---------|---------|
| `login` | `auth:login` | `{ username, password }` | `{ token, user }` |
| `logout` | `auth:logout` | `{ token }` | `{ ok: true }` |
| `currentUser` | `auth:current-user` | `{ token }` | `{ user }` |
| `changePassword` | `auth:change-password` | `{ token, currentPassword, newPassword }` | `{ ok: true }` |
| `registerUser` | `auth:register-user` | `{ token, fullName, username, password, role }` | `{ user }` |

### User object (sanitized)

```javascript
{
  id: number,
  fullName: string,
  username: string,
  role: 'administrator' | 'manager' | 'accountant' | 'viewer',
  isActive: boolean,
  lastLoginAt: string | null
}
```

---

## `api.users` (Administrator)

| Method | Channel | Payload |
|--------|---------|---------|
| `list` | `users:list` | `{ token }` → `{ users }` |
| `updateRole` | `users:update-role` | `{ token, userId, role }` |
| `setActive` | `users:deactivate` | `{ token, userId, isActive }` |

---

## `api.transactions`

| Method | Channel | Payload | Returns |
|--------|---------|---------|---------|
| `list` | `transactions:list` | `{ token, limit?, offset? }` | `{ transactions }` |
| `search` | `transactions:search` | `{ token, filters, limit?, offset? }` | `{ transactions, total, aggregates }` |
| `get` | `transactions:get` | `{ token, id }` | `{ transaction }` |
| `create` | `transactions:create` | `{ token, input }` | `{ transaction }` |
| `update` | `transactions:update` | `{ token, id, input }` | `{ transaction }` |
| `delete` | `transactions:delete` | `{ token, id }` | `{ ok: true }` |

### Transaction input

```javascript
{
  name: string,       // required
  amount: number,     // 0.01 – 999,999,999.99
  type: 'income' | 'expense',
  txDate: string,     // YYYY-MM-DD
  notes?: string,
  colorLabel?: string | null  // hex color
}
```

### Aggregates object

```javascript
{
  count: number,
  totalAmount: number,
  totalIncome: number,
  totalExpense: number,
  balance: number,
  avgAmount: number,
  maxAmount: number,
  minAmount: number
}
```

---

## `api.transactions` — Import / Export

| Method | Channel | Payload |
|--------|---------|---------|
| `importSelect` | `transactions:import-select` | `{ token }` → `{ file }` or `{ cancelled }` |
| `importPreview` | `transactions:import-preview` | `{ token, filePath, mapping, options }` |
| `importCommit` | `transactions:import-commit` | `{ token, filePath, mapping, options }` |
| `exportPreview` | `transactions:export-preview` | `{ token, filters, fields, format }` |
| `export` | `transactions:export` | `{ token, filters, fields, format, useSaveDialog? }` |

Formats: `csv`, `json`, `xml`. Field definitions in `src/shared/import-export-fields.js`.

---

## `api.dashboard`

| Method | Channel | Returns |
|--------|---------|---------|
| `summary` | `dashboard:summary` | `{ summary }` — totals, counts, recent, frequent names |
| `charts` | `dashboard:charts` | `{ charts }` — monthlyTrend, dailyTrend, typeBreakdown |

---

## `api.dailyTotals`

| Method | Channel | Payload |
|--------|---------|---------|
| `get` | `daily-totals:get` | `{ token, from?, to? }` → `{ dailyTotals: { from, to, rows, summary } }` |

Each row in `rows` is `{ date, dayOfWeek, income, expense, balance, count }`, covering every calendar day in `[from, to]` (zero-filled). When `from`/`to` are omitted, the Saturday–Friday week containing today is returned. Ranges are capped at 366 days.

---

## `api.audit`

| Method | Channel | Payload |
|--------|---------|---------|
| `list` | `audit:list` | `{ token, limit?, offset? }` → `{ entries }` |

---

## `api.reports`

| Method | Channel | Payload |
|--------|---------|---------|
| `generate` | `reports:generate` | `{ token, type, from?, to? }` |
| `statistics` | `reports:statistics` | `{ token }` |
| `insights` | `reports:insights` | `{ token }` |
| `export` | `reports:export` | `{ token, format, type, from?, to? }` |

Report types: `daily`, `weekly`, `monthly`, `quarterly`, `yearly`, `custom`.

---

## `api.settings`

| Method | Channel | Payload |
|--------|---------|---------|
| `get` | `settings:get` | `{ token }` → `{ settings }` |
| `update` | `settings:update` | `{ token, settings: { key: value, ... } }` |

---

## `api.backup` (Administrator)

| Method | Channel | Payload |
|--------|---------|---------|
| `create` | `backup:create` | `{ token }` → `{ filename, size, createdAt }` |
| `list` | `backup:list` | `{ token }` → `{ backups }` |
| `restore` | `backup:restore` | `{ token, filename }` → `{ requiresRestart }` |

---

## `api.recurring`

| Method | Channel | Payload |
|--------|---------|---------|
| `list` | `recurring:list` | `{ token }` |
| `create` | `recurring:create` | `{ token, input }` |
| `update` | `recurring:update` | `{ token, id, input }` |
| `delete` | `recurring:delete` | `{ token, id }` |
| `process` | `recurring:process` | `{ token }` — manually trigger due items |

---

## `api.notifications`

| Method | Channel | Payload |
|--------|---------|---------|
| `list` | `notifications:list` | `{ token }` → `{ notifications }` |

Notifications use `{ messageKey, params, currency? }` for i18n on the client.

---

## `api.presets`

| Method | Channel | Payload |
|--------|---------|---------|
| `list` | `presets:list` | `{ token }` → `{ presets }` |
| `save` | `presets:save` | `{ token, name, filters }` |
| `delete` | `presets:delete` | `{ token, id }` |

---

## Channel constants

All channel names are defined in `src/shared/ipc-channels.js` as the `IPC` object. Preload and main process import this module to stay in sync.

---

## Adding a new API endpoint

1. Add channel constant to `src/shared/ipc-channels.js`.
2. Implement service method in `src/main/services/`.
3. Register `ipcMain.handle` in the appropriate `ipc/*.js` file with `withUser` wrapper.
4. Expose method in `src/preload/index.js` under `api`.
5. Call from renderer via `window.api.*`.

Always check permissions in the **service layer**, not only in IPC or UI.
