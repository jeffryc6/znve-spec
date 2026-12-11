# ZNVE 2.6.0 — Programmer-Grounded Spec Engineering

- **Fecha:** 2026-10-28
- **Estado:** publicada (etiqueta `v2.6.0`).
- **Tipo:** menor (SemVer: capacidades optativas compatibles). Sin comandos ni herramientas MCP nuevas; las specs 2.5.0 siguen siendo válidas.

> Estas notas se redactaron con 3.0.0 para cerrar el hueco en `releases/`: la 2.6.0 se publicó solo con su entrada en el CHANGELOG y el mensaje de su commit. El contenido procede de ambos.

## Qué añade

La spec puede registrar el razonamiento de un programador, y el motor lo enlaza a evidencia:

- **Campos opcionales** en `schemas/specification.schema.json`:
  - `human_intent`;
  - `observable_outcomes`, con `criterion_ids`;
  - `invariants`, con `check_ids`;
  - `decision_records`: `chosen`, `alternatives_rejected`, `rationale`, `reopen_when` y `lens` opcional;
  - `state_transitions`, `allowed_effects` y `reversibility`;
  - `risk_budget`: `impact`, `uncertainty` y `minimum_evidence`.
- **`evidence_kind` por check:** `local`, `component_real` o `production_like`.
- **`spec_validate`** rechaza:
  - referencias a checks y criterios inexistentes;
  - IDs duplicados;
  - resultados observables enlazados a criterios no obligatorios.
  - Con `impact: high` exige intención, resultado observable, invariante y decisión, `minimum_evidence` de al menos `component_real`, y checks de invariante con un `evidence_kind` suficiente.
  - Con `uncertainty: high` exige un supuesto material.
- **`gate`** no acepta mientras un check de invariante carezca de evidencia vigente, y lo informa en `unresolved_invariants`.
- **Proporcionalidad:** los campos nuevos solo se añaden si reducen una ambigüedad o un riesgo material. Un cambio P0 local no requiere DTO, tests ni texto ceremonial. Un mock prueba lógica aislada y nunca certifica integración.

## Validación local (registrada en el commit de la versión)

| Comprobación | Resultado |
|---|---|
| `python znve-auto/builder.py --verify` | 43 artefactos sincronizados |
| `python znve-auto/test_sync.py` | 54 OK |
| `python znve-auto/test_workflow_sync.py` | 6 OK |
| `npm test` (MCP) | 253 pasan, 2 omitidos, 0 fallan |
| `npm run check:openrouter` | OK |

## Límites conocidos

- `evidence_kind` es una declaración revisada por quien aprueba el hash de la spec. El motor comprueba su coherencia, no que el entorno sea realmente production-like.
- El drift de intención solo se detecta si el resultado observable está enlazado a un criterio con check.
- No hay medición conductual de la 2.6.0. Las pruebas posteriores (Pruebas2, con un brazo 2.6) están en las notas de [2.7.0 Beta](../2.7.0-beta/README.md).
