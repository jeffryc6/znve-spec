#!/usr/bin/env python3
"""
ZNVE Artifact Compiler (solo biblioteca estándar de Python).

Genera las directivas de Claude, Gemini, Codex, Copilot, Cursor, DeepSeek, Ollama, OpenRouter y
Antigravity, el manual protocols/COMMANDS.md y los paquetes znve.zip a partir de una sola
fuente de verdad: master_spec.json.

Uso:
    python znve-auto/builder.py            # genera o sincroniza los artefactos
    python znve-auto/builder.py --verify   # sale con código 1 si hay drift
    python znve-auto/builder.py --diff     # muestra el diff de cada archivo desfasado
"""

from __future__ import annotations

import argparse
import difflib
import html
import io
import json
import re
import sys
import zipfile
from pathlib import Path

AUTO_DIR = Path(__file__).resolve().parent
REPO_ROOT = AUTO_DIR.parent
SPEC_PATH = AUTO_DIR / "master_spec.json"
TEMPLATES_DIR = AUTO_DIR / "templates"

# {{clave}} inserta un bloque del contexto; {{> archivo.tmpl}} incluye otra plantilla.
PLACEHOLDER = re.compile(r"\{\{\s*(>?)\s*([\w.\-]+)\s*\}\}")
MAX_INCLUDE_DEPTH = 5

# Fecha fija para que znve.zip sea reproducible byte a byte.
ZIP_DATE = (1980, 1, 1, 0, 0, 0)

# Bloque gestionado dentro de un archivo escrito a mano. Los marcadores pueden ir en un
# comentario de Python (#), de línea (//), dentro de un bloque /** ... */ ( * ) o en un
# comentario HTML/Markdown (<!-- ... -->).
# Un archivo puede tener varios bloques con nombre: '>>> znve:generated:<nombre>'.
_MARK = r"^[ \t]*(?:#|//|\*|<!--)[ \t]*"


def region_pattern(name: str = "") -> re.Pattern:
    tag = re.escape("znve:generated" + (f":{name}" if name else "")) + r"(?![:\w])"
    return re.compile(_MARK + ">>> " + tag + r"[^\n]*\n(.*?)" + _MARK + "<<< " + tag, re.S | re.M)


class SpecError(Exception):
    """La especificación o una plantilla no permiten generar los artefactos."""


# ---------------------------------------------------------------------------
# Carga
# ---------------------------------------------------------------------------

def load_spec(path: Path = SPEC_PATH) -> dict:
    if not path.exists():
        raise SpecError(f"No se encontró la especificación maestra en {path}")
    spec = json.loads(path.read_text(encoding="utf-8"))
    ids = [c["id"] for c in spec["commands"]]
    for section in spec["sections"]:
        for cid in section["commands"]:
            if cid not in ids:
                raise SpecError(f"La sección '{section['title_es']}' referencia un comando inexistente: {cid}")
    profile_ids = [p["id"] for p in spec.get("agent_profiles", [])]
    if len(profile_ids) != len(set(profile_ids)):
        raise SpecError("agent_profiles tiene identificadores duplicados")
    for target in spec["targets"]:
        if "agent" in target and target["agent"] not in profile_ids:
            raise SpecError(f"{target['output']}: el perfil de agente '{target['agent']}' no existe")
    return spec


def command_map(spec: dict) -> dict:
    return {c["id"]: c for c in spec["commands"]}


# ---------------------------------------------------------------------------
# Bloques reutilizables (cada uno es texto listo para insertar en una plantilla)
# ---------------------------------------------------------------------------

def cap(text: str) -> str:
    return text[:1].upper() + text[1:] if text else text


def help_block(spec: dict) -> str:
    lines = [f"🛠️ CATÁLOGO DE COMANDOS ZNVE v{spec['version']}:"]
    for c in spec["commands"]:
        lines.append(f"• {c['name']:<19}: {c['summary_es']}")
    lines += [
        "",
        "📋 REGLA POR DEFECTO (SIN COMANDO):",
        "Toda respuesta técnica se estructura en 4 bloques:",
        default_format_short(spec) + ".",
        "",
        spec["invocation"]["usage_es"],
    ]
    return "\n".join(lines)


def default_format_short(spec: dict) -> str:
    blocks = spec["default_format"]["blocks"]
    return " -> ".join(f"[{i}] {b['short_es']}" for i, b in enumerate(blocks, 1))


def default_format_md(spec: dict) -> str:
    blocks = spec["default_format"]["blocks"]
    return "\n".join(f"{i}. `{b['label_es']}` — {b['desc_es']}" for i, b in enumerate(blocks, 1))


def default_format_plain(spec: dict) -> str:
    blocks = spec["default_format"]["blocks"]
    return "\n".join(f"{b['label_es']} ({b['desc_es'].rstrip('.')})" for b in blocks)


def default_format_en(spec: dict) -> str:
    blocks = spec["default_format"]["blocks"]
    return "\n".join(f"{i}. `{b['label_en']}`: {b['desc_en']}" for i, b in enumerate(blocks, 1))


def guardrails_md(spec: dict) -> str:
    return "\n".join(
        f"{i}. **{g['title_es']}.** {g['text_es']}" for i, g in enumerate(spec["guardrails"], 1)
    )


