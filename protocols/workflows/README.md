# Workflows compatibles

- Greenfield/In-flight: forensic → spec (promesas como invariantes) → execute --spec → verify.
- Hotfix: triage solo lectura → spec acotada → parche → regresión real → verify. Con `repeated_failure.count >= 2`, busca el fix previo en git antes de otro parche.
- Upgrade: breaking changes → spec del adaptador → implementación → paridad real.
- Legacy: forensic → harness intacto → spec → shadow run → conmutación autorizada.
- Hardening: audit solo lectura → spec → remediación → verify.

En cualquier workflow, el operador puede añadir un check de aceptación oculta (holdout) antes de aprobar el hash; con impacto medio o alto es obligatorio. Para cambios de impacto bajo usa el perfil ligero de [SPEC_DRIVEN.md](../SPEC_DRIVEN.md). Sin motor, la spec se escribe igualmente en JSON y el cierre se declara `GATE: NO EJECUTADO` ([VERIFICATION.md](../VERIFICATION.md)).

Si el producto tiene interfaz pública, el operador escribe sus ejemplos y la spec los fija con un check `kind: "interface"`. El agente declara `test_files` y llama `freeze_tests` antes del código. El informe copia `gate.reasons` y `requirements_status` ([OPERATOR_GUIDE.md](../OPERATOR_GUIDE.md)).

Los diez comandos previos siguen disponibles. Publicación, despliegue y acciones externas requieren su autorización propia. Git no revierte bases de datos ni llamadas externas.
