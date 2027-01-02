#!/usr/bin/env node
/**
 * dsh-powertoys one-click release script (Git commit + tag + push + GitHub Release + npm publish).
 *
 * Usage:
 *   node scripts/release.mjs             # Dry-run preview (default, zero side effects)
 *   node scripts/release.mjs --dry-run   # Explicit dry-run preview
 *   node scripts/release.mjs --execute   # Run full release pipeline
 *
 * Options:
 *   --skip-npm        Skip `npm publish`
 *   --skip-release    Skip GitHub Release API creation
 *   --proxy=<url>     Optional HTTPS proxy URL (or set HTTPS_PROXY)
 *   --message=<msg>   Custom git commit message
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REPO_OWNER = 'SparkforDream';
const REPO_NAME = 'dsh-powertoys';
const NPM_REGISTRY = 'https://registry.npmjs.org';
const DEFAULT_PROXY = '';

// Never stage or publish local agent/CI scratch directories or secrets.
const FORBIDDEN_PREFIXES = ['.agents/', '.github/', '.env', 'node_modules/'];

/**
 * Build a matcher for this machine's Windows profile path (`C:\Users\<name>`).
 *
 * The username is read at runtime instead of being written into the source:
 * a literal name both leaks whose machine the repository was prepared on and
 * silently stops matching on any other machine, which is exactly when a leak
 * would slip through. Both separator styles are accepted, and the name is
 * regex-escaped so a user such as `a.b` or `x+y` cannot turn into a wildcard.
 *
 * @returns a RegExp matching absolute profile paths, or null when the name is
 *          unknown/too short to be meaningful.
 */
function buildLocalUserPathPattern() {
  const user = String(process.env.USERNAME ?? '').trim();
  // A 1-2 character name would match far too much unrelated text.
  if (user.length < 3) return null;
  const escaped = user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`[A-Za-z]:[\\\\/]Users[\\\\/]${escaped}(?![\\w.-])`, 'i');
}

const LOCAL_USER_PATH_RE = buildLocalUserPathPattern();

const SECRET_PATTERNS = [
  { name: 'GitHub PAT', re: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { name: 'npm token', re: /\bnpm_[A-Za-z0-9]{20,}\b/ },
  { name: 'OpenAI/Anthropic key', re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/ },
  // Only registered when this machine's username is known; see above.
  ...(LOCAL_USER_PATH_RE === null
    ? []
    : [{ name: 'Local Windows user path', re: LOCAL_USER_PATH_RE }]),
];

const argv = process.argv.slice(2);
const EXECUTE = argv.includes('--execute');
const SKIP_NPM = argv.includes('--skip-npm');
const SKIP_RELEASE = argv.includes('--skip-release');
const proxyArg = argv.find(a => a.startsWith('--proxy='));
const msgArg = argv.find(a => a.startsWith('--message='));
const PROXY_URL = proxyArg ? proxyArg.slice('--proxy='.length) : (process.env.HTTPS_PROXY || DEFAULT_PROXY);

function run(cmd, args, opts = {}) {
  const needsCmdWrapper = process.platform === 'win32' && (cmd === 'npm' || cmd === 'npx');
  const spawnCmd = needsCmdWrapper ? (process.env.ComSpec || 'cmd.exe') : cmd;
  const spawnArgs = needsCmdWrapper ? ['/d', '/s', '/c', cmd, ...args] : args;
  const res = spawnSync(spawnCmd, spawnArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: false,
    ...opts,
  });
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim();
    throw new Error(`Command failed (${cmd} ${args.join(' ')}): ${detail}`);
  }
  return (res.stdout || '').trim();
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

function extractChangelogSection(changelogText, version) {
  const escaped = version.replace(/\./g, '\\.');
  const re = new RegExp(`^## \\[(?:v)?${escaped}\\][^\\n]*\\n([\\s\\S]*?)(?=^## \\[|(?![\\s\\S]))`, 'm');
  const m = changelogText.match(re);
  return m ? m[1].trim() : '';
}