def guardrails_caps(spec: dict) -> str:
    return "\n".join(
        f"{i}. {g['title_es'].upper()}: {g['text_es']}" for i, g in enumerate(spec["guardrails"], 1)
    )


def guardrails_en(spec: dict) -> str:
    return "\n".join(f"{i}. {g['text_en']}" for i, g in enumerate(spec["guardrails"], 1))


def scenario_table_md(spec: dict) -> str:
    rows = ["| Escenario | Comando | Propósito |", "|---|---|---|"]
    rows += [f"| {s['label_es']} | {s['flow']} | {s['purpose_es']} |" for s in spec["scenarios"]]
    return "\n".join(rows)


def modes_list_md(spec: dict) -> str:
    return "\n".join(f"{s['id']}. **{s['mode_es']}** — {s['flow']}" for s in spec["scenarios"] if s["id"])


def invocation_md(spec: dict) -> str:
    return "\n".join(f"- {form}" for form in spec["invocation"]["forms_es"])


def contract_rules_md(spec: dict, indent: str = "") -> str:
    rules = spec["contract_rules"]
    out = [f"{indent}- **Stack por plataforma (`--platform`):**"]
    out += [
        f"{indent}  - **{s['platform']}** (`{s['flag']}`): {s['stack']} · persistencia: {s['persistence']}."
        for s in rules["stack"]
    ]
    out.append(f"{indent}- **Excepciones al Anti-Bloat Fence:** {rules['exception_rule_es']}")
    out.append(f"{indent}- **Lista de chequeo de solidez:**")
    out += [
        f"{indent}  {i}. **{c['title_es']}:** {c['desc_es']}" for i, c in enumerate(rules["checklist"], 1)
    ]
    out.append(
        f"{indent}- **Criterio de parada:** al cumplirse los {len(rules['checklist'])} puntos, emite "
        f"\"{rules['stop_criterion']}\" y detén la generación."
    )
    out.append(f"{indent}- **Modo `--delta` (In-Flight):**")
    out += [f"{indent}  {i}. {step}" for i, step in enumerate(rules["delta_steps_es"], 1)]
    return "\n".join(out)


def command_heading(c: dict) -> str:
    return f"`{c['name']}` — {c['title_es']}"


def outputs_numbered_md(c: dict, indent: str = "  ") -> str:
    return "\n".join(
        f"{indent}{i}. `{o['label_es']}` — {o['desc_es']}" for i, o in enumerate(c["outputs"], 1)
    )


def phases_md(c: dict, indent: str = "  ") -> str:
    return "\n".join(
        f"{indent}{i}. **{p['label_es']}:** {p['desc_es']}" for i, p in enumerate(c["phases"], 1)
    )


def command_full_md(spec: dict, c: dict) -> str:
    """Bloque de un comando en estilo skill (Claude, Antigravity)."""
    lines = [f"### {command_heading(c)}"]
    if c["syntax"] != c["name"]:
        lines.append(f"- **Sintaxis:** `{c['syntax']}`")
    lines.append(f"- **Activación:** {c['activation_es']}")
    lines.append(f"- **Directiva:** {c['directive_es']}")
    if c["id"] == "help":
        lines.append("- **Salida:** imprime exactamente este bloque, sin texto adicional:")
        lines += ["", "```text", help_block(spec), "```"]
    elif c.get("phases"):
        lines.append("- **Fases:**")
        lines.append(phases_md(c))
    else:
        lines.append("- **Salida:**")
        lines.append(outputs_numbered_md(c))
    if c["id"] == "contract":
        lines.append(contract_rules_md(spec))
    return "\n".join(lines)


def commands_full_md(spec: dict) -> str:
    cmds = command_map(spec)
    parts = []
    for section in spec["sections"]:
        block = [f"## {section['title_es']}", ""]
        block.append("\n\n".join(command_full_md(spec, cmds[cid]) for cid in section["commands"]))
        parts.append("\n".join(block))
    return "\n\n---\n\n".join(parts)


def command_compact(c: dict, lang: str) -> str:
    """Una línea por comando para directivas compactas (Copilot, DeepSeek, Ollama...)."""
    aliases = [a for a in c["aliases"] if a.startswith("/znve-")]
    if lang == "en":
        names = " or ".join(f"`{n}`" for n in [c["name"], *aliases])
        text = c["directive_en"]
        if c.get("phases"):
            text += " Phases: " + " -> ".join(p["short_en"] for p in c["phases"]) + "."
        elif c["outputs"]:
            text += " Output: " + "; ".join(f"{i}) {o['label_en']}" for i, o in enumerate(c["outputs"], 1)) + "."
        extra = c.get("compact_extra_en")
    else:
        names = " o ".join(f"`{n}`" for n in [c["name"], *aliases])
        text = cap(c["directive_es"])
        if c["read_only"] and "solo lectura" not in text.lower():
            text = "SOLO LECTURA. " + text
        if c.get("phases"):
            text += " Fases: " + " -> ".join(p["short_es"] for p in c["phases"]) + "."
        elif c["outputs"]:
            text += " Salida: " + "; ".join(f"{i}) {o['label_es']}" for i, o in enumerate(c["outputs"], 1)) + "."
        extra = c.get("compact_extra_es")
    if extra:
        text += " " + extra
    return f"- {names}: {text}"


