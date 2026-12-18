import { ArrowUpRight } from "lucide-react";
import { Button } from "../ui/kit";

export default function LandingAbout() {
  return (
    <footer className="cv-section cv-about" id="curv-nosotros" aria-labelledby="cv-about-title">
      <div className="cv-story">
        <div>
          <div className="cv-kicker">Nosotros</div>
          <h2 id="cv-about-title">Hecho por arquitectos, <em>para arquitectos.</em></h2>
        </div>
        <div>
          <p>Curv App nació en Curva Arquitectos. Es la herramienta que usamos cada día para llevar nuestros proyectos desde la primera conversación con el cliente hasta la obra.</p>
          <p>En el estudio necesitábamos saber qué habíamos ofrecido, cuánto costaba cada cambio y cuándo correspondía cobrarlo. De esas preguntas nacieron la matriz de entregables, el cotizador y el control de avance.</p>
          <p>Seguimos ajustando Curv con cada proyecto que pasa por nuestro estudio.</p>
        </div>
      </div>
      <div className="cv-signature">
        <div><strong>Curva Arquitectos</strong><p>El estudio donde usamos Curv todos los días.</p></div>
        <Button asChild variant="outline">
          <a href="https://www.curvaarquitectos.com/" target="_blank" rel="noopener noreferrer">
            Conoce Curva Arquitectos <ArrowUpRight aria-hidden="true"/>
          </a>
        </Button>
      </div>
    </footer>
  );
}
