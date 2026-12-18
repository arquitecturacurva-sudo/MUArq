import {
  Calculator, CalendarDays, ChartGantt, ChartNoAxesCombined, ClipboardList,
  FileMinus2, FilePenLine, LayoutGrid, TableProperties,
} from "lucide-react";

const tools = [
  { id: "brief", icon: LayoutGrid, title: "Programa arquitectónico", detail: "Organiza los ambientes por zona, define sus áreas y registra cómo se relacionan." },
  { id: "calc", icon: Calculator, title: "Calculadora de honorarios", detail: "Calcula tus honorarios según el área, la complejidad y el alcance del encargo." },
  { id: "matrix", icon: TableProperties, title: "Matriz de entregables", detail: "Detalla qué planos y documentos recibirá el cliente en cada etapa, en qué formato y en qué cantidad." },
  { id: "excl", icon: FileMinus2, title: "Exclusiones y supuestos", detail: "Deja por escrito los límites de la propuesta y las condiciones que sustentan el precio." },
  { id: "cron", icon: CalendarDays, title: "Cronograma por etapas", detail: "Programa las entregas de diseño y vincula cada hito con el cobro acordado." },
  { id: "cot", icon: ClipboardList, title: "Cotización de obra", detail: "Importa partidas desde un PDF, separa materiales y mano de obra y ajusta la utilidad y el riesgo." },
  { id: "cronobra", icon: ChartGantt, title: "Cronograma de obra", detail: "Convierte las partidas en actividades, define su duración y señala cuáles dependen de otras." },
  { id: "val", icon: ChartNoAxesCombined, title: "Valorización de avance", detail: "Registra el avance por partida y calcula cuánto corresponde cobrar en el periodo." },
  { id: "oc", icon: FilePenLine, title: "Orden de cambio", detail: "Documenta los cambios de alcance y su impacto en el presupuesto y la fecha de entrega." },
];

export default function LandingSolution() {
  return (
    <section id="curv-solucion" aria-labelledby="cv-solution-title" className="cv-section cv-solution">
      <div className="cv-kicker">La solución</div>
      <h2 id="cv-solution-title">Una sola ficha para <em>todo el proyecto.</em></h2>
      <p className="cv-intro">Registra una vez los datos del cliente y del proyecto. Las nueve herramientas de Curv usan esa misma ficha para preparar la propuesta, organizar la obra y llevar el control de los cobros.</p>
      <ol className="cv-tools">
        {tools.map(({ id, icon: Icon, title, detail }, index) => (
          <li key={id} data-tool={id}>
            <div aria-hidden="true"><Icon strokeWidth={1.65}/><span>{String(index + 1).padStart(2, "0")}</span></div>
            <h3>{title}</h3>
            <p>{detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