def commands_compact(spec: dict, lang: str = "es", heading: str = "###") -> str:
    cmds = command_map(spec)
    key = "caps_en" if lang == "en" else "caps_es"
    parts = []
    for section in spec["sections"]:
        title = f"{heading} {section[key]}" if heading else section[key]
        lines = [title] + [command_compact(cmds[cid], lang) for cid in section["commands"]]
        parts.append("\n".join(lines))
    return "\n\n".join(parts)


def chameleon_table_md(spec: dict) -> str:
    rows = ["| Plataforma | Prioridades ZNVE | Antipatrones prohibidos |", "|---|---|---|"]
    rows += [
        f"| **{p['name']}** | {p['priorities']} | {p['antipatterns']} |" for p in spec["chameleon"]["platforms"]
    ]
    return "\n".join(rows)


def chameleon_verification_md(spec: dict) -> str:
    return "\n".join(
        f"- **{p['name'].split(' (')[0]}:** {p['verification']}"
        for p in spec["chameleon"]["platforms"]
        if p["verification"]
    )


def chameleon_bullets(spec: dict, bold: bool = True) -> str:
    fmt = "- **{name}:** Prioriza {pri} Prohibido: {anti}" if bold else "- {name}: Prioriza {pri} Prohibido: {anti}"
    return "\n".join(
        fmt.format(name=p["name"], pri=p["priorities"], anti=p["antipatterns"])
        for p in spec["chameleon"]["platforms"]
    )


def agent_profile(spec: dict, agent_id: str) -> dict:
    for profile in spec["agent_profiles"]:
        if profile["id"] == agent_id:
            return profile
    raise SpecError(f"El perfil de agente '{agent_id}' no existe en agent_profiles")


def profile_metric(profile: dict, lang: str) -> str:
    metrics = [f"`{m}`" for m in profile["metrics"]]
    if not metrics:
        return "no visible en el cliente" if lang == "es" else "not visible in the client"
    return (" y " if lang == "es" else " and ").join(metrics)


def profile_fields(profile: dict, lang: str) -> list:
    """(etiqueta, texto) de cada campo del perfil en el idioma pedido."""
    labels = (
        ("Prefijo fijo", "Fixed prefix", "prefix"),
        ("Invalida la caché", "Invalidates the cache", "invalidators"),
        ("Corte de sesión", "Session cut", "session_cut"),
        ("Configuración por fase", "Configuration per phase", "phase_config"),
    )
    rows = [(es if lang == "es" else en, profile[f"{key}_{lang}"]) for es, en, key in labels]
    rows.append(("Medición" if lang == "es" else "Measurement", profile_metric(profile, lang)))
    return rows


def agent_layer_body_md(spec: dict, agent_id: str) -> str:
    """Regla común de fases más el perfil del asistente (solo el suyo, para acotar los tokens)."""
    profile = agent_profile(spec, agent_id)
    lines = [spec["agent_layer"]["phase_rule_es"], "", f"**Perfil activo: {profile['name']}.**"]
    lines += [f"- **{label}:** {text}." for label, text in profile_fields(profile, "es")]
    return "\n".join(lines)


def agent_layer_md(spec: dict, agent_id: str) -> str:
    return f"## 🧠 {spec['agent_layer']['title_es']}\n\n{agent_layer_body_md(spec, agent_id)}"


def agent_layer_plain(spec: dict, agent_id: str) -> str:
    profile = agent_profile(spec, agent_id)
    lines = [f"🧠 {spec['agent_layer']['title_es'].upper()}:", spec["agent_layer"]["phase_rule_es"], f"PERFIL ACTIVO: {profile['name']}."]
    lines += [f"- {label}: {text}." for label, text in profile_fields(profile, "es")]
    return "\n".join(lines)


def agent_layer_en(spec: dict, agent_id: str) -> str:
    layer = spec["agent_layer"]
    profile = agent_profile(spec, agent_id)
    lines = [f"## {layer['title_en'].upper()}:", layer["phase_rule_en"], f"Active profile: {profile['name']}."]
    lines += [f"- {label}: {text}." for label, text in profile_fields(profile, "en")]
    return "\n".join(lines)


def agent_profiles_table_md(spec: dict) -> str:
    """Tabla completa de perfiles para el manual (las directivas llevan solo el suyo)."""
    rows = ["| Asistente | Prefijo fijo | Invalida la caché | Corte de sesión | Configuración por fase | Medición |", "|---|---|---|---|---|---|"]
    for p in spec["agent_profiles"]:
        rows.append(
            f"| **{p['name']}** | {p['prefix_es']} | {p['invalidators_es']} | {p['session_cut_es']} | "
            f"{p['phase_config_es']} | {profile_metric(p, 'es')} |"
        )
    return "\n".join(rows)


