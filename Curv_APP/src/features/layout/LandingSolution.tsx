import { DemoCards } from "../demos/DemoCards";
export default function LandingSolution({openDemo}:{openDemo:(id:string)=>void}){
  return <section id="curv-demos" className="cv-cases">
    <div className="cv-kicker">Proyectos demo</div>
    <h2>Explora un proyecto completo</h2>
    <DemoCards onOpenDemo={definition=>openDemo(definition.id)}/>
  </section>;
}
