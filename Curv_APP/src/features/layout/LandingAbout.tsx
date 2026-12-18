import { ArrowUpRight } from "lucide-react";
import { Button } from "../ui/kit";
import Brand from "../ui/Brand";

export default function LandingAbout({openAuth}:{openAuth:()=>void}) {
  return <footer id="curv-nosotros" className="cv-about">
    <div><Brand/><h2>Una herramienta nacida en Curva Arquitectos.</h2></div>
    <div><p>En nuestro estudio usamos Curv para conectar las decisiones de diseño con los costos y el trabajo en obra. Empieza con la ficha de tu proyecto y elige las herramientas que necesitas.</p>
    <Button variant="outline" onClick={openAuth}>Empezar un proyecto <ArrowUpRight/></Button></div>
  </footer>;
}
