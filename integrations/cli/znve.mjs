#!/usr/bin/env node
// ZNVE 3 — CLI del motor para hosts sin MCP por stdio.
// No reimplementa nada: arranca el mismo servidor MCP (../mcp-server/dist/znve-mcp-server.js) como proceso
// hijo, le hace una llamada y termina. Mismas reglas, mismo estado (.znve/ del workspace).
//
//   node znve.mjs status                        Node, runners y dónde se leen config y aprobaciones
//   node znve.mjs selftest                      Ciclo completo en una carpeta temporal (incluye un check de interfaz)
//   node znve.mjs mcp-config --workspace <dir>  Bloque JSON para registrar el servidor MCP (stdio)
//   node znve.mjs workflow <operación> --workspace <dir> [--payload-file f.json | --payload '<json>']
//   node znve.mjs tool <herramienta> --workspace <dir> [--args-file f.json | --args '<json>']
//   node znve.mjs hash <archivo>                SHA-256 del archivo
//
// Configuración y aprobaciones viven FUERA de cualquier workspace:
//   %APPDATA%\znve\config.json y %APPDATA%\znve\approvals          (Windows)
//   $XDG_CONFIG_HOME/znve/ o ~/.config/znve/                         (resto)
//   ZNVE_CONFIG_DIR cambia esa carpeta. approvals: un hash de 64 hex por línea; '#' comenta.
// Un archivo de aprobaciones dentro del workspace se ignora: el agente que escribe en él podría aprobarse a sí mismo.
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.resolve(HERE, "..", "mcp-server");
const SERVER = path.join(ENGINE, "dist", "znve-mcp-server.js");
const OPERATIONS = ["spec_validate", "preflight", "verify", "freeze_tests", "gate", "checkpoint", "resume", "claim", "apply"];
const ZNVE_VARS = ["ZNVE_WORKSPACE", "ZNVE_APPROVED_SPECS", "ZNVE_RUNNERS", "ZNVE_RUNNER_ENV", "ZNVE_HOLDOUT_POLICY", "ZNVE_REQUIRE_PER_CRITERION_CHECKS", "ZNVE_MAX_REPEATED_FAILURES", "ZNVE_TEST_GUARD"];
const LEGACY_APPROVALS = ".znve-aprobaciones";
const DEFAULTS = { runners: {}, runner_env: [], holdout_policy: "auto", require_per_criterion_checks: true, max_repeated_failures: 3, test_guard: "auto" };

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const die = (message, code = 2) => { process.stderr.write(`znve: ${message}\n`); process.exit(code); };
const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };

function configDir() {
  if (process.env.ZNVE_CONFIG_DIR) return path.resolve(process.env.ZNVE_CONFIG_DIR);
  if (process.platform === "win32" && process.env.APPDATA) return path.join(process.env.APPDATA, "znve");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "znve");
}

function config() {
  const file = path.join(configDir(), "config.json");
  if (!fs.existsSync(file)) return { ...DEFAULTS, source: "valores por defecto (sin runners)" };
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")), source: file }; }
  catch (e) { die(`config.json inválido (${file}): ${e.message}`); }
}

function option(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (i + 1 >= args.length) die(`falta el valor de ${name}`);
  return args[i + 1];
}

function workspaceOf(args) {
  const ws = path.resolve(option(args, "--workspace") ?? process.cwd());
  if (!fs.existsSync(ws) || !fs.statSync(ws).isDirectory()) die(`workspace inexistente: ${ws}`);
  if (inside(ws, ENGINE) || inside(ENGINE, ws)) die("el workspace no puede contener el motor ni estar dentro de él");
  if (inside(configDir(), ws)) die("la carpeta de configuración y aprobaciones no puede estar dentro del workspace");
  return ws;
}

function jsonArg(args, inline, file) {
  const fileName = option(args, file);
  const text = fileName !== undefined ? fs.readFileSync(path.resolve(fileName), "utf8").replace(/^\uFEFF/, "") : option(args, inline) ?? "{}";
  try { return JSON.parse(text); } catch (e) { die(`JSON inválido en ${fileName !== undefined ? file : inline}: ${e.message}`); }
}