def mcp_contract_md(spec: dict) -> str:
    """Contrato del único servidor MCP compartido, para el manual."""
    c = spec["mcp"]["contract"]
    lines = [f"### Contrato de respuesta (servidor MCP compartido {c['server_version']})", "", c["intro_es"], ""]
    lines += ["| `status` | Significado |", "|---|---|"]
    lines += [f"| `{s['status']}` | {s['desc_es']} |" for s in c["statuses"]]
    lines += ["", "| Herramienta | Campos de la respuesta |", "|---|---|"]
    lines += [f"| `{s['tool']}` | {s['fields_es']} |" for s in c["shapes"]]
    lines += ["", "| `code` | `status` | Cuándo |", "|---|---|---|"]
    lines += [f"| `{e['code']}` | `{e['status']}` | {e['desc_es']} |" for e in c["error_codes"]]
    return "\n".join(lines)


def contract_ts(spec: dict) -> str:
    """Estado de cada código de error y librerías vetadas por defecto del servidor MCP."""
    c = spec["mcp"]["contract"]
    status = ", ".join(f'{e["code"]}: "{e["status"]}"' for e in c["error_codes"])
    banned = json.dumps(c["default_banned_libraries"], ensure_ascii=False)
    return (
        f'const ZNVE_VERSION = "{spec["version"]}";\n'
        f'const ERROR_STATUS: Record<string, "REJECTED" | "ERROR"> = {{ {status} }};\n'
        f"const DEFAULT_BANNED_LIBRARIES: string[] = {banned};"
    )


def secrets_ts(spec: dict) -> str:
    """Lista de secretos denegada del servidor MCP (misma fuente que la de Python)."""
    deny = json.dumps(spec["secrets"]["deny"], ensure_ascii=False)
    allow = json.dumps(spec["secrets"]["allow"], ensure_ascii=False)
    return f"const SECRET_DENY: string[] = {deny};\nconst SECRET_ALLOW: string[] = {allow};"


def quick_reference_table_md(spec: dict) -> str:
    rows = ["| Comando / Herramienta | Tipo | Modos o fase |", "|---|---|---|"]
    for c in spec["commands"]:
        modes = "Modo " + ", ".join(str(m) for m in c["modes"]) if c["modes"] else "Todos"
        rows.append(f"| `{c['name']}` | Comando de barra | {modes} |")
    for t in spec["mcp"]["tools"]:
        rows.append(f"| `{t['name']}` | Herramienta MCP | {t['phase']} |")
    return "\n".join(rows)


def commands_manual_md(spec: dict) -> str:
    parts = []
    for i, c in enumerate(spec["commands"], 1):
        lines = [f"### {i}. {command_heading(c)}", ""]
        lines.append(f"- **Sintaxis:** `{c['syntax']}`")
        lines.append(f"- **Cuándo se usa:** {cap(c['activation_es'])}")
        lines.append(f"- **Restricción:** {cap(c['directive_es'])}")
        lines.append(f"- **Entornos recomendados:** {c['environments_es']}")
        if c["id"] == "help":
            lines.append("- **Salida:** el catálogo de comandos:")
            lines += ["", "```text", help_block(spec), "```", ""]
        elif c.get("phases"):
            lines.append("- **Fases:**")
            lines.append(phases_md(c))
        else:
            lines.append("- **Formato de entrega:**")
            lines.append(outputs_numbered_md(c))
        if c["id"] == "contract":
            lines.append(contract_rules_md(spec))
        lines += ["- **Ejemplo:**", "", "```text", c["example_es"], "```"]
        parts.append("\n".join(lines))
    return "\n\n".join(parts)


def mcp_tools_md(spec: dict) -> str:
    parts = []
    for i, t in enumerate(spec["mcp"]["tools"], 1):
        lines = [f"### {i}. `{t['name']}`", ""]
        lines.append(f"- **Fase:** {t['phase']}")
        lines.append(f"- **Qué hace:** {t['summary_es']}")
        lines.append("- **Parámetros:**")
        for p in t["params"]:
            req = "obligatorio" if p["required"] else "opcional"
            lines.append(f"  - `{p['name']}` ({p['type']}, {req}): {p['desc_es']}")
        lines.append(f"- **Comportamiento:** {t['behavior_es']}")
        parts.append("\n".join(lines))
    return "\n\n".join(parts)


def mcp_tools_list_md(spec: dict) -> str:
    return "\n".join(f"- `{t['name']}`: {t['summary_es']}" for t in spec["mcp"]["tools"])


def integrations_md(spec: dict) -> str:
    parts = []
    for i, integ in enumerate(spec["integrations"], 1):
        lines = [f"### {i}. {integ['name']}", ""]
        for step in integ["steps_es"]:
            if isinstance(step, str):
                lines.append(f"- {step}")
                continue
            code = spec["mcp"]["config_example"] if step["code"] == "@mcp.config_example" else step["code"]
            lines += ["", f"```{step['lang']}", code, "```", ""]
        parts.append("\n".join(lines).rstrip())
    return "\n\n".join(parts)


def workflows_md(spec: dict) -> str:
    parts = []
    for wf in spec["workflows"]:
        steps = [f"{i}. {actor:<8} --> {text}" for i, (actor, text) in enumerate(wf["steps"], 1)]
        parts.append("\n".join([f"### {wf['title_es']}", "", "```text", *steps, "```"]))
    return "\n\n".join(parts)


