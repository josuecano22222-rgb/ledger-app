import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'

const type = process.argv[2] ?? 'patch'
const root = path.dirname(fileURLToPath(import.meta.url)) + '/..'
const pkgPath = path.join(root, 'package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const [major, minor, patch] = pkg.version.split('.').map(Number)

let next
if (type === 'major') next = `${major + 1}.0.0`
else if (type === 'minor') next = `${major}.${minor + 1}.0`
else if (type === 'patch') next = `${major}.${minor}.${patch + 1}`
else {
  console.error(`[version] unknown bump type "${type}" — use patch, minor, or major`)
  process.exit(1)
}

const prev = pkg.version
pkg.version = next
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
console.log(`[version] bumped ${prev} → ${next}`)

const sync = spawnSync('node', ['scripts/sync-version.js'], { cwd: root, stdio: 'inherit', shell: true })
process.exit(sync.status ?? 1)
