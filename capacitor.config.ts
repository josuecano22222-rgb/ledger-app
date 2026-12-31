import { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.ledgerapp.mobile',
  appName: 'Ledger',
  webDir: 'dist/mobile',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B0E14',
    webContentsDebuggingEnabled: false
  },
  server: {
    androidScheme: 'https'
  }
}

export default config