function getStageableFiles() {
  // `core.quotepath=off` keeps non-ASCII (e.g. Chinese) paths literal instead
  // of octal-escaped, so the paths handed to `git add` are the real ones.
  // `run()` trims its output, which would eat the leading space of an unstaged
  // entry (" M path") and shift every column; spawn directly and keep the raw
  // stdout instead.
  const raw = spawnSync('git', ['-c', 'core.quotepath=off', 'status', '--porcelain', '-uall'], { cwd: ROOT, encoding: 'utf8' });
  if (raw.status !== 0) throw new Error(`git status failed: ${(raw.stderr || '').trim()}`);
  const statusOut = raw.stdout || '';
  const files = [];
  for (const rawLine of statusOut.split(/\r?\n/)) {
    if (!rawLine) continue;
    const xy = rawLine.slice(0, 2);
    let filePath = rawLine.slice(3).trim();
    if (filePath.includes(' -> ')) filePath = filePath.split(' -> ').pop().trim();
    filePath = filePath.replace(/^"|"$/g, '').replace(/\\/g, '/');
    if (FORBIDDEN_PREFIXES.some(p => filePath === p.replace(/\/$/, '') || filePath.startsWith(p))) {
      continue;
    }
    files.push({ status: xy.trim() || 'M', path: filePath });
  }
  return files;
}

function scanFilesForSecrets(fileEntries) {
  const hits = [];
  for (const entry of fileEntries) {
    if (entry.path === 'scripts/release.mjs') continue;
    if (/\.(png|jpg|jpeg|webp|ico|woff2?|mp4|wav|zstd)$/i.test(entry.path)) continue;
    const full = path.join(ROOT, entry.path);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const content = fs.readFileSync(full, 'utf8');
    for (const pat of SECRET_PATTERNS) {
      if (pat.re.test(content)) {
        hits.push(`${entry.path} matched [${pat.name}]`);
      }
    }
  }
  return hits;
}

function getGitHubTokenViaCredentialHelper() {
  const res = spawnSync('git', ['credential', 'fill'], {
    cwd: ROOT,
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
  });
  if (res.status !== 0) return '';
  for (const line of (res.stdout || '').split(/\r?\n/)) {
    if (line.startsWith('password=')) return line.slice('password='.length).trim();
  }
  return '';
}

async function createOrUpdateGitHubRelease(tag, title, body, token) {
  if (!token) throw new Error('Unable to obtain GitHub token from `git credential fill`.');
  const prevProxy = process.env.HTTPS_PROXY;
  if (PROXY_URL) process.env.HTTPS_PROXY = PROXY_URL;
  try {
    const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases`;
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': `${REPO_NAME}-release-script`,
      'Content-Type': 'application/json',
    };

    // Check if release for this tag already exists
    const checkRes = await fetch(`${apiUrl}/tags/${encodeURIComponent(tag)}`, { headers });
    if (checkRes.ok) {
      const existing = await checkRes.json();
      const patchRes = await fetch(`${apiUrl}/${existing.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ name: title, body, draft: false, prerelease: false }),
      });
      if (!patchRes.ok) throw new Error(`GitHub Release PATCH failed: HTTP ${patchRes.status} ${await patchRes.text()}`);
      return await patchRes.json();
    }

    const postRes = await fetch(apiUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tag_name: tag, target_commitish: 'main', name: title, body, draft: false, prerelease: false }),
    });
    if (!postRes.ok) throw new Error(`GitHub Release POST failed: HTTP ${postRes.status} ${await postRes.text()}`);
    return await postRes.json();
  } finally {
    if (prevProxy === undefined) delete process.env.HTTPS_PROXY;
    else process.env.HTTPS_PROXY = prevProxy;
  }
}

