// Verificación con dientes (introducida en 2.7). Cada test reproduce un punto débil observado en Pruebas2 (A/B2/C).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { createHash } from 'node:crypto';
import { Workflow, WorkflowError, validate, normalizeFailure } from '../dist/workflow.js';
// Esta suite prueba holdout, granularidad, requisitos y fallos repetidos; la guardia de tests (activa por defecto si hay test_files)
// se fija en off aquí y su valor por defecto se prueba en workflow30.test.mjs.
process.env.ZNVE_TEST_GUARD = 'off';

const sha = x => createHash('sha256').update(x).digest('hex');
const schemaDir = new URL('../../../schemas/', import.meta.url);
const evidenceSchema = async () => JSON.parse(await fs.readFile(new URL('evidence.schema.json', schemaDir), 'utf8'));

// The check reads src/value.js and fails with "expected 1 got N" unless value is 1.
const CHECK_SOURCE = `const fs=require('node:fs');const v=Number(fs.readFileSync('src/value.js','utf8').match(/value=(\\d+)/)[1]);if(v!==1){console.error('expected 1 got '+v);process.exit(1)}`;
const base = () => ({
  id: 'feature', revision: 1, objective: 'value is one',
  allowed_files: ['src/value.js'], required_files: ['tests/value.cjs'],
  criteria: [{ id: 'AC-value', description: 'value is 1', required: true, check_id: 'CHK-value' }],
  checks: [{ id: 'CHK-value', runner: 'node', argv: ['tests/value.cjs'], timeout_ms: 10000 }],
  assumptions: [],
});

const ENV = ['ZNVE_APPROVED_SPECS', 'ZNVE_RUNNERS', 'ZNVE_REQUIRE_PER_CRITERION_CHECKS', 'ZNVE_MAX_REPEATED_FAILURES', 'ZNVE_HOLDOUT_POLICY', 'ZNVE_RUNNER_ENV', 'ZNVE_TEST_TOOLCHAIN'];
async function fixture(spec, fn, { runners = {}, env = {} } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'znve-27-'));
  const saved = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
  try {
    await fs.mkdir(path.join(root, 'src')); await fs.mkdir(path.join(root, 'tests'));
    await fs.writeFile(path.join(root, 'src/value.js'), 'export const value=1;\n');
    await fs.writeFile(path.join(root, 'tests/value.cjs'), CHECK_SOURCE);
    const raw = JSON.stringify(spec);
    await fs.writeFile(path.join(root, 'spec.json'), raw);
    for (const k of ENV) delete process.env[k];
    process.env.ZNVE_APPROVED_SPECS = sha(raw);
    process.env.ZNVE_RUNNERS = JSON.stringify({ node: process.execPath, ...runners });
    Object.assign(process.env, env);
    const io = { root, resolve: async file => {
      const absolute = path.resolve(root, file), rel = path.relative(root, absolute);
      if (rel.startsWith('..') || path.isAbsolute(rel)) throw new WorkflowError('OUTSIDE_WORKSPACE', 'outside');
      return absolute;
    } };
    const workflow = new Workflow(io);
    const call = (operation, payload = {}) => workflow.dispatch(operation, { spec_path: 'spec.json', ...payload });
    const write = (file, text) => fs.writeFile(path.join(root, file), text);
    await fn({ root, call, write });
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
}
const rejects = (fn, code) => assert.rejects(fn, e => e.code === code);

test('C3: shared check is reported as aggregate and blocks only in strict mode', async () => {
  const spec = base();
  spec.criteria.push({ id: 'AC-other', description: 'also covered by the same suite', required: true, check_id: 'CHK-value' });
  await fixture(spec, async ({ call }) => {
    const v = await call('spec_validate');
    assert.deepEqual(v.shared_checks, [{ check_id: 'CHK-value', criterion_ids: ['AC-value', 'AC-other'] }]);
    assert.equal(v.assurance, 'aggregate');
    const e = await call('verify', { check_id: 'CHK-value' });
    const gate = await call('gate', { evidence_ids: [e.evidence.id] });
    assert.equal(gate.accepted, true); assert.equal(gate.assurance, 'aggregate');
    assert.equal(gate.criteria[0].assurance, 'aggregate'); assert.deepEqual(gate.blocked_by, []);
    process.env.ZNVE_REQUIRE_PER_CRITERION_CHECKS = '1';
    const strict = await call('gate', { evidence_ids: [e.evidence.id] });
    assert.equal(strict.accepted, false); assert.deepEqual(strict.blocked_by, ['aggregate_checks']);
  });
});

