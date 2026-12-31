# Ledger Documentation

Complete documentation for the Ledger financial management system.

## Contents

| Document | Audience | Description |
|----------|----------|-------------|
| [User Guide](user-guide.md) | End users | Screens, workflows, roles, calendars, import/export |
| [Developer Guide](developer-guide.md) | Developers | Setup, conventions, extending the app |
| [Architecture](architecture.md) | Developers | Electron process model, layers, security, i18n |
| [Database](database.md) | Developers / DBAs | Schema, migrations, filters, data paths |
| [API Reference](api-reference.md) | Developers | `window.api` and IPC channel reference |

## Quick links

- [Main README](../README.md) — install, build, project overview
- Source entry points:
  - Main: `src/main/index.js`
  - Preload: `src/preload/index.js`
  - Renderer: `src/renderer/src/app/main.jsx`
  - Shared permissions: `src/shared/permissions.js`
  - IPC channels: `src/shared/ipc-channels.js`
