// Checks what `npm publish` would ship, after `npm run build`:
// every entry point in the library's package.json is in the tarball, with the
// ESM markers builder-bob writes, and no tests, configs or old build output.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const dir = 'packages/react-native-quick-preview'
const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'))

// `npm pack` runs `prepare` (bob build) even with --ignore-scripts, and its
// log comes first on stdout; the JSON starts at the line that is just "[".
const stdout = execFileSync('npm', ['pack', '--dry-run', '--json', '--workspace', dir], {
  encoding: 'utf8',
})
const [pack] = JSON.parse(stdout.slice(stdout.search(/^\[$/m)))
const files = new Set(pack.files.map((file) => file.path))

const entryPoints = [
  pkg.main,
  pkg.module,
  pkg.types,
  pkg['react-native'],
  pkg.source,
  ...Object.values(pkg.exports['.']),
]
const required = [
  ...entryPoints.map((entry) => entry.replace(/^\.\//, '')),
  'lib/module/package.json',
  'lib/typescript/package.json',
]
const missing = [...new Set(required)].filter((file) => !files.has(file))
const unwanted = [...files].filter((file) =>
  /(^|\/)(__tests__|__mocks__|__fixtures__)\/|^dist\/|^(babel|jest)\.config|^jest-setup|^tsconfig|^\.eslintrc/.test(file),
)

for (const file of missing) console.error(`Missing from the package: ${file}`)
for (const file of unwanted) console.error(`Should not be published: ${file}`)
if (missing.length || unwanted.length) process.exit(1)

console.log(
  `${pack.name}@${pack.version}: ${pack.entryCount} files, ${(pack.size / 1024).toFixed(1)} kB packed. Entry points present, no tests or configs.`,
)