def py_string(text: str) -> str:
    """Literal Python legible para un bloque de texto; repr() si el texto rompería las triples comillas."""
    if '"""' in text or "\\" in text:
        return repr(text)
    return f'"""\n{text}\n""".strip()'


def mcp_ts_tool_docs(spec: dict) -> str:
    """Descripciones de las herramientas y sus parámetros para el servidor MCP (tools/list)."""
    docs = {
        t["name"]: {
            "title": t["title_es"],
            "description": f"{t['summary_es']} {t['behavior_es']}",
            "params": {p["name"]: p["desc_es"] for p in t["params"]},
        }
        for t in spec["mcp"]["tools"]
    }
    body = json.dumps(docs, ensure_ascii=False, indent=2)
    return f"const TOOL_DOCS: Record<string, {{ title: string; description: string; params: Record<string, string> }}> = {body};"


COMMAND_REQUEST = "$ARGUMENTS"


def command_prompt_md(spec: dict, c: dict, request: str) -> str:
    """Cuerpo de un comando invocable (comando de Claude Code y prompt MCP): la directiva completa del comando."""
    modes = ", ".join(str(m) for m in c["modes"])
    scope = (f", modo {modes}" if len(c["modes"]) == 1 else f", modos {modes}") if 0 < len(c["modes"]) < 6 else ""
    lines = [f"Aplica el comando ZNVE `{c['name']}` (ZNVE v{spec['version']}{scope}) a: {request}", ""]
    if c["id"] == "help":
        lines.append("Imprime exactamente este bloque, sin texto adicional:")
        lines += ["", "```text", help_block(spec), "```", ""]
    else:
        lines.append("Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.")
        if c["syntax"] != c["name"]:
            lines.append(f"Sintaxis: `{c['syntax']}`.")
        lines += ["", f"- **Cuándo:** {c['activation_es']}", f"- **Directiva:** {cap(c['directive_es'])}"]
        if c["read_only"]:
            lines.append("- **Solo lectura:** no edites archivos ni ejecutes nada que modifique el sistema.")
        if c.get("phases"):
            lines += ["- **Fases:**", phases_md(c)]
        else:
            lines += ["- **Entrega, en este orden:**", outputs_numbered_md(c)]
        if c["id"] == "contract":
            lines.append(contract_rules_md(spec))
        lines.append("")
    lines.append(f"**Herramientas MCP (servidor `znve`):** {c['mcp_es']} "
                 "Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.")
    lines += ["", "El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`."]
    return "\n".join(lines)


def command_description(spec: dict, c: dict) -> str:
    modes = ", ".join(str(m) for m in c["modes"])
    tail = (f" Modo {modes}." if len(c["modes"]) == 1 else f" Modos {modes}.") if 0 < len(c["modes"]) < 6 else ""
    ro = " Solo lectura." if c["read_only"] else ""
    return f"ZNVE {c['name']} — {c['title_es']}: {c['summary_es'][0].lower()}{c['summary_es'][1:]}{tail}{ro}"


def command_argument_hint(c: dict) -> str:
    rest = c["syntax"][len(c["name"]):].strip()
    return (rest + " <petición>").strip() if c["id"] != "help" else ""


def claude_command_md(spec: dict, c: dict) -> str:
    """Comando de Claude Code (integrations/claude/commands/<nombre>.md)."""
    head = ["---", f"description: {command_description(spec, c)}"]
    hint = command_argument_hint(c)
    if hint:
        head.append(f"argument-hint: {hint}")
    head += ["---", "", "<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->", "", ""]
    return normalize("\n".join(head) + command_prompt_md(spec, c, COMMAND_REQUEST) + "\n")


def claude_commands(spec: dict) -> dict:
    return {f"integrations/claude/commands/{c['name'][1:]}.md": claude_command_md(spec, c) for c in spec["commands"]}


def mcp_ts_prompts(spec: dict) -> str:
    """Prompts MCP: un comando /znve-* por prompt (en Claude Code, /mcp__znve__<id>)."""
    prompts = [
        {
            "name": c["id"],
            "title": f"ZNVE {c['name']} — {c['title_es']}",
            "description": command_description(spec, c),
            "text": command_prompt_md(spec, c, PROMPT_REQUEST),
        }
        for c in spec["commands"]
    ]
    body = json.dumps(prompts, ensure_ascii=False, indent=2)
    return ("const PROMPT_REQUEST = " + json.dumps(PROMPT_REQUEST) + ";\n"
            "const PROMPTS: { name: string; title: string; description: string; text: string }[] = " + body + ";")


PROMPT_REQUEST = "{{peticion}}"


def readme_commands_md(spec: dict) -> str:
    rows = [
        "| Command / Comando | Mode / Modo | Purpose | Propósito |",
        "| :--- | :--- | :--- | :--- |",
    ]
    for c in spec["commands"]:
        modes = ", ".join(str(m) for m in c["modes"]) if c["modes"] else "—"
        rows.append(f"| `{c['syntax']}` | {modes} | {c['summary_en']} | {c['summary_es']} |")
    return "\n".join(rows)


def spec_commands_md(spec: dict) -> str:
    lines = []
    for c in spec["commands"]:
        modes = "todos" if not c["modes"] else "modo " + ", ".join(str(m) for m in c["modes"])
        ro = " Solo lectura." if c["read_only"] else ""
        lines.append(f"* `{c['syntax']}` ({modes}): {c['summary_es']}{ro}")
    return "\n".join(lines)


