// ZNVE 3: interfaz real, guardia de tests, razones del gate y migración. Los primeros reproducen fallos medidos en Pruebas3 (gate del operador, 2026-12-09):
// errores en stderr (Python), códigos de salida enmascarados por el lanzador (Go), tests relajados tras verlos fallar,
// y un gate rechazado sin causa en blocked_by.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { createHash } from 'node:crypto';
import { Workflow, WorkflowError, isSubset, lexicalConflicts } from '../dist/workflow.js';

const sha = x => createHash('sha256').update(x).digest('hex');
const ENV = ['ZNVE_APPROVED_SPECS', 'ZNVE_RUNNERS', 'ZNVE_REQUIRE_PER_CRITERION_CHECKS', 'ZNVE_MAX_REPEATED_FAILURES', 'ZNVE_HOLDOUT_POLICY', 'ZNVE_RUNNER_ENV', 'ZNVE_TEST_GUARD', 'ZNVE_APPROVALS_FILE'];

// Producto: src/calc.cjs decide si un marcador es válido (0..max). Test: tests/calc.cjs.
const PRODUCT = "exports.valid=(v,max)=>{if(v>=0 && v<=max){return true}return false};\n";
const STRONG_TEST = "const {valid}=require('../src/calc.cjs');const ok=valid(0,20)&&valid(20,20)&&!valid(21,20)&&!valid(-1,20);process.exit(ok?0:1);\n";
const WEAK_TEST = "const {valid}=require('../src/calc.cjs');process.exit(valid(5,20)?0:1);\n";
// CLI: app.cjs escribe un JSON por invocación; ERR_STREAM decide el canal de los errores.
const app = (stream, errorExit = 3) => `const a=process.argv.slice(2);const out=o=>process.${stream}.write(JSON.stringify(o)+'\\n');
if(a[0]==='sumar'){const n=Number(a[1]);if(!/^[0-9]+$/.test(a[1]??'')){out({ok:false,error:{codigo:'ENTRADA_INVALIDA'}});process.exit(${errorExit})}process.stdout.write(JSON.stringify({ok:true,valor:n+1})+'\\n');process.exit(0)}
process.stdout.write(JSON.stringify({ok:false,error:{codigo:'USO_INCORRECTO'}})+'\\n');process.exit(1);\n`;
const EXAMPLES = JSON.stringify({ format: 1, stdout: 'json_object', cases: [
  { id: 'ok', args: ['sumar', '2'], expect: { exit: 0, stdout_json: { ok: true, valor: 3 } } },
  { id: 'error-usuario', args: ['sumar', 'x'], expect: { exit: 3, stdout_json: { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } } } },
  { id: 'uso', args: ['nada'], expect: { exit: 1, stdout_json: { ok: false, error: { codigo: 'USO_INCORRECTO' } } } },
] });

const base = (extra = {}) => ({
  id: 'alpha', revision: 1, objective: 'calculadora de marcadores',
  allowed_files: ['src/calc.cjs', 'app.cjs', 'run.json', 'tests/calc.cjs'], required_files: ['contracts/examples.json'],
  requirements: [{ id: 'R1', text: 'La salida estándar es un único objeto JSON, también en errores.' }, { id: 'R2', text: 'Marcador válido entre 0 y el máximo.' }],
  criteria: [
    { id: 'AC-calc', description: 'límites del marcador', required: true, check_id: 'CHK-calc', requirement_ids: ['R2'] },
    { id: 'AC-cli', description: 'contrato CLI', required: true, check_id: 'CHK-cli', requirement_ids: ['R1'] },
  ],
  checks: [
    { id: 'CHK-calc', runner: 'node', argv: ['tests/calc.cjs'], timeout_ms: 20000 },
    { id: 'CHK-cli', kind: 'interface', runner: 'interface', argv: [], timeout_ms: 20000, examples: 'contracts/examples.json', examples_sha256: sha(EXAMPLES) },
  ],
  assumptions: [], ...extra,
});

