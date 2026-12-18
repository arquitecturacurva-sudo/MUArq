import { BookOpen } from "lucide-react";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../ui/kit";
import { README } from "./toolGuideContent";

export function InfoBubble({toolId}: {toolId: string}) {
  const info = README[toolId];
  if (!info) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Cómo usar esta herramienta" aria-label="Cómo usar esta herramienta"><BookOpen/></Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{info.title}</DialogTitle>
          <DialogDescription>Cómo usar esta herramienta</DialogDescription>
        </DialogHeader>
        <ol className="m-0 grid list-none gap-4 p-0">
          {info.steps.map(step => (
            <li key={step.n} className="flex gap-3 text-sm">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary font-semibold">{step.n}</span>
              <div><b>{step.t}</b><div className="mt-1 leading-relaxed text-muted-foreground">{step.d}</div></div>
            </li>
          ))}
        </ol>
        {info.nota && <p className="m-0 rounded-lg bg-muted p-3 text-sm">{info.nota}</p>}
      </DialogContent>
    </Dialog>
  );
}
