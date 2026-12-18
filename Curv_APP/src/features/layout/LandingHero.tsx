import { useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Menu, X } from "lucide-react";
import { Button } from "../ui/kit";
import Brand from "../ui/Brand";
import LandingPreview from "./LandingPreview";
import type { LandingViewProps } from "./LandingView";

export default function LandingHero({
  openAuth, canContinueWorkspace, continueWorkspace,
}: Omit<LandingViewProps, "openDemo">) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const enter = canContinueWorkspace ? continueWorkspace : openAuth;
  return (
    <header className="cv-header" onKeyDown={event => {
      if (event.key === "Escape" && expanded) {
        setExpanded(false);
        toggle.current?.focus();
      }
    }}>
      <div className="cv-nav">
        <Brand dark/>
        <Button ref={toggle} className="cv-menu" variant="ghost" size="icon"
          aria-label={expanded ? "Cerrar menú" : "Abrir menú"} aria-expanded={expanded}
          aria-controls="cv-links" onClick={() => setExpanded(!expanded)}>
          {expanded ? <X/> : <Menu/>}
        </Button>
        <nav id="cv-links" data-open={expanded} aria-label="Secciones" onClick={() => setExpanded(false)}>
          <a href="#curv-problemas">El problema</a>
          <a href="#curv-solucion">La solución</a>
          <a href="#curv-demos">Proyectos demo</a>
          <a href="#curv-nosotros">Nosotros</a>
        </nav>
        <Button variant="default" onClick={enter}>
          {canContinueWorkspace ? "Ir al estudio" : "Iniciar sesión"}<ArrowUpRight/>
        </Button>
      </div>
      <div className="cv-hero">
        <div className="cv-copy">
          <div className="cv-kicker">Gestión para estudios de arquitectura</div>
          <h1>Del primer plano<br/>a la <em>obra final.</em></h1>
          <p>Prepara propuestas, cotiza cada partida y controla el avance de obra en el mismo proyecto.</p>
          <div className="cv-buttons">
            <Button variant="brand" size="lg" onClick={enter}>
              {canContinueWorkspace ? "Continuar con mi estudio" : "Empezar con mi estudio"} <ArrowRight/>
            </Button>
            <Button variant="outline" size="lg" asChild><a href="#curv-solucion">Ver las 9 herramientas</a></Button>
          </div>
        </div>
        <LandingPreview/>
      </div>
    </header>
  );
}
