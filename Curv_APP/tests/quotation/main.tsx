import { Brand } from "../../src/features/ui/productBrand";
import { Pill } from "../../src/features/ui/kit";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ToolCotizacionObra } from "../../src/composition/QuotationTool";
import { newCotPartida } from "../../src/domain/project/construction";
import { setActiveStorageProjectId, writeStorage, readStorage } from "../../src/infrastructure/project/browserStorage";
import { openPrint } from "../../src/features/runtime/runtime";
import { LIGHT_THEME_VARS } from "../../src/features/ui/theme";
import "../../src/index.css";
import "../../src/styles/kit.css";
import "../../src/features/layout/workspace-layout.css";

for (const [key,value] of Object.entries(LIGHT_THEME_VARS)) document.documentElement.style.setProperty(key,String(value));

// QA entry for local development and Vercel previews only. Never connects to Firebase.
const scopes = location.search === "?ocr=joint" ? ["qa-ocr-joint"] : location.search === "?ocr" ? ["qa-ocr-empty"] : ["qa-phase3-cot-a", "qa-phase3-cot-b"];
for (const [index, id] of scopes.entries()) {
  if (!readStorage("cot.pr", "", undefined, id)) {
    writeStorage("cot.cl", "Cliente QA " + (index + 1), id);
    writeStorage("cot.pr", "Proyecto QA " + (index + 1), id);
    writeStorage("cot.cod", "COT-QA-00" + (index + 1), id);
    writeStorage("cot.partidas", id.startsWith("qa-ocr-") ? [] : [{ ...newCotPartida(1, "Estructuras"), codPartida: "EST-01", descripcion: "Muro de prueba", cant: index + 2, manoObra: 100, materiales: 200 }], id);
  }
}
setActiveStorageProjectId(scopes[0]);
export function QuotationQa() {
  const [scope, setScope] = useState(scopes[0]);
  return <main className="qt-demo" style={LIGHT_THEME_VARS}>
    <header><Brand dark/><Pill tone="success" dot>Prueba local</Pill>
      <a href="../ui-congruence/index.html" className="text-sm font-medium text-muted-foreground hover:underline">Proyectos demo</a>
      {scopes.length>1 && <select aria-label="Proyecto de prueba" value={scope} onChange={event => { setActiveStorageProjectId(event.target.value); setScope(event.target.value); }}>{scopes.map((id, i) => <option key={id} value={id}>Proyecto QA {i + 1}</option>)}</select>}
    </header>
    <section><h1>Cotización de obra</h1>
    <ToolCotizacionObra key={scope} toolId="cot" onPrint={() => {
      const document = window.document.querySelector('[data-doc-id="cot"]');
      if (document) openPrint(document.outerHTML);
    }} />
    </section>
  </main>;
}
createRoot(document.getElementById("root")!).render(<QuotationQa />);
