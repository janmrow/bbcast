#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Optional repository-local installation of the pinned Hallmark design skill.
 *
 * It fetches only the upstream `skills/hallmark` directory at the pinned full
 * commit SHA using a temporary partial sparse clone, verifies the complete
 * tree against a fixed digest, and atomically moves the verified directory to
 * `.agents/skills/hallmark` (ignored by Git). It never runs upstream scripts
 * or modifies global configuration, and refuses to touch an existing tree
 * that differs from the pinned installation.
 */
const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_DIR = path.join(REPOSITORY_ROOT, '.agents', 'skills');
const TARGET_DIR = path.join(SKILLS_DIR, 'hallmark');
const TARGET_LABEL = '.agents/skills/hallmark';

const HALLMARK = {
  repository: 'https://github.com/nutlope/hallmark.git',
  revision: '04977e15f3dfd6ee4b74c887dac3eb52665d6c92',
  version: '2.0.0',
  license: 'MIT',
  upstreamPath: 'skills/hallmark',
  treeDigest: '4dfc912c5c86ba86ea622aefce8b55ab6c8e9ba1d0b93da816de76aed76f28f9',
};

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm run setup:hallmark

Installs Hallmark ${HALLMARK.version} (${HALLMARK.license}) from
${HALLMARK.repository} at pinned revision ${HALLMARK.revision}
into the ignored directory ${TARGET_LABEL}.

The command is optional and idempotent. It is never run by npm ci, builds,
tests, CI or deployment. Existing local modifications are never overwritten.`);
  process.exit(0);
}
if (args.length > 0) {
  console.error(`Unknown option: ${args.join(' ')}`);
  console.error('Run `npm run setup:hallmark -- --help` for usage.');
  process.exit(2);
}

function collectFiles(dir, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...collectFiles(path.join(dir, entry.name), relative));
    } else if (entry.isFile()) {
      files.push(relative);
    } else {
      throw new Error(`Unsupported filesystem entry: ${relative}`);
    }
  }
  return files;
}

/**
 * Deterministic digest over sorted POSIX-relative paths and file contents.
 * Permissions, timestamps and ownership are intentionally excluded.
 */
function treeDigest(root) {
  const files = collectFiles(root).sort();
  const digest = crypto.createHash('sha256');
  for (const relative of files) {
    const content = fs.readFileSync(path.join(root, ...relative.split('/')));
    digest.update(relative);
    digest.update('\0');
    digest.update(crypto.createHash('sha256').update(content).digest());
    digest.update('\n');
  }
  return digest.digest('hex');
}

function inspectExistingTarget() {
  let stat;
  try {
    stat = fs.lstatSync(TARGET_DIR);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return { state: 'missing' };
    }
    throw error;
  }
  if (!stat.isDirectory()) {
    return { state: 'unexpected', detail: 'not a regular directory' };
  }
  try {
    const digest = treeDigest(TARGET_DIR);
    if (digest === HALLMARK.treeDigest) {
      return { state: 'installed', digest };
    }
    return { state: 'modified', digest };
  } catch (error) {
    return {
      state: 'unexpected',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

function runGit(directory, args, env = {}) {
  const hooksDir = path.join(directory, '.empty-hooks');
  const commandArgs = [
    '-C',
    directory,
    '-c',
    'core.autocrlf=false',
    '-c',
    `core.hooksPath=${hooksDir}`,
    ...args,
  ];
  try {
    return execFileSync('git', commandArgs, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
    }).trim();
  } catch (error) {
    const stderr =
      typeof error === 'object' && error !== null && 'stderr' in error
        ? String(error.stderr).trim()
        : '';
    const detail = stderr || (error instanceof Error ? error.message : String(error));
    throw new Error(`git ${args.join(' ')} failed: ${detail}`, { cause: error });
  }
}

function install() {
  const existing = inspectExistingTarget();
  if (existing.state === 'installed') {
    console.log(
      `Hallmark ${HALLMARK.version} is already installed at ${TARGET_LABEL} ` +
        `(pinned revision ${HALLMARK.revision}).`,
    );
    return;
  }
  if (existing.state !== 'missing') {
    const detail =
      existing.state === 'modified'
        ? `tree digest ${existing.digest} does not match the pinned digest ${HALLMARK.treeDigest}`
        : existing.detail;
    console.error(`${TARGET_LABEL} already exists (${detail}).`);
    console.error(
      'Refusing to modify or remove it. Inspect or move the directory manually, ' +
        'then run `npm run setup:hallmark` again.',
    );
    process.exitCode = 1;
    return;
  }

  fs.mkdirSync(SKILLS_DIR, { recursive: true });
  const staging = fs.mkdtempSync(path.join(SKILLS_DIR, '.hallmark-stage-'));
  const emptyTemplate = path.join(staging, '.empty-template');
  const emptyHooks = path.join(staging, '.empty-hooks');
  fs.mkdirSync(emptyTemplate);
  fs.mkdirSync(emptyHooks);

  try {
    runGit(staging, ['init', '--quiet', `--template=${emptyTemplate}`]);
    runGit(staging, ['remote', 'add', 'origin', HALLMARK.repository]);
    runGit(staging, [
      'fetch',
      '--quiet',
      '--depth=1',
      '--filter=blob:none',
      'origin',
      HALLMARK.revision,
    ]);

    const fetched = runGit(staging, ['rev-parse', 'FETCH_HEAD']);
    if (fetched !== HALLMARK.revision) {
      throw new Error(
        `fetched commit ${fetched || '(unknown)'} does not match pinned revision ${HALLMARK.revision}`,
      );
    }

    runGit(staging, ['sparse-checkout', 'init', '--no-cone']);
    runGit(staging, ['sparse-checkout', 'set', `/${HALLMARK.upstreamPath}/`]);
    runGit(staging, ['checkout', '--quiet', 'FETCH_HEAD']);

    const stagedSkill = path.join(staging, ...HALLMARK.upstreamPath.split('/'));
    if (!fs.existsSync(stagedSkill) || !fs.statSync(stagedSkill).isDirectory()) {
      throw new Error(`upstream ${HALLMARK.upstreamPath} directory was not found`);
    }

    const digest = treeDigest(stagedSkill);
    if (digest !== HALLMARK.treeDigest) {
      throw new Error(
        `downloaded tree digest ${digest} does not match pinned digest ${HALLMARK.treeDigest}; ` +
          'nothing was installed',
      );
    }

    if (fs.existsSync(TARGET_DIR)) {
      throw new Error(`${TARGET_LABEL} appeared during setup; nothing was installed`);
    }
    fs.renameSync(stagedSkill, TARGET_DIR);
    console.log(`Installed Hallmark ${HALLMARK.version} into ${TARGET_LABEL}.`);
    console.log(`Source: ${HALLMARK.repository.replace(/\.git$/, '')} @ ${HALLMARK.revision}`);
    console.log(`License: ${HALLMARK.license} (included at ${TARGET_LABEL}/LICENSE)`);
    console.log(`Verified tree digest: ${HALLMARK.treeDigest}`);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

try {
  install();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
