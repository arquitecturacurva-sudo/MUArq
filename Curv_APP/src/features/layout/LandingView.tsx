import LandingHero from "./LandingHero";
import LandingProblems from "./LandingProblems";
import LandingSolution from "./LandingSolution";
import LandingAbout from "./LandingAbout";
import { trackLocalProductEvent } from "../runtime/projectServices";
import "./studioLanding.css";

export type LandingViewProps = {
  canContinueWorkspace: boolean;
  openAuth: () => void;
  openDemo: (demoId: string) => void;
  continueWorkspace: () => void;
};
export default function LandingView(props:LandingViewProps){
  const openDemo=(demoId:string)=>{
    trackLocalProductEvent({name:"landing.demo_clicked",payload:{demoId}});
    props.openDemo(demoId);
  };
  return <div className="cv-site">
    <main>
      <LandingHero {...props} openDemo={openDemo}/>
      <LandingProblems/>
      <LandingSolution openDemo={openDemo}/>
    </main>
    <LandingAbout openAuth={props.openAuth}/>
  </div>;
}