test('C: a check declared static is labelled static, never per_criterion', async () => {
  const spec = base(); spec.checks[0].kind = 'static';
  await fixture(spec, async ({ call }) => {
    const v = await call('spec_validate');
    assert.deepEqual(v.static_only_criteria, ['AC-value']);
    assert.match(v.review, /static_only_criteria/);
    const e = await call('verify', { check_id: 'CHK-value' });
    assert.equal(e.assurance, 'static');
    const gate = await call('gate', { evidence_ids: [e.evidence.id] });
    assert.equal(gate.criteria[0].assurance, 'static'); assert.deepEqual(gate.static_only_criteria, ['AC-value']);
  });
});

test('C (realism): a requirement must be covered or explicitly excluded; exclusions are surfaced for review', async () => {
  const uncovered = base();
  uncovered.requirements = [{ id: 'R1', text: 'value is one' }, { id: 'R5', text: 'statistics coherent with real football' }];
  uncovered.criteria[0].requirement_ids = ['R1'];
  await fixture(uncovered, async ({ call }) => {
    await assert.rejects(() => call('spec_validate'), e => e.code === 'BAD_ARGUMENT' && /R5/.test(e.message));
  });
  const excluded = structuredClone(uncovered);
  excluded.exclusions = [{ id: 'EX-realism', statement: 'No calibration with sports data', reason: 'fictional league', requirement_ids: ['R5'] }];
  await fixture(excluded, async ({ call }) => {
    const v = await call('spec_validate');
    assert.equal(v.requirements, 2);
    assert.deepEqual(v.exclusions_for_review.map(x => x.id), ['EX-realism']);
    assert.match(v.review, /exclusions_for_review/);
  });
  const unknown = structuredClone(uncovered); unknown.criteria[0].requirement_ids = ['R9'];
  await fixture(unknown, async ({ call }) => rejects(() => call('spec_validate'), 'BAD_ARGUMENT'));
});

test('C4: medium impact without holdout is blocked; an external holdout closes it; ZNVE_HOLDOUT_POLICY=off restores 2.6', async () => {
  const spec = base(); spec.risk_budget = { impact: 'medium', uncertainty: 'low', minimum_evidence: 'local' };
  await fixture(spec, async ({ call }) => {
    const v = await call('spec_validate'); assert.deepEqual(v.holdout, { policy: 'auto', required: true, present: false });
    const e = await call('verify', { check_id: 'CHK-value' });
    const gate = await call('gate', { evidence_ids: [e.evidence.id] });
    assert.equal(gate.accepted, false); assert.deepEqual(gate.blocked_by, ['holdout_missing']);
    process.env.ZNVE_HOLDOUT_POLICY = 'off';
    assert.equal((await call('gate', { evidence_ids: [e.evidence.id] })).accepted, true);
    process.env.ZNVE_HOLDOUT_POLICY = 'bogus';
    await rejects(() => call('spec_validate'), 'BAD_ARGUMENT');
  });
  const withHoldout = structuredClone(spec);
  withHoldout.criteria.push({ id: 'AC-holdout', description: 'operator acceptance', required: true, check_id: 'CHK-holdout' });
  withHoldout.checks.push({ id: 'CHK-holdout', runner: 'holdout', argv: ['-e', 'process.exit(0)'], timeout_ms: 10000 });
  // The holdout executable lives outside the temporary workspace (the node binary itself).
  await fixture(withHoldout, async ({ call }) => {
    assert.equal((await call('preflight')).holdout_runner_independent, true);
    const ids = [(await call('verify', { check_id: 'CHK-value' })).evidence.id, (await call('verify', { check_id: 'CHK-holdout' })).evidence.id];
    const gate = await call('gate', { evidence_ids: ids });
    assert.equal(gate.accepted, true); assert.deepEqual(gate.blocked_by, []);
    assert.equal(gate.criteria.find(c => c.criterion === 'AC-holdout').assurance, 'holdout');
  }, { runners: { holdout: process.execPath } });
});

test('C4: a holdout runner inside the workspace is not independent', async () => {
  const spec = base();
  spec.criteria.push({ id: 'AC-holdout', description: 'operator acceptance', required: true, check_id: 'CHK-holdout' });
  spec.checks.push({ id: 'CHK-holdout', runner: 'holdout', argv: [], timeout_ms: 10000 });
  const inner = path.join(os.tmpdir(), 'unused');
  await fixture(spec, async ({ root, call }) => {
    const fake = path.join(root, 'tools', 'holdout.exe');
    await fs.mkdir(path.dirname(fake)); await fs.writeFile(fake, 'not a real runner');
    process.env.ZNVE_RUNNERS = JSON.stringify({ node: process.execPath, holdout: fake });
    const pre = await call('preflight');
    assert.equal(pre.holdout_runner_independent, false); assert.equal(pre.ready, false);
    await rejects(() => call('verify', { check_id: 'CHK-holdout' }), 'BAD_ARGUMENT');
  }, { runners: { holdout: inner } });
  const bad = base(); bad.checks[0].runner = 'holdout'; bad.checks[0].kind = 'static';
  await fixture(bad, async ({ call }) => rejects(() => call('spec_validate'), 'BAD_ARGUMENT'));
});