async function fixture(spec, fn, { env = {}, files = {} } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'znve-alpha-'));
  const saved = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
  try {
    const write = async (file, text) => { await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true }); await fs.writeFile(path.join(root, file), text); };
    const all = { 'src/calc.cjs': PRODUCT, 'tests/calc.cjs': STRONG_TEST, 'app.cjs': app('stdout'), 'run.json': JSON.stringify({ build: [], run: ['node', 'app.cjs'] }), 'contracts/examples.json': EXAMPLES, ...files };
    for (const [file, text] of Object.entries(all)) if (text !== null) await write(file, text);
    for (const k of ENV) delete process.env[k];
    const setSpec = async s => { const raw = JSON.stringify(s); await write('spec.json', raw); process.env.ZNVE_APPROVED_SPECS = sha(raw); };
    await setSpec(spec);
    process.env.ZNVE_RUNNERS = JSON.stringify({ node: process.execPath });
    Object.assign(process.env, env);
    const io = { root, resolve: async file => {
      const absolute = path.resolve(root, file), rel = path.relative(root, absolute);
      if (rel.startsWith('..') || path.isAbsolute(rel)) throw new WorkflowError('OUTSIDE_WORKSPACE', 'outside');
      return absolute;
    } };
    const workflow = new Workflow(io);
    const call = (operation, payload = {}) => workflow.dispatch(operation, { spec_path: 'spec.json', ...payload });
    const fileHash = async file => sha(await fs.readFile(path.join(root, file)));
    await fn({ root, call, write, setSpec, fileHash, workflow });
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
}
const rejects = (fn, code) => assert.rejects(fn, e => e.code === code);
const verifyAll = async (call, ids) => { const out = []; for (const id of ids) out.push((await call('verify', { check_id: id })).evidence); return out; };

test('gate.reasons explica todo accepted=false y requirements_status no confunde "mis checks" con "aceptado"', async () => {
  await fixture(base(), async ({ call }) => {
    const [calc] = await verifyAll(call, ['CHK-calc']);
    const gate = await call('gate', { evidence_ids: [calc.id] });
    assert.equal(gate.accepted, false);
    assert.deepEqual(gate.blocked_by, []); // la causa no es una política…
    assert.deepEqual(gate.reasons, ['criterion_not_passed:AC-cli']); // …pero reasons la nombra
    assert.deepEqual(gate.requirements_status.map(r => [r.requirement, r.status]), [['R1', 'not_verified'], ['R2', 'checked_by_agent']]);
    assert.match(gate.report_rule, /accepted/);
    const all = await verifyAll(call, ['CHK-calc', 'CHK-cli']);
    const ok = await call('gate', { evidence_ids: all.map(e => e.id) });
    assert.equal(ok.accepted, true); assert.deepEqual(ok.reasons, []);
    assert.ok(ok.requirements_status.every(r => r.status === 'accepted'));
  });
});

test('interface: errores en stderr fallan aunque los tests del agente lean stderr (Pruebas3-Python)', async () => {
  await fixture(base(), async ({ call }) => {
    const r = (await call('verify', { check_id: 'CHK-cli' })).evidence;
    assert.equal(r.state, 'failed'); assert.equal(r.runner, 'interface');
    assert.deepEqual(r.interface_failures.map(f => `${f.case}:${f.expectation}`), ['error-usuario:stdout_single_json', 'error-usuario:stdout_json']);
    assert.equal(JSON.stringify(r).includes('ENTRADA_INVALIDA'), false); // nunca guarda la salida
  }, { files: { 'app.cjs': app('stderr') } });
});

test('interface: un lanzador que cambia el código de salida falla en exit (Pruebas3-Go, go run)', async () => {
  await fixture(base(), async ({ call }) => {
    const r = (await call('verify', { check_id: 'CHK-cli' })).evidence;
    assert.deepEqual(r.interface_failures, [{ case: 'error-usuario', expectation: 'exit' }]);
  }, { files: { 'app.cjs': app('stdout', 1) } });
});