/** Operator approvals: ZNVE_APPROVED_SPECS from the operator's shell plus the approvals file outside every workspace. */
function approvals() {
  const fromEnv = (process.env.ZNVE_APPROVED_SPECS ?? "").split(",");
  const file = path.join(configDir(), "approvals");
  const fromFile = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/).map((l) => l.replace(/#.*/, "")) : [];
  return [...new Set([...fromEnv, ...fromFile].map((l) => l.trim().toLowerCase()).filter((l) => /^[0-9a-f]{64}$/.test(l)))];
}

function warnLegacy(ws) {
  if (fs.existsSync(path.join(ws, LEGACY_APPROVALS))) process.stderr.write(`znve: se ignora ${LEGACY_APPROVALS} del workspace; las aprobaciones viven en ${path.join(configDir(), "approvals")}\n`);
}

/** Environment for the server: host variables minus inherited ZNVE_*, then the operator configuration. */
function serverEnv(ws, cfg, extraApproved = []) {
  const env = { ...process.env };
  for (const k of ZNVE_VARS) delete env[k];
  Object.assign(env, {
    ZNVE_WORKSPACE: ws,
    ZNVE_APPROVED_SPECS: [...approvals(), ...extraApproved].join(","),
    ZNVE_RUNNERS: JSON.stringify(cfg.runners),
    ZNVE_RUNNER_ENV: (cfg.runner_env ?? []).join(","),
    ZNVE_HOLDOUT_POLICY: String(cfg.holdout_policy),
    ZNVE_TEST_GUARD: String(cfg.test_guard),
  });
  if (cfg.require_per_criterion_checks) env.ZNVE_REQUIRE_PER_CRITERION_CHECKS = "1";
  if (cfg.max_repeated_failures) env.ZNVE_MAX_REPEATED_FAILURES = String(cfg.max_repeated_failures);
  return env;
}

async function callTool(ws, cfg, name, args, extraApproved = []) {
  if (!fs.existsSync(SERVER)) die(`falta ${SERVER}: ejecuta npm install && npm run build en integrations/mcp-server`);
  const sdk = path.join(ENGINE, "node_modules", "@modelcontextprotocol", "sdk", "dist", "esm", "client");
  const { Client } = await import(pathToFileURL(path.join(sdk, "index.js")).href);
  const { StdioClientTransport } = await import(pathToFileURL(path.join(sdk, "stdio.js")).href);
  const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER], cwd: ws, env: serverEnv(ws, cfg, extraApproved), stderr: "pipe" });
  const client = new Client({ name: "znve-cli", version: "3.0.0" });
  await client.connect(transport);
  try {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 30 * 60 * 1000 });
    const text = (result.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    return { isError: Boolean(result.isError), text };
  } finally {
    await client.close();
  }
}

function print({ isError, text }) {
  let out = text;
  try { out = JSON.stringify(JSON.parse(text), null, 2); } catch { /* texto plano */ }
  process.stdout.write(out + "\n");
  process.exitCode = isError ? 1 : 0;
}

