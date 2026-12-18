import { useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../ui/kit";
import Brand from "../ui/Brand";
import { DEMO_DEFINITIONS } from "../demos/demoDefinitions";
import { StudioDrawing } from "./StudioDrawing";
import type { LandingViewProps } from "./LandingView";

export default function LandingHero({openDemo,openAuth,canContinueWorkspace,continueWorkspace}:LandingViewProps) {
  const [index,select] = useState(0);
  const project = DEMO_DEFINITIONS[index];
  return <>
    <header className="cv-nav">
      <Brand dark/>
      <nav><a href="#curv-solucion">Herramientas</a><a href="#curv-demos">Proyectos demo</a><a href="#curv-nosotros">El estudio</a></nav>
      <Button variant="default" onClick={canContinueWorkspace?continueWorkspace:openAuth}>
        {canContinueWorkspace?"Ir al estudio":"Iniciar sesión"}<ArrowUpRight/>
      </Button>
    </header>
    <section className="cv-hero">
      <div className="cv-copy">
        <div className="cv-kicker"><span/> Gestión para estudios de arquitectura</div>
        <h1>Del primer plano<br/>a la <em>obra final.</em></h1>
        <p>Prepara propuestas, cotiza cada partida y controla el avance de obra en el mismo proyecto.</p>
        <div className="cv-buttons">
          <Button variant="brand" size="lg" onClick={()=>openDemo(project.id)}>Probar con una demo <ArrowRight/></Button>
          <Button variant="outline" size="lg" onClick={openAuth}>Empezar con mi estudio</Button>
        </div>
      </div>
      <div className="cv-model">
        <StudioDrawing variant={index}/>
        <span aria-hidden className="cv-index">A–0{index+1}</span>
        <div className="cv-caption">
          <span aria-live="polite"><b>{project.title}</b> · {project.area} m²</span>
          <Button size="icon-sm" variant="outline" aria-label="Proyecto anterior" onClick={()=>select((index+DEMO_DEFINITIONS.length-1)%DEMO_DEFINITIONS.length)}><ChevronLeft/></Button>
          <Button size="icon-sm" variant="outline" aria-label="Proyecto siguiente" onClick={()=>select((index+1)%DEMO_DEFINITIONS.length)}><ChevronRight/></Button>
        </div>
      </div>
    </section>
  </>;
}
