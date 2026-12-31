# User Guide

This guide explains how to use Ledger from an end-user perspective.

---

## Getting started

### First login

1. Launch the application.
2. On the **Login** screen, enter your username and password.
3. If this is a fresh install, use the default credentials printed in the terminal when the app first ran (`admin` / `admin123`).
4. Go to **Settings → Change Password** and set a strong password (minimum 8 characters).

### Remembering login credentials

On the **Login** screen, press **Remember / remind me (save login)** if you want the app to keep your username and password permanently on this device instead of storing them elsewhere:

- Credentials are encrypted locally (AES-GCM with a key kept in the app's private device storage) and never leave the device.
- They are filled in automatically the next time the login screen appears; use the eye icon to reveal the password as a reminder.
- Press **Forget saved login** to remove the saved credentials at any time.
- If you change your password in **Settings → Change Password**, the remembered password is updated automatically.

### Navigation

The sidebar provides access to:

| Page | Purpose |
|------|---------|
| **Dashboard** | Overview of finances, charts, and insights |
| **Transactions** | Full transaction ledger with search and statements |
| **Daily Totals** | Daily income and expenditure by weekday and date |
| **Person Totals** | Income, expenses, and net balance grouped by person |
| **Reports** | Period reports with charts and export |
| **Audit** | Activity log (Manager and Administrator roles) |
| **Settings** | Company settings, users, backups, recurring items |

Use the **language switcher** at the bottom of the sidebar to switch between English, Arabic, and French. Arabic enables right-to-left layout and defaults to the Hijri calendar when no calendar preference is saved.

---

## Dashboard

The dashboard shows:

- **Total income**, **total expenses**, and **balance**
- **Period counts** — transactions today, this week, this month, this year
- **Charts** — monthly and daily income vs. expense trends
- **Insights** — automated messages (e.g. spending increases)
- **Recent transactions** — latest entries
- **Frequent names** — most common transaction names

Amounts are formatted using your **company currency** from Settings.

---

## Transactions

### Creating a transaction

1. Click **New Transaction**.
2. Fill in:
   - **Name** — person, vendor, or category label (autocomplete suggests existing names)
   - **Amount** — between 0.01 and 999,999,999.99
   - **Date** — Gregorian or Hijri picker (toggle above the date field)
   - **Type** — Income or Expense
   - **Color label** — optional visual tag
   - **Notes** — optional free text
3. Click **Create**.

### Editing and deleting

- Click the pencil icon to edit (requires **Accountant** role or higher).
- Click the trash icon to delete (requires **Manager** role or higher). Deletion is soft — records are hidden, not physically removed.

### Statement panel

The gold-bordered **Statement — Date Range** panel at the top is for running period statements:

1. Choose **Gregorian** or **Hijri** calendar mode.
2. Set **From** and **To** dates.
3. Optionally filter by **Person** — this lists names already used in your transactions (not system login accounts).
4. Click **Run Statement**.

The table and aggregate cards below update to show only matching transactions.

### Search and filters

- **Smart search** — searches name, notes, ID, and amount in one box.
- **Quick date chips** — Today, This Week, This Month, This Year.
- **Advanced filters** — type, transaction ID, color, date preset, name matching, notes keywords, amount conditions, sort order.
- **Saved presets** — save the current filter set with a name and reload it later.
- **Active filter chips** — click any chip to remove that filter.

### Import and export

Available from the toolbar on the Transactions page (permission-dependent):

**Import**

1. Click **Import** and select a CSV, JSON, or XML file.
2. Map file columns to Ledger fields (auto-suggested where possible).
3. Preview rows and fix validation errors.
4. Commit the import.

**Export**

1. Click **Export** — current filters apply to the export set.
2. Choose format (CSV, JSON, XML) and fields.
3. Preview, then save the file.

---

## Daily Totals

The **Daily Totals** tab shows one row per day with the **day of the week** (Saturday → Friday), the **date**, **total income**, and **total expenditure** for that day, plus the day's net balance. Days without transactions are shown with zero totals.

- **Week mode** (default): displays the current Saturday–Friday week. Use the arrow buttons for previous/next week, **This week** to return, or **Go to date** to jump to the week containing a specific date.
- **Date range mode**: choose a preset or custom from/to range to list every day in that period with the same daily totals.
- Period summary cards show total income, total expenditure, net balance, and transaction count for the displayed days.
- Dates follow your **Gregorian/Hijri** calendar preference and the weekday names follow your language.
- **Export** (Manager+) — downloads an Excel workbook of the displayed rows (weekday, date, income, expenditure, net balance, count) with localized headers; on Android you can choose the save location on the device.

---

## Reports

1. Select a **report type**: Daily, Weekly, Monthly, Quarterly, Yearly, or Custom.
2. For **Custom**, use the Hijri/Gregorian toggle and date range pickers.
3. Click **Generate**.

The report shows:

- Summary totals (income, expenses, net, average, count)
- **Period comparison** (weekly, monthly, yearly) with growth percentage
- **Daily breakdown** bar chart
- **Transaction detail** table

**Export** (Manager+) — CSV, JSON, or XML. **Print** opens a print-friendly view.

---

## Settings

### Company (Administrator)

- Company name
- **Currency** — 40 ISO codes; controls how amounts display app-wide
- Theme — Dark or Light
- Fiscal year start (MM-DD)
- Backup schedule preference

### Change password

Any user can change their own password.

### User management (Administrator)

- View all users
- Create new users with role assignment
- Change roles
- Deactivate accounts

### Backups (Administrator)

- **Create backup** — copies the database to the backups folder
- **Restore** — replaces the live database (app restart recommended)
- A safety backup is created automatically before restore

### Recurring transactions

Define templates that auto-generate transactions on schedule:

- Frequencies: daily, weekly, monthly, quarterly, yearly
- Set the next run date
- Due items are processed automatically on app startup (admin session)

---

## Audit log

Visible to **Manager** and **Administrator** roles. Lists:

- Who performed each action
- Action type (login, transaction created, backup restored, etc.)
- Entity affected
- Timestamp

---

## Calendars and localization

### Gregorian vs. Hijri

- Toggle appears on the statement panel, transaction date field, and custom report dates.
- The database always stores **Gregorian ISO dates** (`YYYY-MM-DD`).
- Hijri mode converts for display and input only.
- Transaction table dates follow your selected calendar preference.
- Arabic locale defaults to Hijri when you have not chosen a calendar yet.

### Languages

| Code | Language | Direction | Default currency display |
|------|----------|-----------|--------------------------|
| `en` | English | LTR | USD (or company setting) |
| `ar` | Arabic | RTL | SAR (or company setting) |
| `fr` | French | LTR | EUR (or company setting) |

Company currency from Settings overrides locale defaults for amount formatting.

---

## Roles and permissions

| Permission | Administrator | Manager | Accountant | Viewer |
|------------|:---:|:---:|:---:|:---:|
| View transactions | ✓ | ✓ | ✓ | ✓ |
| Create transactions | ✓ | ✓ | ✓ | |
| Edit transactions | ✓ | ✓ | ✓ | |
| Delete transactions | ✓ | ✓ | | |
| View reports | ✓ | ✓ | ✓ | ✓ |
| Export reports | ✓ | ✓ | ✓ | |
| View audit log | ✓ | ✓ | | |
| Manage users | ✓ | | | |
| Manage settings & backups | ✓ | | | |

---

## Notifications

The bell icon in the sidebar shows system notifications (e.g. spending alerts, recurring reminders). Dismiss or act on them from the dropdown.

---

## Tips

- Use **consistent transaction names** — they appear in the statement person filter and autocomplete.
- **Save filter presets** for reports you run regularly (e.g. monthly by person).
- **Back up** before bulk imports or restores.
- Large amounts use compact notation in tables; hover for the full formatted value.