def index_commands_html(spec: dict) -> str:
    """Catálogo en los dos idiomas de la web; el CSS muestra el del <html lang> activo."""
    width = max(len(c["name"]) for c in spec["commands"])
    blocks = []
    for lang in ("es", "en"):
        body = "\n".join(
            f"{html.escape(c['name']):<{width}}  --&gt; {html.escape(c[f'summary_{lang}'])}" for c in spec["commands"]
        )
        blocks.append(f'        <pre class="commands" data-l="{lang}" lang="{lang}">\n{body}</pre>')
    return "\n".join(blocks)


def build_context(spec: dict) -> dict:
    notice = "Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano."
    return {
        "name": spec["name"],
        "title": spec["title"],
        "version": spec["version"],
        "author": spec["author"],
        "license": spec["license"],
        "license_spdx": spec["license"].split(" (")[0],
        "source": spec["source"],
        "axiom_1_es": spec["axioms"][0]["es"],
        "axiom_2_es": spec["axioms"][1]["es"],
        "axiom_1_en": spec["axioms"][0]["en"],
        "axiom_2_en": spec["axioms"][1]["en"],
        "generated_md": f"<!-- {notice} -->",
        "generated_hash": f"# {notice}",
        "generated_plain": notice,
        "help_block": help_block(spec),
        "guardrails_md": guardrails_md(spec),
        "guardrails_caps": guardrails_caps(spec),
        "guardrails_en": guardrails_en(spec),
        "scenario_table_md": scenario_table_md(spec),
        "modes_list_md": modes_list_md(spec),
        "invocation_md": invocation_md(spec),
        "invocation_fallback": spec["invocation"]["fallback_es"],
        "stop_criterion": spec["contract_rules"]["stop_criterion"],
        "agent_profiles_table_md": agent_profiles_table_md(spec),
        "agent_phase_rule_md": spec["agent_layer"]["phase_rule_es"],
        "secrets_ts": secrets_ts(spec),
        "contract_ts": contract_ts(spec),
        "mcp_contract_md": mcp_contract_md(spec),
        "next_guardrail_number": str(len(spec["guardrails"]) + 1),
        "commands_full_md": commands_full_md(spec),
        "commands_compact_md": commands_compact(spec, "es", "###"),
        "commands_compact_h4": commands_compact(spec, "es", "####"),
        "commands_compact_plain": commands_compact(spec, "es", ""),
        "commands_compact_en": commands_compact(spec, "en", "###"),
        "commands_manual_md": commands_manual_md(spec),
        "quick_reference_table_md": quick_reference_table_md(spec),
        "mcp_tools_md": mcp_tools_md(spec),
        "mcp_tools_list_md": mcp_tools_list_md(spec),
        "mcp_tool_names_md": ", ".join(f"`{t['name']}`" for t in spec["mcp"]["tools"]),
        "integrations_md": integrations_md(spec),
        "workflows_md": workflows_md(spec),
        "chameleon_intro": spec["chameleon"]["intro_es"],
        "chameleon_table_md": chameleon_table_md(spec),
        "chameleon_verification_md": chameleon_verification_md(spec),
        "chameleon_bullets_md": chameleon_bullets(spec, bold=True),
        "chameleon_plain": chameleon_bullets(spec, bold=False),
        "default_format_md": default_format_md(spec),
        "default_format_plain": default_format_plain(spec),
        "default_format_en": default_format_en(spec),
        "default_format_short": default_format_short(spec),
        "default_format_note": spec["default_format"]["conceptual_note_es"],
        "mcp_ts_help_fallback": "const HELP_FALLBACK =\n  " + json.dumps(
            f"[ZNVE_HELP_FALLBACK] protocols/COMMANDS.md no disponible. Comandos ZNVE v{spec['version']}: "
            + ", ".join(c["name"] for c in spec["commands"]) + ".",
            ensure_ascii=False,
        ) + ";",
        "mcp_ts_tool_docs": mcp_ts_tool_docs(spec),
        "mcp_ts_prompts": mcp_ts_prompts(spec),
        "readme_commands_md": readme_commands_md(spec),
        "spec_commands_md": spec_commands_md(spec),
        "index_commands_html": index_commands_html(spec),
        "mcp_ts_header": "\n".join([
            f" * Framework: Zero-Noise Vibe Engineering (ZNVE) v{spec['version']}",
            f" * Axioma 1: \"{spec['axioms'][0]['es']}\"",
            f" * Axioma 2: \"{spec['axioms'][1]['es']}\"",
        ]),
    }


# ---------------------------------------------------------------------------
# Plantillas
# ---------------------------------------------------------------------------

def render(text: str, ctx: dict, source: str, depth: int = 0) -> str:
    if depth > MAX_INCLUDE_DEPTH:
        raise SpecError(f"Demasiados niveles de inclusión en {source}")

    def substitute(match: re.Match) -> str:
        include, key = match.group(1), match.group(2)
        if include:
            partial = TEMPLATES_DIR / key
            if not partial.exists():
                raise SpecError(f"{source}: la plantilla incluida '{key}' no existe")
            return render(partial.read_text(encoding="utf-8"), ctx, key, depth + 1).rstrip("\n")
        if key not in ctx:
            raise SpecError(f"{source}: marcador desconocido '{{{{{key}}}}}'")
        return ctx[key]

    return PLACEHOLDER.sub(substitute, text)


