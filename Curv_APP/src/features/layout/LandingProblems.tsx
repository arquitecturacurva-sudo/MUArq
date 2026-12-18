import { CalendarClock, Files, MessageCircleMore, Sheet } from "lucide-react";
import { StudioDrawing } from "./StudioDrawing";

const problems = [
  { icon: Sheet, title: "Excel para honorarios y cotizaciones", detail: "Cada proyecto tiene sus propias fórmulas. Cuando el cliente pregunta por el precio, toca buscar qué versión recibió." },
  { icon: MessageCircleMore, title: "Acuerdos perdidos en WhatsApp", detail: "El cliente aprueba un cambio por chat. Al momento de cobrarlo, el acuerdo queda enterrado entre mensajes." },
  { icon: Files, title: "Propuestas repartidas en varios PDF", detail: "Cada revisión genera otro archivo y cuesta saber qué incluye la última propuesta aprobada." },
  { icon: CalendarClock, title: "Cronogramas y cobros por separado", detail: "La obra avanza, pero ese avance tarda en llegar a la valorización y a la siguiente factura." },
];

export default function LandingProblems() {
  return (
    <section id="curv-problemas" aria-labelledby="cv-problem-title" className="cv-section cv-problems">
      <div className="cv-blueprint" aria-hidden="true"><StudioDrawing variant={2}/></div>
      <div className="cv-kicker">El problema</div>
      <h2 id="cv-problem-title">La operación se pierde entre archivos que <em>no conversan.</em></h2>
      <div className="cv-pains">
        {problems.map(({ icon: Icon, title, detail }) => (
          <article key={title}>
            <Icon aria-hidden="true" strokeWidth={1.6}/>
            <h3>{title}</h3>
            <p>{detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
