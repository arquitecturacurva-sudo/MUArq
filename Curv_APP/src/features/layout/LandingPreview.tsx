import { useState } from "react";
import {
  Calculator, ChartGantt, ChevronLeft, ChevronRight, ClipboardList, FolderOpen, LayoutDashboard, TableProperties,
} from "lucide-react";
import macFrame from "../../assets/landing/mac.png";
import Brand from "../ui/Brand";
import { Button } from "../ui/kit";

const views = [
  { title: "Propuesta de honorarios", label: "Honorarios", icon: Calculator },
  { title: "Cotización de obra", label: "Cotización", icon: ClipboardList },
  { title: "Cronograma por etapas", label: "Cronograma", icon: ChartGantt },
];

const amounts = [
  [
    { label: "Anteproyecto", value: 5800 },
    { label: "Proyecto arquitectónico", value: 9750 },
    { label: "Expediente técnico", value: 3900 },
  ],
  [
    { label: "Trabajos preliminares", value: 12500 },
    { label: "Estructuras", value: 87600 },
    { label: "Arquitectura y acabados", value: 61900 },
  ],
];
const stages = [
  { label: "Levantamiento", weeks: 1 },
  { label: "Anteproyecto", weeks: 3 },
  { label: "Desarrollo", weeks: 4 },
  { label: "Expediente técnico", weeks: 3 },
];
const duration = stages.reduce((sum, stage) => sum + stage.weeks, 0);
const money = (value: number) => "S/ " + value.toLocaleString("es-PE");

function PreviewSheet({ index }: { index: number }) {
  const view = views[index];
  const rows = amounts[index];
  return (
    <div className="cv-screen" aria-hidden="true">
      <div className="cv-rail">
        <Brand dark sm/>
        <span>Proyecto</span>
        <div><LayoutDashboard/>Resumen</div>
        {views.map(({ icon: Icon, label }, i) => (
          <div key={label} data-selected={i === index}><Icon/>{label}</div>
        ))}
        <div><TableProperties/>Entregables</div>
      </div>
      <div className="cv-sheet">
        <div className="cv-path"><FolderOpen/> Casa Ladera <ChevronRight/> {view.label}</div>
        <div className="cv-sheet-title"><view.icon/>{view.title}</div>
        {rows ? (
          <div className="cv-ledger">
            {rows.map(row => <div key={row.label}>{row.label}<b>{money(row.value)}</b></div>)}
            <div>Total <strong>{money(rows.reduce((sum, row) => sum + row.value, 0))}</strong></div>
          </div>
        ) : (
          <div className="cv-timeline">
            {stages.map(({ label, weeks }, i) => (
              <div key={label}>{label}
                <span style={{ gridTemplateColumns: "repeat(" + duration + ", 1fr)" }}>
                  <i style={{ gridColumn: (1 + stages.slice(0, i).reduce((sum, step) => sum + step.weeks, 0)) + " / span " + weeks }}/>
                </span>
              </div>
            ))}
            <div>Duración <strong>{duration} semanas</strong></div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LandingPreview() {
  const [index, setIndex] = useState(0);
  const change = (delta: number) => setIndex(i => (i + delta + views.length) % views.length);
  return (
    <section className="cv-model" aria-label="Vistas de Curv App" aria-roledescription="carrusel">
      <div className="cv-plate">
        <span className="cv-index" aria-hidden="true">A–0{index + 1}</span>
        <div className="cv-laptop">
          <PreviewSheet index={index}/>
          <img src={macFrame} width="1920" height="1080" alt=""/>
        </div>
      </div>
      <div className="cv-caption">
        <span aria-live="polite" aria-atomic="true"><b>{views[index].title}</b> <small>· Casa Ladera</small></span>
        <Button size="icon-sm" variant="outline" aria-label="Vista anterior" onClick={() => change(-1)}><ChevronLeft/></Button>
        <Button size="icon-sm" variant="outline" aria-label="Vista siguiente" onClick={() => change(1)}><ChevronRight/></Button>
      </div>
    </section>
  );
}