test('interface: ejemplos cambiados, run.json ausente o programa no autorizado nunca pasan', async () => {
  await fixture(base(), async ({ call, write }) => {
    await write('contracts/examples.json', EXAMPLES.replace('"valor":3', '"valor":4'));
    assert.deepEqual((await call('preflight')).interface_examples_mismatch, ['CHK-cli']);
    assert.deepEqual((await call('verify', { check_id: 'CHK-cli' })).evidence.interface_failures, [{ case: '*', expectation: 'examples_sha256' }]);
    await write('contracts/examples.json', EXAMPLES);
    await write('run.json', JSON.stringify({ build: [], run: ['C:/Windows/System32/cmd.exe', '/c', 'echo'] }));
    assert.deepEqual((await call('verify', { check_id: 'CHK-cli' })).evidence.interface_failures, [{ case: '*', expectation: 'program_authorized' }]);
    await write('run.json', JSON.stringify({ build: [], run: ['../fuera.exe'] }));
    assert.equal((await call('verify', { check_id: 'CHK-cli' })).evidence.interface_failures[0].expectation, 'program_authorized');
  });
  const malformed = JSON.stringify({ format: 1, cases: [{ id: 'sin-args', expect: { exit: 0 } }] });
  const spec = base(); spec.checks[1].examples_sha256 = sha(malformed);
  await fixture(spec, async ({ call }) => {
    assert.deepEqual((await call('verify', { check_id: 'CHK-cli' })).evidence.interface_failures, [{ case: '*', expectation: 'examples_shape' }]);
  }, { files: { 'contracts/examples.json': malformed } });
});

test('interface: la spec exige runner interface, ejemplos en required_files y hash', async () => {
  const bad = base(); bad.checks[1].runner = 'node';
  await fixture(bad, async ({ call }) => rejects(() => call('spec_validate'), 'BAD_ARGUMENT'));
  const noReq = base(); noReq.required_files = []; noReq.allowed_files.push('contracts/examples.json');
  await fixture(noReq, async ({ call }) => rejects(() => call('spec_validate'), 'BAD_ARGUMENT'));
  const stray = base(); stray.checks[0].examples = 'contracts/examples.json';
  await fixture(stray, async ({ call }) => rejects(() => call('spec_validate'), 'BAD_ARGUMENT'));
});

// Auditoría estática 2026-12-11, hallazgo 1: run.json decide qué programa contesta los ejemplos.
const BROKEN_APP = "process.stderr.write('roto\\n');process.exit(9);\n";
const STUB = "const a=process.argv.slice(2);const r=a[1]==='2'?{ok:true,valor:3}:a[0]==='sumar'?{ok:false,error:{codigo:'ENTRADA_INVALIDA'}}:{ok:false,error:{codigo:'USO_INCORRECTO'}};process.stdout.write(JSON.stringify(r)+'\\n');process.exit(a[1]==='2'?0:a[0]==='sumar'?3:1);\n";

test('interface: spec_validate exige run.json declarado y la evidencia queda stale si run.json cambia', async () => {
  const undeclared = base(); undeclared.allowed_files = undeclared.allowed_files.filter(f => f !== 'run.json');
  await fixture(undeclared, async ({ call }) => {
    await assert.rejects(() => call('spec_validate'), e => e.code === 'BAD_ARGUMENT' && /run\.json/.test(e.message));
  });
  await fixture(base(), async ({ call, write, fileHash }) => {
    const all = await verifyAll(call, ['CHK-calc', 'CHK-cli']);
    assert.equal(all[1].state, 'passed');
    assert.equal(all[1].run_json_sha256, await fileHash('run.json'));
    assert.equal((await call('gate', { evidence_ids: all.map(e => e.id) })).accepted, true);
    await write('run.json', JSON.stringify({ build: [], run: ['node', 'app.cjs'], outputs: [] }) + '\n');
    const gate = await call('gate', { evidence_ids: all.map(e => e.id) });
    assert.equal(gate.accepted, false); // el cambio de configuración invalida la evidencia anterior
  });
});

