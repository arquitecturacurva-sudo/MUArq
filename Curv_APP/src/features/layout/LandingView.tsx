import { DemoCards } from "../demos/DemoCards";
import { trackLocalProductEvent } from "../runtime/projectServices";
import LandingHero from "./LandingHero";
import LandingProblems from "./LandingProblems";
import LandingSolution from "./LandingSolution";
import LandingAbout from "./LandingAbout";
import "./studioLanding.css";

export type LandingViewProps = {
  canContinueWorkspace: boolean;
  openAuth: () => void;
  openDemo: (demoId: string) => void;
  continueWorkspace: () => void;
};

export default function LandingView({ openDemo, ...access }: LandingViewProps) {
  return (
    <div className="cv-site">
      <LandingHero {...access}/>
      <main>
        <LandingProblems/>
        <LandingSolution/>
        <section className="cv-section cv-cases" id="curv-demos" aria-labelledby="cv-demos-title">
          <div className="cv-kicker">Proyectos demo</div>
          <h2 id="cv-demos-title">Explora un proyecto <em>completo.</em></h2>
          <DemoCards onOpenDemo={({ id }) => {
            trackLocalProductEvent({ name: "landing.demo_clicked", payload: { demoId: id } });
            openDemo(id);
          }}/>
        </section>
      </main>
      <LandingAbout/>
    </div>
  );
}
