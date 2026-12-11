# CLI del motor ZNVE 3

Para hosts sin MCP por stdio. `znve.mjs` arranca el servidor de `../mcp-server` como proceso hijo, hace una llamada y termina: mismas reglas y mismo estado que el MCP.

```powershell
cd integrations\mcp-server; npm install; npm run build; cd ..\cli
node znve.mjs status
node znve.mjs selftest
node znve.mjs workflow spec_validate --workspace D:\proyecto --payload '{"spec_path":"specs/tarea.json"}'
```

**Configuración del operador, fuera del workspace.** Copia `config.example.json` a `%APPDATA%\znve\config.json` (o `~/.config/znve/config.json`) y ajusta las rutas absolutas de los runners. Las aprobaciones son hashes de spec, uno por línea, en `%APPDATA%\znve\approvals`, o en `ZNVE_APPROVED_SPECS` del shell del operador. `ZNVE_CONFIG_DIR` cambia esa carpeta.

El CLI rechaza un workspace que contenga la carpeta de configuración y **ignora** `.znve-aprobaciones` dentro del workspace (el agente que escribe en el workspace podría aprobarse a sí mismo). Esta separación vale lo que valgan los permisos del host: si el agente puede escribir en `%APPDATA%`, el host debe impedirlo.

Operaciones: `spec_validate`, `preflight`, `verify`, `freeze_tests`, `gate`, `checkpoint`, `resume`, `claim` y `apply`. Detalle en [protocols/VERIFICATION.md](../../protocols/VERIFICATION.md) y [protocols/OPERATOR_GUIDE.md](../../protocols/OPERATOR_GUIDE.md).