/** Full cycle in a temp workspace: behavioral check, interface check through run.json, freeze, gate. */
async function selfTest(cfg) {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "znve-selftest-"));
  const local = { ...cfg, runners: { node: process.execPath, ...cfg.runners } };
  try {
    const w = (rel, text) => { fs.mkdirSync(path.dirname(path.join(ws, rel)), { recursive: true }); fs.writeFileSync(path.join(ws, rel), text); };
    const examples = JSON.stringify({ format: 1, stdout: "json_object", cases: [
      { id: "ok", args: ["1"], expect: { exit: 0, stdout_json: { ok: true, value: 2 } } },
      { id: "error", args: ["x"], expect: { exit: 3, stdout_json: { ok: false } } },
    ] });
    w("contracts/examples.json", examples);
    w("tests/inc.test.cjs", "const {inc}=require('../src/inc.cjs');process.exit(inc(1)===2&&inc(0)===1?0:1);\n");
    w("src/inc.cjs", "exports.inc=n=>n+1;\n");
    w("app.cjs", "const n=Number(process.argv[2]);const ok=/^[0-9]+$/.test(process.argv[2]??'');process.stdout.write(JSON.stringify(ok?{ok:true,value:require('./src/inc.cjs').inc(n)}:{ok:false})+'\\n');process.exit(ok?0:3);\n");
    w("run.json", JSON.stringify({ build: [], run: ["node", "app.cjs"] }));
    const spec = {
      id: "selftest", revision: 1, objective: "autoprueba del motor",
      allowed_files: ["src/inc.cjs", "app.cjs", "run.json", "tests/inc.test.cjs"], required_files: ["contracts/examples.json"],
      test_files: ["tests/inc.test.cjs"],
      requirements: [{ id: "R1", text: "Incrementa un entero y responde un JSON por stdout" }],
      criteria: [
        { id: "AC-inc", description: "incremento", required: true, check_id: "CHK-inc", requirement_ids: ["R1"] },
        { id: "AC-cli", description: "interfaz", required: true, check_id: "CHK-cli", requirement_ids: ["R1"] },
      ],
      checks: [
        { id: "CHK-inc", runner: "node", argv: ["tests/inc.test.cjs"], timeout_ms: 60000 },
        { id: "CHK-cli", kind: "interface", runner: "interface", argv: [], timeout_ms: 60000, examples: "contracts/examples.json", examples_sha256: sha256(examples) },
      ],
      assumptions: [], risk_budget: { impact: "low", uncertainty: "low", minimum_evidence: "local" },
    };
    w("spec.json", JSON.stringify(spec, null, 2));
    const specHash = sha256(fs.readFileSync(path.join(ws, "spec.json")));
    const call = async (operation, payload) => JSON.parse((await callTool(ws, local, "znve_workflow", { operation, payload: { spec_path: "spec.json", ...payload } }, [specHash])).text);
    const steps = [];
    const v = await call("spec_validate", {}); steps.push({ op: "spec_validate", host_approved: v.host_approved, conflicts: v.review_summary?.possible_conflicts?.length });
    const pre = await call("preflight", {}); steps.push({ op: "preflight", ready: pre.ready });
    const f = await call("freeze_tests", {}); steps.push({ op: "freeze_tests", tests_first: f.tests_first });
    const ids = [];
    for (const c of spec.checks) { const r = await call("verify", { check_id: c.id }); ids.push(r.evidence?.id); steps.push({ op: `verify ${c.id}`, state: r.evidence?.state ?? r.status, interface_failures: r.evidence?.interface_failures }); }
    const g = await call("gate", { evidence_ids: ids.filter(Boolean) }); steps.push({ op: "gate", accepted: g.accepted, reasons: g.reasons });
    return { ok: g.accepted === true, steps };
  } finally {
    fs.rmSync(ws, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function mcpConfig(ws) {
  const env = serverEnv(ws, config());
  const keep = Object.fromEntries(ZNVE_VARS.filter((k) => env[k] !== undefined).map((k) => [k, env[k]]));
  return { mcpServers: { "znve-engine": { command: process.execPath, args: [SERVER], env: keep } } };
}

const [cmd, ...rest] = process.argv.slice(2);
switch (cmd) {
  case "status":
  case "selftest": {
    const cfg = config();
    const node = Number(process.versions.node.split(".")[0]);
    const runners = Object.entries(cfg.runners).map(([name, exe]) => ({ name, exe, ok: fs.existsSync(exe) && fs.statSync(exe).isFile() }));
    const report = { znve: "3.0.0", node: process.versions.node, node_ok: node >= 20, engine_built: fs.existsSync(SERVER), config: cfg.source, approvals_file: path.join(configDir(), "approvals"), approvals: approvals().length, runners };
    if (cmd === "selftest") report.selftest = await selfTest(cfg);
    report.ready = report.node_ok && report.engine_built && runners.every((r) => r.ok) && (cmd === "status" || report.selftest.ok);
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    process.exitCode = report.ready ? 0 : 1;
    break;
  }
  case "mcp-config":
    process.stdout.write(JSON.stringify(mcpConfig(workspaceOf(rest)), null, 2) + "\n");
    break;
  case "workflow": {
    const [operation] = rest;
    if (!OPERATIONS.includes(operation)) die(`operación desconocida '${operation}'. Válidas: ${OPERATIONS.join(", ")}`);
    const ws = workspaceOf(rest); warnLegacy(ws);
    print(await callTool(ws, config(), "znve_workflow", { operation, payload: jsonArg(rest, "--payload", "--payload-file") }));
    break;
  }
  case "tool": {
    const [name] = rest;
    if (!/^znve_[a-z_]+$/.test(name ?? "")) die("indica la herramienta, p. ej. znve_help");
    const ws = workspaceOf(rest); warnLegacy(ws);
    print(await callTool(ws, config(), name, jsonArg(rest, "--args", "--args-file")));
    break;
  }
  case "hash": {
    if (!rest[0]) die("indica el archivo");
    process.stdout.write(sha256(fs.readFileSync(path.resolve(rest[0]))) + "\n");
    break;
  }
  default:
    die("uso: node znve.mjs status | selftest | mcp-config | workflow <op> | tool <nombre> | hash <archivo>");
}