test('C5: failure signature ignores numbers; repeated_failure counts code changes; STALLED stops the loop', async () => {
  assert.equal(normalizeFailure('expected 1 got 2  at C:\\w\\x.js:10', ['C:\\w']), normalizeFailure('expected 1 got 3 at C:/w/x.js:99', ['C:\\w']));
  await fixture(base(), async ({ call, write }) => {
    await write('src/value.js', 'export const value=2;\n');
    const first = await call('verify', { check_id: 'CHK-value' });
    assert.equal(first.evidence.state, 'failed'); assert.match(first.evidence.failure_signature, /^[a-f0-9]{64}$/);
    assert.equal(first.repeated_failure.count, 1);
    validate(first.evidence, await evidenceSchema());
    const rerun = await call('verify', { check_id: 'CHK-value' });
    assert.equal(rerun.repeated_failure.count, 1, 'rerunning without a code change is not a repair loop');
    await write('src/value.js', 'export const value=3;\n');
    const second = await call('verify', { check_id: 'CHK-value' });
    assert.equal(second.evidence.failure_signature, first.evidence.failure_signature);
    assert.equal(second.repeated_failure.count, 2); assert.equal(second.stalled, undefined);
    process.env.ZNVE_MAX_REPEATED_FAILURES = '2';
    await write('src/value.js', 'export const value=4;\n');
    await rejects(() => call('verify', { check_id: 'CHK-value' }), 'STALLED');
    process.env.ZNVE_MAX_REPEATED_FAILURES = 'x';
    await rejects(() => call('verify', { check_id: 'CHK-value' }), 'BAD_ARGUMENT');
  });
  // A pass after failures ends the loop: no STALLED.
  await fixture(base(), async ({ call, write }) => {
    await write('src/value.js', 'export const value=2;\n'); await call('verify', { check_id: 'CHK-value' });
    await write('src/value.js', 'export const value=3;\n'); await call('verify', { check_id: 'CHK-value' });
    await write('src/value.js', 'export const value=1;\n');
    const ok = await call('verify', { check_id: 'CHK-value' }); assert.equal(ok.evidence.state, 'passed'); assert.equal(ok.evidence.failure_signature, undefined);
    process.env.ZNVE_MAX_REPEATED_FAILURES = '2';
    assert.equal((await call('verify', { check_id: 'CHK-value' })).evidence.state, 'passed');
  });
});

test('runner env: toolchain variables pass only when the host names them; secret-like names are refused', async () => {
  const spec = base();
  await fixture(spec, async ({ call, write }) => {
    await write('tests/value.cjs', "if(process.env.ZNVE_TEST_TOOLCHAIN!=='cache-dir'){console.error('missing toolchain var');process.exit(1)}");
    process.env.ZNVE_TEST_TOOLCHAIN = 'cache-dir';
    assert.equal((await call('verify', { check_id: 'CHK-value' })).evidence.state, 'failed');
    process.env.ZNVE_RUNNER_ENV = 'ZNVE_TEST_TOOLCHAIN';
    const pre = await call('preflight');
    assert.ok(pre.runner_env.includes('ZNVE_TEST_TOOLCHAIN')); assert.ok(pre.runner_env.includes('PATH'));
    assert.equal((await call('verify', { check_id: 'CHK-value' })).evidence.state, 'passed');
    for (const bad of ['OPENAI_API_KEY', 'GITHUB_TOKEN', 'DB_PASSWORD', 'A-B']) {
      process.env.ZNVE_RUNNER_ENV = bad;
      await rejects(() => call('preflight'), 'BAD_ARGUMENT');
      await rejects(() => call('verify', { check_id: 'CHK-value' }), 'BAD_ARGUMENT');
    }
  });
});

test('timeout: compiled toolchains get up to 10 minutes per check; more is refused', async () => {
  const ok = base(); ok.checks[0].timeout_ms = 600000;
  await fixture(ok, async ({ call }) => { assert.equal((await call('spec_validate')).status, 'SUCCESS'); });
  const bad = base(); bad.checks[0].timeout_ms = 600001;
  await fixture(bad, async ({ call }) => { await rejects(() => call('spec_validate'), 'BAD_ARGUMENT'); });
});
