import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'phareim-deploy-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const repo = join(root, 'repo'), bin = join(root, 'bin'), state = join(root, 'state')
  mkdirSync(join(repo, 'scripts'), { recursive: true })
  mkdirSync(join(repo, 'migrations'), { recursive: true })
  mkdirSync(bin)
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr); return r.stdout.trim()
  }
  git('init', '-b', 'master'); git('config', 'user.name', 'Deploy test'); git('config', 'user.email', 'deploy@example.invalid')
  writeFileSync(join(repo, 'scripts/deploy-site.sh'), readFileSync(new URL('../scripts/deploy-site.sh', import.meta.url)))
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { typecheck: 'mock', build: 'mock' } }))
  writeFileSync(join(repo, 'package-lock.json'), '{"lockfileVersion":3}\n')
  writeFileSync(join(repo, 'migrations/0001_init.sql'), 'CREATE TABLE x (id INT);\n')
  git('add', '.'); git('commit', '-m', 'fixture'); git('remote', 'add', 'origin', repo)
  const revision = git('rev-parse', 'HEAD')
  // An uncommitted file must never appear in the build worktree.
  writeFileSync(join(repo, 'uncommitted.txt'), 'work in progress')
  const mock = (name, source) => writeFileSync(join(bin, name), '#!/bin/sh\nset -eu\n' + source, { mode: 0o755 })
  mock('heavy', 'shift\nexec "$@"\n')
  mock('npm', [
    'test ! -f uncommitted.txt',
    'echo "npm $*" >> "$MOCK_LOG"',
    'case "$1" in',
    '  ci) mkdir -p node_modules && touch node_modules/.package-lock.json ;;',
    '  run)',
    '    if [ "${FAIL_BUILD:-}" = yes ]; then exit 1; fi',
    '    if [ "$2" = typecheck ]; then',
    '      case "$*" in',
    '        *--incremental*)',
    '          if [ "${FAIL_INC_TYPECHECK:-}" = yes ]; then exit 1; fi',
    '          mkdir -p node_modules/.cache && echo "cached" > node_modules/.cache/typecheck.tsbuildinfo',
    '          ;;',
    '      esac',
    '    fi',
    '    ;;',
    'esac',
  ].join('\n') + '\n')
  mock('npx', 'echo "publish $*" >> "$MOCK_LOG"\ncase "$*" in *"d1 migrations"*) if [ "${FAIL_MIGRATION:-}" = yes ]; then exit 1; fi;; esac\n')
  const log = join(root, 'commands')
  const run = (extra = {}, args = ['--auto']) => spawnSync('bash', [join(repo, 'scripts/deploy-site.sh'), ...args], {
    cwd: repo, encoding: 'utf8', env: { ...process.env, HOME: root, PATH: `${bin}:${process.env.PATH}`,
      PHAREIM_DEPLOY_ENV: join(root, 'no-env'), PHAREIM_DEPLOY_STATE_DIR: state,
      CLOUDFLARE_API_TOKEN: 'test-token', MOCK_LOG: log, ...extra },
  })
  return { run, log, state, revision, git, repo }
}

/** Commit a file in the fixture and return the new log lines of the next deploy. */
function deployAfter(f, file, text, args = ['--auto'], extra = {}) {
  mkdirSync(join(f.repo, file, '..'), { recursive: true })
  writeFileSync(join(f.repo, file), text)
  f.git('add', file); f.git('commit', '-q', '-m', file)
  const before = existsSync(f.log) ? readFileSync(f.log, 'utf8').length : 0
  const result = f.run(extra, args)
  assert.equal(result.status, 0, result.stderr)
  return readFileSync(f.log, 'utf8').slice(before)
}

test('incremental typecheck and build precede D1 migration and production publication; tests do not run on deploy', t => {
  const f = fixture(t), result = f.run()
  assert.equal(result.status, 0, result.stderr)
  const log = readFileSync(f.log, 'utf8')
  assert.doesNotMatch(log, /npm (test|run test:)/, 'tests run locally, not during deploy')
  assert.match(log, /npm ci/)
  assert.match(log, /npm run typecheck -- --incremental --tsBuildInfoFile/)
  assert.ok(log.indexOf('npm ci') < log.indexOf('npm run typecheck'))
  assert.ok(log.indexOf('npm run typecheck') < log.indexOf('npm run build'))
  assert.ok(log.indexOf('npm run build') < log.indexOf('d1 migrations'))
  assert.ok(log.indexOf('d1 migrations') < log.indexOf('pages deploy'))
  assert.match(log, /--branch=master/)
  assert.equal(readFileSync(join(f.state, 'site'), 'utf8').trim(), f.revision)
  assert.equal(existsSync(join(f.state, 'kept/typecheck.tsbuildinfo')), true)
  // The same revision again is skipped.
  assert.equal(f.run().status, 0)
  assert.equal(readFileSync(f.log, 'utf8'), log)
})

test('failed build checks cannot migrate or publish', t => {
  const f = fixture(t)
  assert.notEqual(f.run({ FAIL_BUILD: 'yes' }).status, 0)
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /publish/)
  assert.equal(existsSync(join(f.state, 'site')), false)
})

test('failed migration prevents publication and successful-version recording', t => {
  const f = fixture(t)
  assert.notEqual(f.run({ FAIL_MIGRATION: 'yes' }).status, 0)
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /pages deploy/)
  assert.equal(existsSync(join(f.state, 'site')), false)
})