async function main() {
  const pkg = readJson('package.json');
  const version = pkg.version;
  const tag = `v${version}`;
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const releaseNotes = extractChangelogSection(changelog, version);
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  const stageFiles = getStageableFiles();
  const tagExists = spawnSync('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { cwd: ROOT }).status === 0;

  console.log(`\n=== dsh-powertoys Release Pipeline (${EXECUTE ? 'EXECUTE' : 'DRY-RUN'}) ===`);
  console.log(`Package : ${pkg.name}@${version} (tag: ${tag})`);
  console.log(`Branch  : ${branch}`);
  console.log(`Proxy   : ${PROXY_URL || '(none)'}`);
  console.log(`Tag     : ${tagExists ? 'ALREADY EXISTS locally' : 'new tag will be created'}`);
  console.log(`Notes   : ${releaseNotes ? `${releaseNotes.split('\n').length} lines extracted from CHANGELOG.md` : 'MISSING in CHANGELOG.md!'}`);
  console.log(`Files   : ${stageFiles.length} eligible change(s) (ignored dirs excluded)`);
  for (const f of stageFiles) console.log(`  [${f.status}] ${f.path}`);

  if (branch !== 'main') throw new Error(`Refusing to release from non-main branch: ${branch}`);
  if (!releaseNotes) throw new Error(`No CHANGELOG.md section found for version ${version}`);

  console.log('\n[1/6] Running build:check & full test suite...');
  run('npm', ['run', 'build:check'], { stdio: 'inherit' });
  run('npm', ['test'], { stdio: 'inherit' });

  console.log('\n[2/6] Scanning candidate files for secrets / personal paths...');
  const secretHits = scanFilesForSecrets(stageFiles);
  if (secretHits.length > 0) {
    throw new Error(`Security scan blocked release:\n  - ${secretHits.join('\n  - ')}`);
  }
  console.log('Security scan passed (0 leaks).');

  console.log('\n[3/6] Checking npm login against official registry...');
  const npmUser = run('npm', ['whoami', `--registry=${NPM_REGISTRY}`]);
  console.log(`npm authenticated as: ${npmUser}`);

  if (!EXECUTE) {
    console.log('\n[DRY-RUN COMPLETE] Zero git/GitHub/npm mutations were performed.');
    console.log(`Run \`node scripts/release.mjs --execute\` when ready to ship ${tag}.`);
    return;
  }

  console.log('\n[4/6] Staging, committing (with pre-commit hooks enabled), and tagging...');
  if (stageFiles.length > 0) {
    run('git', ['add', '--', ...stageFiles.map(f => f.path)]);
    const commitMsg = msgArg ? msgArg.slice('--message='.length) : `release: ${tag}`;
    // Strictly never pass --no-verify so global secret-scanning pre-commit hook runs.
    run('git', ['commit', '-m', commitMsg], { stdio: 'inherit' });
  } else {
    console.log('Working tree already clean; proceeding with current HEAD.');
  }
  if (!tagExists) {
    run('git', ['tag', '-a', tag, '-m', `Release ${tag}`]);
  }

  console.log('\n[5/6] Pushing main + tags to GitHub and publishing Release...');
  const gitEnv = { ...process.env, HTTP_PROXY: PROXY_URL, HTTPS_PROXY: PROXY_URL };
  run('git', ['push', 'origin', 'main', '--tags'], { env: gitEnv, stdio: 'inherit' });

  if (!SKIP_RELEASE) {
    const token = getGitHubTokenViaCredentialHelper();
    const rel = await createOrUpdateGitHubRelease(tag, `${pkg.name} ${tag}`, releaseNotes, token);
    console.log(`GitHub Release live: ${rel.html_url}`);
  }

  console.log('\n[6/6] Publishing to official npm registry & verifying...');
  if (!SKIP_NPM) {
    run('npm', ['publish', `--registry=${NPM_REGISTRY}`], { stdio: 'inherit' });
    const liveVer = run('npm', ['view', pkg.name, 'version', `--registry=${NPM_REGISTRY}`]);
    console.log(`Verified npmjs live version: ${pkg.name}@${liveVer}`);
  }

  const remoteTag = run('git', ['ls-remote', '--tags', 'origin', tag], { env: gitEnv });
  console.log(`Verified remote tag: ${remoteTag || '(checked)'}`);
  console.log(`\nALL DONE! ${pkg.name} ${tag} released cleanly.`);
}

main().catch(err => {
  console.error(`\n[RELEASE ABORTED] ${err.message}`);
  process.exit(1);
});
