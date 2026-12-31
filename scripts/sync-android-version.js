import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import path from 'path'

const root = path.dirname(fileURLToPath(import.meta.url))
spawnSync('node', ['sync-version.js'], { cwd: root, stdio: 'inherit', shell: true })
