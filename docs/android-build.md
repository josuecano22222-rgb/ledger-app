# Ledger Android build

## Offline-first

The Android app is designed to run **completely offline**:

- No `INTERNET` permission in the manifest
- Network security config blocks cleartext traffic
- All fonts, UI, and the SQLite WASM binary are bundled in the APK
- Database and backups live in app-private storage only

## Requirements

- Android Studio (latest)
- Android SDK 34+
- **JDK 17** (recommended) or JDK 21

If Gradle reports `Unsupported class file major version`, your JDK is too new for the Gradle version. Either:

1. Install JDK 17 and set `JAVA_HOME` to it, or
2. Use Android Studio's embedded JDK (File → Settings → Build → Gradle → Gradle JDK)

## Build commands

```bash
npm run cap:android
cd android
./gradlew assembleDebug    # Windows: gradlew.bat assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`
