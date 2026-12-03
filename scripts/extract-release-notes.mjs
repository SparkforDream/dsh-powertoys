#!/usr/bin/env node
/**
 * Extract release notes for a given git tag from CHANGELOG.md.
 * Zero external dependencies — shared by GitHub Actions (.github/workflows/release.yml)
 * and local release scripts.
 *
 * Usage:
 *   node scripts/extract-release-notes.mjs <tag> [--include v0.5.0,v0.5.1] [--changelog CHANGELOG.md] [--out notes.md]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function normalizeTag(tag) {
  return String(tag || '').trim().replace(/^v/i, '');
}

function parseChangelogSections(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections = new Map();
  let currentKey = null;
  let currentHeader = '';
  let currentSubtitle = '';
  let buffer = [];

  const flush = () => {
    if (currentKey !== null) {
      sections.set(currentKey, {
        header: currentHeader,
        subtitle: currentSubtitle,
        body: buffer.join('\n').trim(),
      });
    }
  };

  for (const line of lines) {
    const match = /^##\s+\[([^\]]+)\](.*)$/.exec(line);
    if (match) {
      flush();
      currentKey = normalizeTag(match[1]);
      currentHeader = match[1].trim();
      const rest = (match[2] || '').trim();
      const subMatch = /·\s*(.+)$/.exec(rest);
      currentSubtitle = subMatch ? subMatch[1].trim() : '';
      buffer = [];
    } else if (currentKey !== null) {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

const INSTALL_FOOTER = [
  '### 📦 安装与升级',
  '',
  '- **DSH 桌面端（推荐）**：设置 → 插件 → 添加插件，输入 `dsh-powertoys`（或 `github:SparkforDream/dsh-powertoys`）。',
  '- **Web 端 / CLI**：`dsh plugin --profile web add dsh-powertoys`',
  '- **完整更新日志**：见 [CHANGELOG.md](https://github.com/SparkforDream/dsh-powertoys/blob/main/CHANGELOG.md)',
].join('\n');

export function buildReleaseTitle(tag, { changelogPath = path.join(REPO_ROOT, 'CHANGELOG.md') } = {}) {
  const markdown = fs.readFileSync(changelogPath, 'utf8');
  const sections = parseChangelogSections(markdown);
  const main = sections.get(normalizeTag(tag));
  if (main && main.subtitle) return `${tag} · ${main.subtitle}`;
  return tag;
}

export function buildReleaseNotes(tag, { changelogPath = path.join(REPO_ROOT, 'CHANGELOG.md'), include = [] } = {}) {
  const markdown = fs.readFileSync(changelogPath, 'utf8');
  const sections = parseChangelogSections(markdown);
  const main = sections.get(normalizeTag(tag));
  if (!main || !main.body) return '';

  const parts = [main.body];
  for (const extraTag of include) {
    const extra = sections.get(normalizeTag(extraTag));
    if (extra && extra.body) {
      parts.push(`---\n\n#### 同步包含（${extra.header}）\n\n${extra.body}`);
    }
  }
  parts.push(INSTALL_FOOTER);
  return `${parts.join('\n\n')}\n`;
}

function parseArgs(argv) {
  let tag = '';
  let changelogPath = path.join(REPO_ROOT, 'CHANGELOG.md');
  let outPath = '';
  let titleOnly = false;
  const include = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--include' && i + 1 < argv.length) {
      include.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg === '--changelog' && i + 1 < argv.length) {
      changelogPath = path.resolve(argv[++i]);
    } else if (arg === '--out' && i + 1 < argv.length) {
      outPath = path.resolve(argv[++i]);
    } else if (arg === '--title') {
      titleOnly = true;
    } else if (!arg.startsWith('--') && !tag) {
      tag = arg;
    }
  }
  return { tag, changelogPath, outPath, include, titleOnly };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { tag, changelogPath, outPath, include, titleOnly } = parseArgs(process.argv.slice(2));
  if (!tag) {
    console.error('Usage: node scripts/extract-release-notes.mjs <tag> [--title] [--include <tags>] [--changelog <path>] [--out <path>]');
    process.exit(1);
  }
  if (titleOnly) {
    process.stdout.write(`${buildReleaseTitle(tag, { changelogPath })}\n`);
    process.exit(0);
  }
  const notes = buildReleaseNotes(tag, { changelogPath, include });
  if (outPath) {
    fs.writeFileSync(outPath, notes, 'utf8');
  } else {
    process.stdout.write(notes);
  }
}