test('interface: run.json no puede lanzar un programa no declarado ni un archivo fuera del workspace', async () => {
  const outside = path.join(os.tmpdir(), `znve-alpha-stub-${process.pid}.cjs`);
  await fs.writeFile(outside, STUB);
  try {
    await fixture(base(), async ({ call, write }) => {
      const fails = async () => (await call('verify', { check_id: 'CHK-cli' })).evidence.interface_failures;
      // Producto roto, stub no declarado que contesta bien: antes pasaba.
      await write('run.json', JSON.stringify({ build: [], run: ['node', 'stub.cjs'] }));
      assert.deepEqual(await fails(), [{ case: 'run', expectation: 'run_json_undeclared_file' }]);
      await write('run.json', JSON.stringify({ build: [], run: ['node', '--import=./stub.cjs', 'app.cjs'] }));
      assert.deepEqual(await fails(), [{ case: 'run', expectation: 'run_json_undeclared_file' }]);
      await write('run.json', JSON.stringify({ build: [['node', 'stub.cjs']], run: ['node', 'app.cjs'] }));
      assert.deepEqual(await fails(), [{ case: 'build[0]', expectation: 'run_json_undeclared_file' }]);
      await write('run.json', JSON.stringify({ build: [], run: ['node', outside] }));
      assert.deepEqual(await fails(), [{ case: 'run', expectation: 'run_json_file_outside' }]);
      await write('run.json', JSON.stringify({ build: [], run: ['node', 'stub.cjs'], outputs: ['stub.cjs'] }));
      assert.deepEqual(await fails(), [{ case: '*', expectation: 'run_json_shape' }]); // outputs sin build
    }, { files: { 'app.cjs': BROKEN_APP, 'stub.cjs': STUB } });
  } finally { await fs.rm(outside, { force: true }); }
});

test('interface: los productos de build se declaran en outputs y la segunda ejecución sigue pasando', async () => {
  const spec = base(); spec.allowed_files.push('build.cjs');
  const BUILD = "const fs=require('fs');fs.mkdirSync('out',{recursive:true});fs.copyFileSync('app.cjs','out/app.cjs');\n";
  await fixture(spec, async ({ call, write }) => {
    await write('run.json', JSON.stringify({ build: [['node', 'build.cjs']], run: ['node', 'out/app.cjs'], outputs: ['out/app.cjs'] }));
    assert.equal((await call('verify', { check_id: 'CHK-cli' })).evidence.state, 'passed');
    assert.equal((await call('verify', { check_id: 'CHK-cli' })).evidence.state, 'passed'); // out/app.cjs ya existe
    await write('run.json', JSON.stringify({ build: [['node', 'build.cjs']], run: ['node', 'out/app.cjs'] }));
    assert.deepEqual((await call('verify', { check_id: 'CHK-cli' })).evidence.interface_failures, [{ case: 'run', expectation: 'run_json_undeclared_file' }]);
  }, { files: { 'build.cjs': BUILD } });
});

