/**
 * Zero-dependency bundler for the browser half (`src/client/**` -> `lib/client.js`).
 *
 * Why a custom bundler instead of Rollup/esbuild:
 *   1. `dsh-powertoys` ships with zero runtime and zero dev dependencies so any
 *      contributor with Node >= 20 can build and test without `npm install`.
 *   2. DSH executes client plugins inside `window.__ModuleLoader__.load`, which
 *      expects a single self-contained file whose only external `require` is
 *      `react`.
 *
 * Static guards enforced on every build:
 *   - Every `.js` file under `src/client/` must appear in `MANIFEST` (no orphans).
 *   - Every relative `import` must reference an earlier entry in `MANIFEST`
 *     (strict DAG, no circular dependencies).
 *   - Every imported symbol must be exported by its target module.
 *   - No two modules may declare the same top-level binding.
 *   - The emitted bundle must parse cleanly with Node's JS parser (`vm.Script`).
 *
 * Usage:
 *   node scripts/build-client.mjs          # write lib/client.js
 *   node scripts/build-client.mjs --check  # exit 1 if lib/client.js is stale
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const srcRoot = join(root, 'src', 'client')
const outPath = join(root, 'lib', 'client.js')

/**
 * Explicit topological module order.
 * Add new modules here after their dependencies.
 */
export const MANIFEST = [
  'react.js',
  'constants.js',
  'format.js',
  'styles.js',
  'icons.js',
  'utils/tab-sync.js',
  'stores/turn-end.js',
  'stores/config.js',
  'stores/notify-bus.js',
  'stores/hub-bridge.js',
  'audio.js',
  'modules/explorer.js',
  'modules/reload.js',
  'modules/find.js',
  'modules/content-tools.js',
  'modules/export-md.js',
  'modules/duration.js',
  'modules/alert.js',
  'modules/turn-end.js',
  'modules/watchdog.js',
  'modules/composer-assist.js',
  'modules/snippets.js',
  'modules/reminders.js',
  'modules/remote-notify.js',
  'modules/hub.js',
  'modules/layout-flight.js',
  'components/layout-stage.js',
  'components/error-boundary.js',
  'settings.js',
  'index.js',
]

function walkJsFiles(dir, base = dir) {
  const found = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      found.push(...walkJsFiles(full, base))
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      found.push(relative(base, full).replace(/\\/g, '/'))
    }
  }
  return found.sort()
}

const IMPORT_RE = /^import\s+\{([\s\S]*?)\}\s+from\s+['"]([^'"]+)['"];?\s*\r?\n/gm
const EXPORT_DECL_RE = /^export\s+(?=(?:async\s+)?function\b|const\b|let\b|class\b)/gm
const TOP_DECL_RE = /^(?:export\s+)?(?:(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|(?:const|let|class)\s+([A-Za-z_$][\w$]*)|const\s+\{([^}]+)\}\s*=)/gm

function parseImportNames(specBlock) {
  return specBlock
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const m = part.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/)
      if (!m) throw new Error(`Unsupported import specifier: "${part}"`)
      if (m[2] && m[2] !== m[1]) {
        throw new Error(`Aliased imports are not supported by the flat bundler: "${part}"`)
      }
      return m[1]
    })
}

function collectDeclaredNames(source, exportedOnly) {
  const names = new Set()
  const re = new RegExp(TOP_DECL_RE.source, 'gm')
  let match
  while ((match = re.exec(source)) !== null) {
    const isExported = match[0].startsWith('export ')
    if (exportedOnly && !isExported) continue
    if (match[1]) names.add(match[1])
    else if (match[2]) names.add(match[2])
    else if (match[3]) {
      for (const token of match[3].split(',')) {
        const cleaned = token.trim().split(':')[0].trim()
        if (cleaned) names.add(cleaned)
      }
    }
  }
  return names
}

function indentBlock(text, spaces = 4) {
  const pad = ' '.repeat(spaces)
  // Keep multiline template literals (e.g. `const CSS = \`...\``) intact while
  // indenting regular code lines so `scripts/build-preview.mjs` can still slice
  // `const CSS = \`` .. `\n\`` cleanly.
  const lines = text.split('\n')
  const out = []
  let inCssTemplate = false
  for (const line of lines) {
    if (!inCssTemplate && line.startsWith('const CSS = `')) {
      inCssTemplate = true
      out.push(pad + line)
      continue
    }
    if (inCssTemplate) {
      out.push(line)
      if (line === '`') inCssTemplate = false
      continue
    }
    out.push(line.length === 0 ? '' : pad + line)
  }
  return out.join('\n')
}