test('warm deploy skips npm ci and D1 migrations when lockfile and migrations/ are unchanged', t => {
  const f = fixture(t)
  assert.equal(f.run().status, 0)
  const log = deployAfter(f, 'change.txt', 'a change')
  assert.doesNotMatch(log, /npm ci/, 'unchanged lockfile reuses node_modules')
  assert.doesNotMatch(log, /d1 migrations/, 'unchanged migrations/ skips remote D1 check')
  assert.match(log, /npm run typecheck -- --incremental/)
  assert.match(log, /npm run build/)
  assert.match(log, /pages deploy/)
  // Touching migrations/ runs D1 migrations again before publishing.
  const migLog = deployAfter(f, 'migrations/0002_more.sql', 'ALTER TABLE x ADD COLUMN y INT;\n')
  assert.match(migLog, /d1 migrations/)
  assert.ok(migLog.indexOf('d1 migrations') < migLog.indexOf('pages deploy'))
  // Touching package-lock.json runs npm ci again.
  const depLog = deployAfter(f, 'package-lock.json', '{"lockfileVersion":3,"v":2}\n')
  assert.match(depLog, /npm ci/)
})

test('a failing incremental typecheck falls back to a clean full typecheck', t => {
  const f = fixture(t)
  assert.equal(f.run().status, 0)
  const log = deployAfter(f, 'change.txt', 'retry me', ['--auto'], { FAIL_INC_TYPECHECK: 'yes' })
  assert.match(log, /npm run typecheck -- --incremental/)
  assert.match(log, /npm run typecheck\n/)
  assert.match(log, /pages deploy/)
})

test('a branch is a preview: built from its own remote ref, no migration, its own mark', t => {
  const f = fixture(t)
  // Like Sleeper's checkout: the remote tracks master only, so origin/<branch> exists only if the script fetches it by name.
  f.git('config', 'remote.origin.fetch', '+refs/heads/master:refs/remotes/origin/master')
  f.git('checkout', '-q', '-b', 'feat/beta')
  writeFileSync(join(f.repo, 'beta.txt'), 'beta')
  f.git('add', 'beta.txt'); f.git('commit', '-q', '-m', 'beta work')
  const beta = f.git('rev-parse', 'HEAD')
  f.git('checkout', '-q', 'master')
  // A local branch named like the remote one must not be built in its place.
  f.git('branch', 'origin/feat/beta', 'master')
  const result = f.run({}, ['--auto', '--branch', 'feat/beta'])
  assert.equal(result.status, 0, result.stderr)
  const log = readFileSync(f.log, 'utf8')
  assert.match(log, /npm run typecheck/)
  assert.match(log, /pages deploy .*--branch=feat\/beta/)
  assert.ok(log.includes(`--commit-hash=${beta}`), 'the preview was not built from the branch\'s own commit')
  assert.doesNotMatch(log, /d1 migrations/, 'a preview must not change the shared database')
  assert.equal(readFileSync(join(f.state, 'site-feat-beta'), 'utf8').trim(), beta)
  assert.equal(existsSync(join(f.state, 'site')), false, 'a preview must not count as a production deploy')
  // The same revision again is skipped.
  assert.equal(f.run({}, ['--auto', '--branch', 'feat/beta']).status, 0)
  assert.equal(readFileSync(f.log, 'utf8'), log)
})

test('a branch name that could leave the state directory or pass for an option is refused', t => {
  const f = fixture(t)
  for (const bad of ['../x', 'a b', '-x', '/x', 'x/', 'a;b']) {
    assert.equal(f.run({}, ['--auto', '--branch', bad]).status, 2, `accepted branch name ${JSON.stringify(bad)}`)
  }
  assert.equal(existsSync(f.log), false)
})

test('options after the commit are refused, never dropped', t => {
  const f = fixture(t)
  // `<commit> --branch beta` used to ignore the branch and publish the commit to production.
  assert.equal(f.run({}, [f.revision, '--branch', 'beta']).status, 2)
  assert.equal(f.run({}, ['--auto', f.revision, '--auto']).status, 2)
  assert.equal(f.run({}, ['--brunch', 'beta']).status, 2)
  assert.equal(existsSync(f.log), false)
  // One commit after the options is still the manual way to deploy a given revision.
  assert.equal(f.run({}, [f.revision]).status, 0)
  assert.match(readFileSync(f.log, 'utf8'), /--branch=master/)
})

test('D1 migrations run again when the last deploy mark is missing, garbled or not an ancestor', t => {
  const f = fixture(t)
  assert.equal(f.run().status, 0)
  f.git('checkout', '-q', '--orphan', 'rewritten'); f.git('commit', '-q', '-m', 'new history')
  f.git('branch', '-f', 'master', 'rewritten'); f.git('checkout', '-q', 'master')
  let log = deployAfter(f, 'next.txt', 'on the new history')
  assert.match(log, /d1 migrations/)
  for (const mark of ['--all\n', 'not a revision\n', `${'0'.repeat(40)}\n`]) {
    writeFileSync(join(f.state, 'site'), mark)
    log = deployAfter(f, 'more.txt', mark)
    assert.match(log, /d1 migrations/, `mark ${JSON.stringify(mark)}`)
  }
})
