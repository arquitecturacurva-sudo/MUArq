import { Calculator, FileScan, CalendarRange, ChartNoAxesCombined } from "lucide-react";

const flow = [
  {icon:Calculator,label:"Honorarios",detail:"Define el alcance y convierte tus entregables en una propuesta de diseño."},
  {icon:FileScan,label:"Cotizaciones",detail:"Importa partidas desde un PDF y ajusta los costos, la utilidad y el riesgo."},
  {icon:CalendarRange,label:"Cronograma",detail:"Organiza las etapas de diseño y programa las actividades de obra."},
  {icon:ChartNoAxesCombined,label:"Seguimiento",detail:"Registra avances, valorizaciones y órdenes de cambio para revisar lo que queda por cobrar."},
];

export default function LandingProblems(){
  return <section id="curv-solucion" className="cv-flow">
    {flow.map(({icon:Icon,label,detail},i)=><article key={label}>
      <div><Icon size={23} strokeWidth={1.65}/><span>0{i+1}</span></div>
      <h2>{label}</h2><p>{detail}</p>
    </article>)}
  </section>;
}
