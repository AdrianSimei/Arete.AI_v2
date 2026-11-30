// azure-devops.mjs — Adaptador de Azure DevOps Boards (STUB).
//
// Implementa la MISMA interfaz que github.mjs (pull / push) para que cambiar de
// tracker sea solo `tracker.adapter: "azure-devops"` en feature_list.json.
//
// Pensado para hablar con Azure DevOps vía el MCP que usas en el trabajo (o la CLI
// `az boards`). Aún NO implementado: rellénalo cuando lo necesites.
//
// CONTRATO (igual que github.mjs, ver index.mjs): Azure DevOps es la fuente de verdad;
// `pull` sobrescribe el espejo local; `push` refleja cada cambio de estado en el acto.
// Los metadatos SDD (complexity, domains) van en tags/campos del work item, no en local.
//
// Mapeo de estados SDD ↔ columnas del board (típico Azure Boards; ajústalo):
//   pending → New/To Do | spec_ready → Spec Ready | in_progress → Active/Doing
//   in_review → In Review | done → Closed/Done   | blocked → Blocked
//   (formato completo del tablero y de los PBIs: docs/tracker.md de la raíz; en una app, docs/sistema/tracker.md)
//
// Config esperada: feature_list.json → tracker.azureDevops = { organization, project, ... }

const NOT_IMPLEMENTED =
  "Adaptador azure-devops sin implementar. Impleméntalo (MCP Azure DevOps o `az boards`) " +
  "respetando la interfaz pull/push, o usa tracker.adapter: \"github\".";

export async function pull(_tracker) {
  throw new Error(NOT_IMPLEMENTED);
}

export async function push(_tracker, _id, _status) {
  throw new Error(NOT_IMPLEMENTED);
}
