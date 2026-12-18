import { Button, Input } from "../ui/kit";
import { useState } from "react";
import { ChevronDown, SlidersHorizontal, Trash2 } from "lucide-react";
import type { CotPartida } from "../../domain/project/construction";
import { COT_UNITS } from "../../domain/project/toolDefaults";
import { calculateQuotationPart } from "../../domain/quotation/quotationRules";
import { costAllocation, costNames, type CostKind } from "../../domain/quotation/costAllocation";
import "./quotationItems.css";

type Props = {
  item: CotPartida;
  categories: string[];
  money: (value:number)=>string;
  update: (patch: Partial<CotPartida>)=>void;
  remove: ()=>void;
  review: ()=>void;
};

const costs = [
  ["manoObra","Mano de obra"], ["materiales","Materiales"],
  ["utilidadPct","Utilidad"], ["riesgoPct","Riesgo"],
] as const;

export function QuotationItem({item, categories, money, update, remove, review}:Props) {
  const source = item.documentImport;
  const offered = item.precioUnitarioFijo !== undefined || (source?.unpriced && !item.manoObra && !item.materiales);
  const [expanded,setExpanded] = useState(true);
  const calc = calculateQuotationPart(item);
  const missing = source?.unpriced && !calc.precioUnitario;
  const allocation = costAllocation(item);
  const fixed = item.precioUnitarioFijo;
  const split = (labor:number)=>{
    if (fixed===undefined || labor<0 || labor>fixed) return;
    update({manoObra:labor, materiales:Number((fixed-labor).toFixed(8)), precioUnitarioFijo:undefined, utilidadPct:0, riesgoPct:0});
  };
  const pending = item.importSource && item.reviewStatus === "pending";
  const name = item.codPartida || item.descripcion || String(item.id);
  return <article className="qi-item" aria-label={"Partida "+name}>
    <div className="qi-grid">
      <label><span>Código</span>
        <Input placeholder="1.01" value={item.codPartida ?? ""} onChange={e=>update({codPartida:e.target.value})}/>
      </label>
      <label className="qi-description"><span>Descripción</span>
        <textarea rows={1} placeholder="Descripción de partida" value={item.descripcion} onChange={e=>update({descripcion:e.target.value})}/>
      </label>
      <label className="qi-unit"><span>Unidad</span>
        <select value={item.und} onChange={e=>update({und:e.target.value})}>{COT_UNITS.map(unit=><option key={unit}>{unit}</option>)}</select>
      </label>
      <label className="qi-qty"><span>Cantidad</span>
        <Input type="number" step="any" value={item.cant} onChange={e=>update({cant:Number(e.target.value)})}/>
      </label>
      <div className="qi-price"><span>Precio unitario</span>
        {offered ? <Input type="number" min="0" step="any" placeholder="Por cotizar"
          aria-label={missing ? "Precio pendiente "+name : "Precio ofertado de "+item.descripcion}
          value={item.precioUnitarioFijo ?? ""} onChange={e=>{
            const price=Number(e.target.value);
            update(source?.unpriced ? {precioUnitarioFijo:price>0?price:undefined,reviewStatus:price>0?"reviewed":"pending"} : {precioUnitarioFijo:price});
          }}/> : <strong>{money(calc.precioUnitario)}</strong>}
      </div>
      <div className="qi-amount"><span>Subtotal</span><strong>{missing ? "Por cotizar" : money(calc.subTotal)}</strong></div>
    </div>
    <div className="qi-meta">
      <select aria-label={"Categoría de "+name} value={item.categoria} onChange={e=>update({categoria:e.target.value})}>
        {categories.map(cat=><option key={cat}>{cat}</option>)}
      </select>
      {offered ? <select className="qi-kind" aria-label={"Tipo de costo de "+name} value={allocation.kind}
        onChange={e=>{
          const costKind=e.target.value as CostKind;
          update({costKind});
          if (costKind==="mixed" || costKind==="unknown") setExpanded(true);
        }}>
        {Object.entries(costNames).map(([value,text])=><option key={value} value={value}>{text}</option>)}
      </select> : <span>{costNames[allocation.kind]}</span>}
      {item.importSource && <span className={pending ? "qi-warning" : ""}>{missing ? "Por cotizar" : pending ? "Pendiente de revisión" : "Importación revisada"}</span>}
      {pending && !missing && <Button variant="ghost" type="button" onClick={review}>Marcar revisada</Button>}
      {source && <details><summary>Origen</summary><p>{source.fileName} · pág. {source.page}<br/>{source.evidence}</p></details>}
      <Button variant="ghost" type="button" className="qi-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        <SlidersHorizontal size={14}/>Costos y márgenes<ChevronDown size={14}/>
      </Button>
    </div>
    {expanded && (missing ? <div className="qi-mode">Ingresa el precio pendiente para distribuir el costo.</div>
      : !allocation.allocated && fixed!==undefined ? <div className="qi-mode">
        <span>Importe por repartir <strong>{money(fixed)}</strong>. Indica la mano de obra y el resto pasará a materiales.</span>
        <form onSubmit={e=>{
          e.preventDefault();
          split(Number(new FormData(e.currentTarget).get("labor")));
        }}>
          <Input aria-label="Mano de obra del importe" type="number" name="labor" min="0" max={fixed} step="any" required placeholder="Mano de obra"/>
          <Button type="submit">Repartir</Button>
        </form>
      </div> : <div className="qi-costs">
      {costs.map(([key,label])=><label key={key}>{label}
        <div className={key.endsWith("Pct") ? "qi-percent" : ""}>
          <Input type="number" step="any" value={key==="manoObra" || key==="materiales" ? allocation[key] : item[key]}
            onChange={e=>update({precioUnitarioFijo:undefined,manoObra:allocation.manoObra,materiales:allocation.materiales,[key]:Number(e.target.value)})}/>
        </div>
      </label>)}
      <div className="qi-base">Costo unitario<strong>{money(allocation.manoObra+allocation.materiales)}</strong></div>
    </div>)}
      <Button variant="ghost" type="button" className="qi-remove" aria-label={"Eliminar partida "+name} onClick={()=>{if(window.confirm("¿Eliminar la partida "+name+"?"))remove()}}><Trash2 size={16}/></Button>
  </article>;
}