def normalize(text: str) -> str:
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").split("\n")]
    return "\n".join(lines).strip("\n") + "\n"


def apply_region(rel: str, block: str, name: str = "", base: str | None = None) -> str:
    """Sustituye un bloque gestionado de un archivo escrito a mano y conserva el resto."""
    text = base if base is not None else current_text(REPO_ROOT / rel)
    if text is None:
        raise SpecError(f"{rel}: el archivo no existe")
    match = region_pattern(name).search(text)
    if not match:
        tag = "znve:generated" + (f":{name}" if name else "")
        raise SpecError(f"{rel}: faltan los marcadores '>>> {tag}' / '<<< {tag}'")
    return normalize(text[:match.start(1)] + block.strip("\n") + "\n" + text[match.end(1):])


def render_targets(spec: dict) -> dict:
    """Devuelve {ruta relativa: contenido} de todos los artefactos de texto."""
    ctx = build_context(spec)
    outputs = {}
    for target in spec["targets"]:
        tmpl_path = TEMPLATES_DIR / target["template"]
        if not tmpl_path.exists():
            raise SpecError(f"Falta la plantilla {tmpl_path.relative_to(REPO_ROOT)}")
        target_ctx = ctx
        if "agent" in target:
            agent_id = target["agent"]
            target_ctx = {
                **ctx,
                "agent_layer_body_md": agent_layer_body_md(spec, agent_id),
                "agent_layer_md": agent_layer_md(spec, agent_id),
                "agent_layer_plain": agent_layer_plain(spec, agent_id),
                "agent_layer_en": agent_layer_en(spec, agent_id),
            }
        outputs[target["output"]] = normalize(render(tmpl_path.read_text(encoding="utf-8"), target_ctx, target["template"]))
    for region in spec.get("regions", []):
        if region["block"] not in ctx:
            raise SpecError(f"{region['output']}: bloque desconocido '{region['block']}'")
        rel = region["output"]
        outputs[rel] = apply_region(rel, ctx[region["block"]], region.get("name", ""), outputs.get(rel))
    for name, schema in spec.get("workflow", {}).get("schemas", {}).items():
        outputs[f"schemas/{name}.schema.json"] = json.dumps({"$schema": "https://json-schema.org/draft/2020-12/schema", **schema}, ensure_ascii=False, indent=2) + "\n"
    extension = "\n## Spec-Driven Agent Engineering\n\n" + spec["workflow"]["principles_es"] + "\n\n" + "\n".join("- " + r for r in spec["workflow"]["rules_es"]) + "\n"
    for target in spec["targets"]:
        if target.get("agent") and target.get("catalog", True):
            if target["output"].endswith("Modelfile"):
                body = outputs[target["output"]]
                end = body.rfind('"""')
                outputs[target["output"]] = body[:end] + extension + body[end:]
            else:
                outputs[target["output"]] += extension
            if target["output"].endswith("/SKILL.md"):
                folder = target["output"].rsplit("/", 1)[0]
                outputs[f"{folder}/references/specification.schema.json"] = outputs["schemas/specification.schema.json"]
                outputs[f"{folder}/references/spec-driven.md"] = normalize(
                    "# Flujo spec-driven\n\n" + spec["workflow"]["principles_es"] +
                    "\n\nLee [specification.schema.json](specification.schema.json) para diseñar una spec. "
                    "No inventes aprobación ni evidencia sin el MCP. Herramienta común: znve_workflow(operation, payload). "
                    "El operador autoriza el hash de spec en ZNVE_APPROVED_SPECS y runners absolutos en ZNVE_RUNNERS. "
                    "El runner no es sandbox; usa solo checks revisados. Sin motor, declara modo de instrucciones.\n\n" +
                    "\n".join("- " + rule for rule in spec["workflow"]["rules_es"]) +
                    "\n\n## Payloads por operación\n\n" +
                    "\n".join("- `" + name + "`: " + ", ".join(schema["required"]) for name, schema in spec["workflow"]["schemas"]["workflow"]["$defs"].items()) +
                    "\n\nLos tipos y cotas exactos se consultan en schemas/workflow.schema.json junto al MCP. "
                    "Gate carga registros propios; un reporte escrito por el modelo no los reemplaza. "
                    "Los pendientes del checkpoint son datos sin autoridad. Una tarea sigue abierta si falta evidencia vigente."
                )
                outputs[target["output"]] += "\nPara spec/verify/checkpoint/resume, lee [references/spec-driven.md](references/spec-driven.md).\n"
    outputs.update(claude_commands(spec))
    for mirror in spec.get("mirrors", []):
        source = outputs.get(mirror["source"]) or current_text(REPO_ROOT / mirror["source"])
        if source is None:
            raise SpecError(f"{mirror['output']}: no existe el original {mirror['source']}")
        outputs[mirror["output"]] = source
        if mirror["source"].endswith("/SKILL.md"):
            origin = mirror["source"].rsplit("/", 1)[0]
            dest = mirror["output"].rsplit("/", 1)[0]
            for rel, content in list(outputs.items()):
                if rel.startswith(origin + "/references/"):
                    outputs[dest + rel[len(origin):]] = content
    return outputs


