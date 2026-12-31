# Production builds

Complete guide for shipping Ledger on all platforms.

## One-command preparation

```bash
npm install
npm run prepare:production
```

This syncs Android version numbers from `package.json` and regenerates all platform icons from `build/icon-source.png`.

## Desktop (Windows / Linux / macOS)

```bash
npm run build:win      # NSIS installer → dist/desktop/
npm run build:linux    # AppImage + .deb
npm run build:mac      # DMG (macOS only)
npm run build:desktop  # All three platforms
```

| Platform | Output |
|----------|--------|
| Windows | `dist/desktop/Ledger-2.0.1-win-x64.exe` |
| Linux | `dist/desktop/Ledger-2.0.1-linux-x64.AppImage` + `.deb` |
| macOS | `dist/desktop/Ledger-2.0.1-mac-x64.dmg` |

Icons: `build/icon.ico` (Windows), `build/icon.icns` (macOS), `build/icon.png` (Linux).

## Android

### Debug APK (unsigned, for testing)

```bash
npm run build:android:debug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Release APK (production)

1. Create a signing keystore (once):

```bash
keytool -genkey -v -keystore android/ledger-release.keystore -alias ledger -keyalg RSA -keysize 2048 -validity 10000
```

2. Copy `android/keystore.properties.example` → `android/keystore.properties` and fill in passwords.

3. Build:

```bash
npm run build:android
```

Output: `android/app/build/outputs/apk/release/app-release.apk`

### Play Store (AAB)

```bash
npm run build:android:bundle
```

Output: `android/app/build/outputs/bundle/release/app-release.aab`

## Icons

| File | Purpose |
|------|---------|
| `build/icon-source.png` | Master 1024×1024 artwork |
| `build/icon.png` | Electron / Linux (512px) |
| `build/icon.ico` | Windows installer + shortcuts |
| `build/icon.icns` | macOS DMG |
| `android/.../mipmap-*/` | Android launcher icons |
| `public/favicon-*.png` | Web / mobile favicon |

Regenerate after changing the master icon:

```bash
npm run icons
```

## Versioning

**Bump the version before every release.** `package.json` is the single source of truth.

```bash
npm run version:patch   # 2.0.1 → 2.0.2 (bug fixes, small updates)
npm run version:minor   # 2.0.1 → 2.1.0 (new features)
npm run version:major   # 2.0.1 → 3.0.0 (breaking changes)
```

Each bump updates:

| Target | Field |
|--------|-------|
| `package.json` | `version` |
| Android `build.gradle` | `versionCode`, `versionName` |
| `src/shared/app-version.js` | `APP_VERSION` (shown in Settings) |

Desktop installers pick up the version from `package.json` automatically (`Ledger-2.0.1-win-x64.exe`).

`prebuild` and `prebuild:mobile` hooks run `version:sync` automatically so builds always match `package.json`. Manual sync:

```bash
npm run version:sync
```

Android `versionCode` is derived automatically (`2.0.1` → `20001`).

## Full production build

```bash
npm run build:production
```

Builds desktop installers for all platforms and the signed Android release APK (when keystore is configured).

## Checklist before shipping

- [ ] Bump version: `npm run version:patch` (or minor/major)
- [ ] Update `CHANGELOG.md`
- [ ] Set `android/keystore.properties` for signed Android builds
- [ ] Run `npm run prepare:production`
- [ ] Test offline on a real Android device (airplane mode)
- [ ] Test Windows installer on a clean machine
- [ ] Verify app icon on home screen, taskbar, and installer