export function buildClientSource() {
  const actualFiles = walkJsFiles(srcRoot)
  const manifestSet = new Set(MANIFEST)
  const orphans = actualFiles.filter(f => !manifestSet.has(f))
  if (orphans.length > 0) {
    throw new Error(`Unlisted client module(s) in src/client/: ${orphans.join(', ')}. Add them to MANIFEST in scripts/build-client.mjs.`)
  }
  const missing = MANIFEST.filter(f => !actualFiles.includes(f))
  if (missing.length > 0) {
    throw new Error(`Missing client module(s) declared in MANIFEST: ${missing.join(', ')}`)
  }

  const orderIndex = new Map(MANIFEST.map((f, idx) => [f, idx]))
  const exportsByFile = new Map()
  const globalDecls = new Map()
  const sections = []

  // react.js is special: it bridges host `require('react')` inside the factory.
  exportsByFile.set('react.js', new Set(['React', 'useCallback', 'useEffect', 'useMemo', 'useRef', 'useState']))

  for (const relFile of MANIFEST) {
    const absFile = join(srcRoot, relFile)
    const raw = readFileSync(absFile, 'utf8').replace(/\r\n/g, '\n')

    if (relFile === 'react.js') {
      continue
    }

    // 1. Validate all imports point to earlier entries in MANIFEST & exported symbols.
    const importRe = new RegExp(IMPORT_RE.source, 'gm')
    let m
    while ((m = importRe.exec(raw)) !== null) {
      const importedNames = parseImportNames(m[1])
      const specifier = m[2]
      if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
        throw new Error(`${relFile}: external import "${specifier}" is forbidden in browser bundle`)
      }
      const target = posix.normalize(posix.join(posix.dirname(relFile), specifier))
      if (!orderIndex.has(target)) {
        throw new Error(`${relFile}: import target "${specifier}" -> "${target}" is not in MANIFEST`)
      }
      if (orderIndex.get(target) >= orderIndex.get(relFile)) {
        throw new Error(`${relFile}: import "${target}" violates topological DAG order`)
      }
      const targetExports = exportsByFile.get(target)
      for (const sym of importedNames) {
        if (!targetExports || !targetExports.has(sym)) {
          throw new Error(`${relFile}: symbol "${sym}" is not exported by "${target}"`)
        }
      }
    }

    // 2. Collect exports and verify zero top-level name collisions across modules.
    const exported = collectDeclaredNames(raw, true)
    exportsByFile.set(relFile, exported)

    const allDeclared = collectDeclaredNames(raw, false)
    for (const sym of allDeclared) {
      if (globalDecls.has(sym)) {
        throw new Error(`Duplicate top-level symbol "${sym}" in ${relFile} (already declared in ${globalDecls.get(sym)})`)
      }
      globalDecls.set(sym, relFile)
    }

    // 3. Strip internal imports & export keywords for flat emission inside factory.
    const stripped = raw
      .replace(IMPORT_RE, '')
      .replace(EXPORT_DECL_RE, '')
      .replace(/^\n+/, '')
      .replace(/\n+$/, '')

    sections.push(`    // ==== src/client/${relFile} ====\n${indentBlock(stripped, 4)}`)
  }

  const header = `// SPDX-License-Identifier: AGPL-3.0-only
/**
 * dsh-powertoys — browser half (AUTO-GENERATED, DO NOT EDIT DIRECTLY).
 *
 * Edit the modular sources under \`src/client/\` and run \`npm run build\`
 * (\`node scripts/build-client.mjs\`) to regenerate this bundle.
 *
 * Eight PowerToys-style modular utilities, one package, each toggleable live
 * from Settings → DSH PowerToys without a page reload:
 *   1. 会话耗时徽章 (\`duration\`, header utilities)
 *   2. 工作区目录按钮 (\`explorer\`, header utilities)
 *   3. 会话内查找与大纲导航 (\`find\`, header utilities + shell.overlay + shortcut + Ctrl/Cmd+Shift+F)
 *   4. 一键导出纯净 Markdown (\`exportMd\`, header utilities)
 *   5. 刷新与进程控制菜单 (\`reload\`, header utilities)
 *   6. 需要确认时重复提醒 (\`alert\`, shell.overlay)
 *   7. 本轮结束提醒与电源动作 (\`turnEnd\`, composer + shell.overlay)
 *   8. 思考看门狗 (\`watchdog\`, read-only side-channel overlay)
 *
 * Nothing here imports anything: the shipped client bundle runs each plugin
 * inside \`window.__ModuleLoader__.load\`, where only \`require\` for a fixed set
 * of host modules is available.
 */
window.__ModuleLoader__.load({
  id: 'dsh-powertoys',
  factory: (require) => {
    const React = require('react')
    const { useCallback, useEffect, useMemo, useRef, useState } = React

`

  const footer = `

    // \`useSessionStatus\` arrives through the slot's standardProps, so the alert
    // needs no service of its own — \`slots\` is the whole dependency.
    return { apply, inject: ['slots'] }
  },
})
`

  const bundle = header + sections.join('\n\n') + footer

  // 4. Parse-check the emitted bundle before returning.
  new vm.Script(bundle, { filename: 'lib/client.js' })
  return bundle
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const checkOnly = process.argv.includes('--check')
  const built = buildClientSource()
  if (checkOnly) {
    const current = readFileSync(outPath, 'utf8').replace(/\r\n/g, '\n')
    if (current !== built) {
      console.error('lib/client.js is out of sync with src/client/**. Run `npm run build` to regenerate.')
      process.exit(1)
    }
    console.log(`OK: lib/client.js matches src/client/** (${MANIFEST.length} modules)`)
  } else {
    writeFileSync(outPath, built, 'utf8')
    console.log(`Built lib/client.js from ${MANIFEST.length} modules (${built.split('\n').length} lines)`)
  }
}
