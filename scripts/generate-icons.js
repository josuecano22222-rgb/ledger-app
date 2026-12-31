/**
 * Generates production icons for Electron (Win/Mac/Linux) and Android.
 * Source: build/icon-source.png (1024×1024 recommended)
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import sharp from 'sharp'
import png2icons from 'png2icons'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const source = path.join(root, 'build', 'icon-source.png')
const buildDir = path.join(root, 'build')
const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res')
const publicDir = path.join(root, 'public')

const BRAND_BG = '#0B0E14'

const ANDROID_LAUNCHER = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192
}

const ANDROID_FOREGROUND = {
  'drawable-mdpi': 108,
  'drawable-hdpi': 162,
  'drawable-xhdpi': 216,
  'drawable-xxhdpi': 324,
  'drawable-xxxhdpi': 432
}

async function resizePng(input, output, size, padding = 0) {
  const inner = Math.max(1, size - padding * 2)
  const buffer = await sharp(input)
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite([{ input: buffer, gravity: 'centre' }])
    .png()
    .toFile(output)
}

async function writeSolidPng(output, size, color) {
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: color
    }
  })
    .png()
    .toFile(output)
}

async function generateElectronIcons() {
  const png512 = path.join(buildDir, 'icon.png')
  await resizePng(source, png512, 512, 48)

  const png1024 = path.join(buildDir, 'icon-1024.png')
  await sharp(source).resize(1024, 1024).png().toFile(png1024)

  const input = fs.readFileSync(source)
  const ico = png2icons.createICO(input, png2icons.BICUBIC, 0, true)
  const icns = png2icons.createICNS(input, png2icons.BICUBIC, 0)

  if (ico) fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico)
  if (icns) fs.writeFileSync(path.join(buildDir, 'icon.icns'), icns)

  console.log('[icons] electron: icon.png, icon.ico, icon.icns')
}

async function generateAndroidIcons() {
  for (const [folder, size] of Object.entries(ANDROID_LAUNCHER)) {
    const dir = path.join(androidRes, folder)
    fs.mkdirSync(dir, { recursive: true })
    await resizePng(source, path.join(dir, 'ic_launcher.png'), size, Math.round(size * 0.08))
    await resizePng(source, path.join(dir, 'ic_launcher_round.png'), size, Math.round(size * 0.08))
  }

  for (const [folder, size] of Object.entries(ANDROID_FOREGROUND)) {
    const dir = path.join(androidRes, folder)
    fs.mkdirSync(dir, { recursive: true })
    await resizePng(source, path.join(dir, 'ic_launcher_foreground.png'), size, Math.round(size * 0.18))
  }

  console.log('[icons] android: mipmap + adaptive foreground')
}

async function generateWebIcons() {
  fs.mkdirSync(publicDir, { recursive: true })
  await resizePng(source, path.join(publicDir, 'favicon-32.png'), 32, 2)
  await resizePng(source, path.join(publicDir, 'favicon-192.png'), 192, 16)
  await resizePng(source, path.join(publicDir, 'apple-touch-icon.png'), 180, 14)
  console.log('[icons] web: favicon + apple-touch-icon')
}

async function main() {
  if (!fs.existsSync(source)) {
    console.error('Missing build/icon-source.png — add a 1024×1024 master icon first.')
    process.exit(1)
  }

  fs.mkdirSync(buildDir, { recursive: true })
  await generateElectronIcons()
  await generateAndroidIcons()
  await generateWebIcons()
  console.log('[icons] done')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
