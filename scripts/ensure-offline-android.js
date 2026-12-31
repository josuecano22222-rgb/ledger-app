/**
 * Ensures the Android manifest stays offline-only (no INTERNET permission).
 * Run automatically after `cap sync android`.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const manifestPath = path.join(__dirname, '../android/app/src/main/AndroidManifest.xml')

let xml = fs.readFileSync(manifestPath, 'utf8')
const before = xml

xml = xml.replace(/\s*<uses-permission[^>]*android\.permission\.INTERNET[^>]*\/>\s*/g, '\n')

if (!xml.includes('networkSecurityConfig')) {
  xml = xml.replace(
    '<application',
    `<application\n        android:usesCleartextTraffic="false"\n        android:networkSecurityConfig="@xml/network_security_config"`
  )
}

if (xml !== before) {
  fs.writeFileSync(manifestPath, xml)
  console.log('[android] removed INTERNET permission — app remains fully offline')
}