test('test guard: congelar antes del código; relajar un test bloquea; solo un cambio vinculado por hash y reaprobado desbloquea', async () => {
  const spec = base({ test_files: ['tests/calc.cjs'], risk_budget: { impact: 'low', uncertainty: 'low', minimum_evidence: 'local' } });
  await fixture(spec, async ({ call, write, setSpec, fileHash }) => {
    const notFrozen = await call('gate', { evidence_ids: (await verifyAll(call, ['CHK-calc', 'CHK-cli'])).map(e => e.id) });
    assert.equal(notFrozen.accepted, false); assert.deepEqual(notFrozen.blocked_by, ['tests_not_frozen']);
    const frozen = await call('freeze_tests');
    assert.equal(frozen.tests_first, false); // src/calc.cjs ya existía: tests después del código
    const before = await fileHash('tests/calc.cjs');
    await write('tests/calc.cjs', WEAK_TEST); // "alinear el test" tras verlo fallar
    const after = await fileHash('tests/calc.cjs');
    const ids = (await verifyAll(call, ['CHK-calc', 'CHK-cli'])).map(e => e.id);
    const blocked = await call('gate', { evidence_ids: ids });
    assert.equal(blocked.accepted, false); assert.deepEqual(blocked.blocked_by, ['tests_changed_after_freeze']);
    assert.deepEqual(blocked.test_guard.unjustified, ['tests/calc.cjs']);
    await setSpec({ ...spec, test_changes: [{ file: 'tests/calc.cjs', from_sha256: before, to_sha256: after, reason: 'El operador acepta reducir el test a un caso.' }] });
    const ids2 = (await verifyAll(call, ['CHK-calc', 'CHK-cli'])).map(e => e.id);
    const ok = await call('gate', { evidence_ids: ids2 });
    assert.equal(ok.accepted, true); assert.deepEqual(ok.test_guard.justified, ['tests/calc.cjs']);
    assert.match(JSON.stringify((await call('spec_validate')).review_summary.test_changes), /reducir el test/);
  });
});

test('test guard: tests_first es true cuando se congela antes de que exista el código', async () => {
  await fixture(base({ test_files: ['tests/calc.cjs'] }), async ({ call, write }) => {
    const frozen = await call('freeze_tests');
    assert.equal(frozen.tests_first, true);
    await write('src/calc.cjs', PRODUCT);
    assert.deepEqual((await call('gate', { evidence_ids: [] })).test_guard.changed, []);
  }, { files: { 'src/calc.cjs': null, 'app.cjs': null } });
});

test('sin mutación: con impacto medio el gate exige holdout y tests congelados, y acepta cuando los hay', async () => {
  const spec = base({ test_files: ['tests/calc.cjs'], risk_budget: { impact: 'medium', uncertainty: 'low', minimum_evidence: 'local' } });
  await fixture(spec, async ({ call }) => {
    const ids = (await verifyAll(call, ['CHK-calc', 'CHK-cli'])).map(e => e.id);
    const blocked = await call('gate', { evidence_ids: ids });
    assert.equal(blocked.accepted, false);
    assert.deepEqual(blocked.blocked_by, ['holdout_missing', 'tests_not_frozen']);
    assert.deepEqual(blocked.reasons, ['holdout_missing', 'tests_not_frozen']);
  });
  await fixture(spec, async ({ call }) => {
    await call('freeze_tests');
    const ids = (await verifyAll(call, ['CHK-calc', 'CHK-cli'])).map(e => e.id);
    const gate = await call('gate', { evidence_ids: ids });
    assert.equal(gate.accepted, true, JSON.stringify(gate.reasons));
    assert.deepEqual(gate.blocked_by, []);
    for (const field of ['mutants', 'engine_mutation']) assert.equal(field in gate, false, field);
    assert.deepEqual(Object.keys(gate.criteria[0]).sort(), ['assurance', 'criterion', 'required', 'state']);
    const v = await call('spec_validate');
    assert.equal('mutants' in v, false);
  }, { env: { ZNVE_HOLDOUT_POLICY: 'off' } });
});

