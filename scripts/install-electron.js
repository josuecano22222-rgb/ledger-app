/**
 * Reliable Electron binary installer for Windows/macOS/Linux.
 * The stock electron/install.js can exit before async extract finishes on some setups;
 * this script downloads, extracts, verifies electron.exe, and writes path.txt.
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)

function getPaths() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const electronDir = path.join(root, 'node_modules', 'electron')
  const pkgPath = path.join(electronDir, 'package.json')

  if (!fs.existsSync(pkgPath)) {
    throw new Error(
      'electron package is missing. Run `npm install` first (do not delete node_modules/electron without reinstalling).'
    )
  }

  const { version } = require(pkgPath)
  const dist = path.join(electronDir, 'dist')
  const executable = process.platform === 'win32' ? 'electron.exe' : 'electron'

  return { electronDir, dist, version, executable, exePath: path.join(dist, executable) }
}

function rmDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

async function downloadZip(version) {
  const { downloadArtifact } = require('@electron/get')
  return downloadArtifact({
    version,
    artifactName: 'electron',
    platform: process.platform,
    arch: process.arch,
    force: true
  })
}

function extractZipWindows(zipPath, destDir) {
  // Expand-Archive requires .zip extension; copy if needed.
  let archive = zipPath
  let tempZip = null

  if (!zipPath.toLowerCase().endsWith('.zip')) {
    tempZip = path.join(destDir, '..', `_electron-${Date.now()}.zip`)
    fs.copyFileSync(zipPath, tempZip)
    archive = tempZip
  }

  const psScript = [
    '$ErrorActionPreference = "Stop"',
    `$archive = '${archive.replace(/'/g, "''")}'`,
    `$dest = '${destDir.replace(/'/g, "''")}'`,
    'Expand-Archive -LiteralPath $archive -DestinationPath $dest -Force'
  ].join('; ')

  const result = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
    { stdio: 'inherit', windowsHide: true }
  )

  if (tempZip) {
    try {
      fs.unlinkSync(tempZip)
    } catch {
      /* ignore */
    }
  }

  if (result.status !== 0) {
    throw new Error(`PowerShell Expand-Archive failed (exit ${result.status})`)
  }
}

async function extractZipUnix(zipPath, destDir) {
  const extract = require('extract-zip')
  await extract(zipPath, { dir: destDir })
}

async function installElectron() {
  const { electronDir, dist, version, executable, exePath } = getPaths()

  if (fs.existsSync(exePath) && fs.existsSync(path.join(electronDir, 'path.txt'))) {
    console.log(`[electron] already installed v${version}`)
    return
  }

  console.log(`[electron] downloading v${version} for ${process.platform}-${process.arch}…`)
  const zipPath = await downloadZip(version)
  console.log(`[electron] archive: ${zipPath}`)

  // Remove partial/corrupt dist (e.g. only locales/ folder left from failed extract).
  rmDir(dist)
  fs.mkdirSync(dist, { recursive: true })

  console.log(`[electron] extracting to ${dist}…`)
  if (process.platform === 'win32') {
    extractZipWindows(zipPath, dist)
  } else {
    await extractZipUnix(zipPath, dist)
  }

  if (!fs.existsSync(exePath)) {
    const top = fs.existsSync(dist) ? fs.readdirSync(dist) : []
    throw new Error(
      `Electron binary missing after extract.\n` +
        `  expected: ${exePath}\n` +
        `  dist contains: ${top.join(', ') || '(empty)'}\n` +
        `  If dist is nearly empty, Windows Defender may be quarantining electron.exe — add a folder exclusion for this project.`
    )
  }

  fs.writeFileSync(path.join(electronDir, 'path.txt'), executable)
  fs.writeFileSync(path.join(dist, 'version'), version)
  console.log(`[electron] installed v${version} → ${exePath}`)
}

installElectron().catch((err) => {
  console.error('[electron] install failed:', err.message || err)
  process.exit(1)
})