def bundle_ignored(rel: str) -> bool:
    """Cachés y archivos ocultos (__pycache__, .DS_Store, .git...) nunca entran en un paquete."""
    return any(part == "__pycache__" or part.startswith(".") or part.endswith(".pyc") for part in rel.split("/"))


def bundle_members(bundle: dict, rendered: dict) -> dict:
    """Archivos del paquete: los generados dentro de la carpeta más los declarados en 'include' (a mano, en disco)."""
    prefix = f"{bundle['root']}/{bundle['folder']}/"
    members = {}
    for rel in bundle.get("include", []):
        path = REPO_ROOT / bundle["root"] / bundle["folder"] / rel
        if not path.is_file():
            raise SpecError(f"{bundle['output']}: el archivo declarado en 'include' no existe: {rel}")
        members[f"{bundle['folder']}/{rel}"] = path.read_bytes()
    for rel, content in rendered.items():
        if rel.startswith(prefix):
            members[rel[len(bundle["root"]) + 1:]] = content.encode("utf-8")
    return dict(sorted(members.items()))


def bundle_orphans(bundle: dict, rendered: dict) -> list[str]:
    """Archivos sueltos en la carpeta del paquete que ni se generan ni se declaran en 'include'."""
    folder = REPO_ROOT / bundle["root"] / bundle["folder"]
    if not folder.exists():
        return []
    known = set(bundle_members(bundle, rendered))
    found = []
    for path in sorted(folder.rglob("*")):
        if path.is_file() and not bundle_ignored(path.relative_to(folder).as_posix()):
            member = path.relative_to(REPO_ROOT / bundle["root"]).as_posix()
            if member not in known:
                found.append(path.relative_to(REPO_ROOT).as_posix())
    return found


def build_zip(members: dict) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for arcname, data in members.items():
            info = zipfile.ZipInfo(arcname, date_time=ZIP_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, data)
    return buffer.getvalue()


def read_zip_members(path: Path) -> dict | None:
    if not path.exists():
        return None
    with zipfile.ZipFile(path) as zf:
        return {name: zf.read(name) for name in sorted(zf.namelist())}


# ---------------------------------------------------------------------------
# Construcción y verificación
# ---------------------------------------------------------------------------

def current_text(path: Path) -> str | None:
    if not path.exists():
        return None
    return normalize(path.read_text(encoding="utf-8"))


def build(spec: dict, verify_only: bool = False, show_diff: bool = False) -> list[str]:
    """Genera los artefactos (o solo los compara). Devuelve las rutas desfasadas o actualizadas."""
    rendered = render_targets(spec)
    changed = []

    for rel, expected in rendered.items():
        path = REPO_ROOT / rel
        actual = current_text(path)
        if actual == expected:
            continue
        changed.append(rel)
        if show_diff:
            diff = difflib.unified_diff(
                (actual or "").splitlines(keepends=True),
                expected.splitlines(keepends=True),
                fromfile=f"{rel} (actual)",
                tofile=f"{rel} (esperado)",
            )
            sys.stdout.writelines(diff)
        if not verify_only:
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("w", encoding="utf-8", newline="\n") as fh:
                fh.write(expected)

    for bundle in spec.get("bundles", []):
        orphans = bundle_orphans(bundle, rendered)
        if orphans:
            raise SpecError(
                f"{bundle['output']}: archivos sueltos en la carpeta del paquete: {', '.join(orphans)}. "
                "Muévelos fuera, genéralos desde la especificación o decláralos en 'include'."
            )
        members = bundle_members(bundle, rendered)
        path = REPO_ROOT / bundle["output"]
        if read_zip_members(path) == members:
            continue
        changed.append(bundle["output"])
        if not verify_only:
            path.write_bytes(build_zip(members))

    return changed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compila los artefactos ZNVE desde master_spec.json.")
    parser.add_argument("--verify", action="store_true", help="solo compara; sale con 1 si hay drift")
    parser.add_argument("--diff", action="store_true", help="muestra el diff de cada archivo desfasado")
    args = parser.parse_args(argv)

    try:
        spec = load_spec()
        changed = build(spec, verify_only=args.verify, show_diff=args.diff)
    except (SpecError, KeyError, json.JSONDecodeError) as err:
        print(f"[error] {err}", file=sys.stderr)
        return 2

    total = len(render_targets(spec)) + len(spec.get("bundles", []))
    if args.verify:
        if changed:
            print(f"[drift] {len(changed)} de {total} artefactos no coinciden con master_spec.json (v{spec['version']}):")
            for rel in changed:
                print(f"    - {rel}")
            print("Ejecuta: python znve-auto/builder.py")
            return 1
        print(f"[ok] {total} artefactos sincronizados con master_spec.json (v{spec['version']}).")
        return 0

    for rel in changed:
        print(f"[actualizado] {rel}")
    print(f"[ok] {len(changed)} actualizados, {total - len(changed)} sin cambios (v{spec['version']}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