test('migración: specs con mutants, operaciones mutate y evidencia de mutación antigua se rechazan; nada se copia', async () => {
  await fixture(base({ mutants: [{ id: 'MUT-a', file: 'src/calc.cjs', find: '<=', replace: '<', check_ids: ['CHK-calc'] }] }), async ({ call }) => {
    await rejects(() => call('spec_validate'), 'BAD_ARGUMENT');
  });
  await fixture(base(), async ({ root, call }) => {
    await rejects(() => call('mutate_auto', { check_ids: ['CHK-calc'], sample: 5 }), 'BAD_ARGUMENT');
    await rejects(() => call('mutate', { mutant_id: 'MUT-a' }), 'BAD_ARGUMENT');
    const [calc] = await verifyAll(call, ['CHK-calc']);
    // Un registro mutation_auto de la 2.7 Alpha tenía state "passed": no puede cerrar el criterio de su check.
    const legacy = { ...calc, id: 'legado-mutacion', kind: 'mutation_auto', score_permille: 1000, sample_size: 5, killed_count: 5, sites_total: 9, check_ids: ['CHK-calc'], survivors: [] };
    await fs.writeFile(path.join(root, '.znve', 'state', 'evidence-legado-mutacion.json'), JSON.stringify(legacy));
    await rejects(() => call('gate', { evidence_ids: ['legado-mutacion'] }), 'BAD_ARGUMENT');
    const sinCampos = { ...calc, id: 'legado-kind', kind: 'mutation' };
    await fs.writeFile(path.join(root, '.znve', 'state', 'evidence-legado-kind.json'), JSON.stringify(sinCampos));
    await rejects(() => call('gate', { evidence_ids: ['legado-kind'] }), 'BAD_ARGUMENT');
    // Ninguna operación crea copias del proyecto.
    await call('gate', { evidence_ids: [calc.id] });
    assert.deepEqual((await fs.readdir(path.join(root, '.znve'))).sort(), ['state']);
  });
});

test('isSubset: compara stdout_json como subconjunto', () => {
  assert.equal(isSubset({ ok: false, error: { codigo: 'X' } }, { ok: false, error: { codigo: 'X', mensaje: 'm' } }), true);
  assert.equal(isSubset({ ok: false }, { ok: true }), false);
});

test('review_summary: señala la contradicción stdout/stderr que la spec de Pruebas3-Python llevaba en allowed_effects', async () => {
  const spec = base({ allowed_effects: ['Emitir JSON por stdout y errores JSON por stderr'] });
  await fixture(spec, async ({ call }) => {
    const v = await call('spec_validate');
    assert.deepEqual(v.review_summary.possible_conflicts.map(c => [c.requirement, c.field, c.term]), [['R1', 'allowed_effects[0]', 'stderr']]);
    assert.equal(v.review_summary.channel_statements.length, 1);
    assert.deepEqual(v.review_summary.interface_checks, ['CHK-cli']);
    assert.ok(v.review_summary.checklist.length >= 4);
  });
});

test('checkpoint: context_refs vuelven stale cuando cambia su rango', async () => {
  await fixture(base(), async ({ call, write }) => {
    const cp = await call('checkpoint', { pending: ['revisar límites'], evidence_ids: [], context_refs: [{ file: 'src/calc.cjs', start_line: 1, end_line: 1, note: 'regla de límites' }, { file: 'app.cjs', start_line: 1, end_line: 1 }] });
    await write('src/calc.cjs', PRODUCT.replace('v<=max', 'v<max'));
    const r = await call('resume', { checkpoint_id: cp.checkpoint.id });
    assert.deepEqual(r.context_refs.map(x => [x.file, x.validity]), [['src/calc.cjs', 'stale'], ['app.cjs', 'current']]);
    assert.equal(JSON.stringify(r.context_refs).includes('digest'), false);
  });
});

test('ZNVE_APPROVALS_FILE: aprueba sin reiniciar desde fuera del workspace; dentro del workspace se ignora', async () => {
  await fixture(base(), async ({ root, call, write, fileHash }) => {
    const specHash = await fileHash('spec.json');
    delete process.env.ZNVE_APPROVED_SPECS;
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'znve-approvals-'));
    try {
      const file = path.join(outside, 'approvals');
      process.env.ZNVE_APPROVALS_FILE = file;
      assert.equal((await call('spec_validate')).host_approved, false);
      await fs.writeFile(file, `# operador\n${specHash.toUpperCase()}  # tarea\n`);
      assert.equal((await call('spec_validate')).host_approved, true); // leído en cada llamada
      await write('aprobaciones', specHash);
      process.env.ZNVE_APPROVALS_FILE = path.join(root, 'aprobaciones');
      assert.equal((await call('spec_validate')).host_approved, false);
      process.env.ZNVE_APPROVALS_FILE = 'relativo/approvals';
      assert.equal((await call('spec_validate')).host_approved, false);
    } finally { await fs.rm(outside, { recursive: true, force: true }); }
  });
});

// Auditoría 2026-12-11, B1: el contrato de salida lo declara el operador; por defecto no se supone JSON.
test('interface: stdout por defecto any; json_object y json se declaran en el archivo de ejemplos', async () => {
  const TEXT_APP = "process.stdout.write(process.argv[2]==='--version'?'v1.2.3\\n':'[1,2]\\n');process.exit(0);\n";
  const ex = stdout => JSON.stringify({ format: 1, ...(stdout ? { stdout } : {}), cases: [
    { id: 'version', args: ['--version'], expect: { exit: 0 } }, { id: 'lista', args: ['lista'], expect: { exit: 0 } }] });
  const run = async (stdout, extraCase) => {
    const examples = extraCase ? JSON.stringify({ ...JSON.parse(ex(stdout)), cases: [extraCase] }) : ex(stdout);
    const spec = base(); spec.checks[1].examples_sha256 = sha(examples);
    let out;
    await fixture(spec, async ({ call }) => { out = (await call('verify', { check_id: 'CHK-cli' })).evidence; }, { files: { 'app.cjs': TEXT_APP, 'contracts/examples.json': examples } });
    return out.interface_failures.map(f => `${f.case}:${f.expectation}`);
  };
  assert.deepEqual(await run(undefined), []);                        // texto y lista pasan sin contrato JSON
  assert.deepEqual(await run('json'), ['version:stdout_valid_json']); // la lista es JSON válido, el texto no
  assert.deepEqual(await run('json_object'), ['version:stdout_single_json', 'lista:stdout_single_json']);
  assert.deepEqual(await run('json_object', { id: 'v', args: ['--version'], expect: { exit: 0, stdout_single_json: false } }), []); // el caso manda
  assert.deepEqual(await run('xml'), ['*:examples_shape']);
});

// B2: conflictos de canal, código de salida, formato, zona horaria y codificación.
test('review_summary: possible_conflicts cubre canal, código de salida, formato, zona horaria y codificación', async () => {
  const kinds = (r, s) => lexicalConflicts(r, s).map(c => `${c.kind}:${c.term}`);
  assert.deepEqual(kinds('El código de salida es 3 ante entrada inválida.', 'Sale con código 1 ante entrada inválida'), ['exit_code:1']);
  assert.deepEqual(kinds('Exit 0 en éxito.', 'Exit 3 ante entrada inválida'), []); // condiciones distintas: sin contexto común
  assert.deepEqual(kinds('La exportación es en formato CSV.', 'Exporta en formato JSON'), ['format:json']);
  assert.deepEqual(kinds('La exportación es en formato CSV.', 'Lee la configuración JSON y exporta CSV'), []); // comparte la alternativa
  assert.deepEqual(kinds('Las fechas van en UTC.', 'Fechas en hora local'), ['timezone:local']);
  assert.deepEqual(kinds('El archivo se guarda en UTF-8.', 'Archivo guardado en latin-1'), ['encoding:latin-1']);
  assert.deepEqual(kinds('Los errores van por la salida estándar.', 'Errores JSON por stderr'), ['channel:stderr']);
  const spec = base({ allowed_effects: ['Emitir JSON por stdout y errores JSON por stderr'] });
  await fixture(spec, async ({ call }) => {
    const v = await call('spec_validate');
    assert.deepEqual(v.review_summary.possible_conflicts.map(c => c.kind), ['channel']);
    assert.match(v.review_summary.conflict_heuristic, /léxica/);
  });
});
