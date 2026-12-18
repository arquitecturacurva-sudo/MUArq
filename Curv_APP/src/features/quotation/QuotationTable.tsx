import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, HardHat, Package, Layers3, CircleDashed, Search, X, ListFilter, Plus, FileUp, FileSearch, TextSearch } from "lucide-react";
import type { CotPartida } from "../../domain/project/construction";
import { calculateQuotationPart } from "../../domain/quotation/quotationRules";
import { costAllocation, costNames, type CostKind } from "../../domain/quotation/costAllocation";
import { Button, Input } from "../ui/kit";

type Sort = "codigo" | "subtotal" | "descripcion";
const icons = {labor:HardHat,materials:Package,mixed:Layers3,unknown:CircleDashed};
const fold = (value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export function QuotationTable({rows, money, edit, add, importPdf, review, categories, pending, setPending, mark, clearFilter, resetKey}:{
  rows:CotPartida[]; money:(n:number)=>string; edit:(id:number,order:number[])=>void; add:()=>void;
  importPdf?:()=>void; review:()=>void; categories:string[]; pending:boolean; setPending:(v:boolean)=>void;
  mark:(ids:number[])=>void; clearFilter:()=>void; resetKey:number;
}){
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [kind,setKind]=useState("");
  const [sort,setSort]=useState<{key:Sort;asc:boolean}>();
  const [prevKey,setPrevKey]=useState(resetKey);
  if(resetKey!==prevKey){setPrevKey(resetKey);setQuery("");setCategory("");setKind("");setSort(undefined);}
  const clear=()=>{setQuery("");setCategory("");setKind("");setSort(undefined);clearFilter();};
  const filter=fold(query.trim());
  const data=rows.map(item=>({item,calc:calculateQuotationPart(item),allocation:costAllocation(item)}));
  const count=data.filter(({item})=>item.reviewStatus==="pending").length;
  const unassigned=data.filter(({allocation})=>!allocation.allocated).length;
  const visible=data.filter(({item,allocation})=>
    (!pending || item.reviewStatus==="pending") && (!category || category===item.categoria) &&
    (!kind || (kind==="check" ? !allocation.allocated : allocation.kind===kind)) &&
    (!filter || fold([item.codPartida,item.descripcion,item.categoria,item.und].join(" ")).includes(filter)));
  if(sort) visible.sort((a,b)=>(sort.asc?1:-1)*(sort.key==="subtotal" ? a.calc.subTotal-b.calc.subTotal :
    (sort.key==="codigo"?a.item.codPartida??"":a.item.descripcion).localeCompare(sort.key==="codigo"?b.item.codPartida??"":b.item.descripcion,"es",{numeric:true})));
  const header=(key:Sort,text:string)=>{
    const Icon=sort?.key!==key?ArrowUpDown:sort.asc?ArrowUp:ArrowDown;
    return <Button variant="ghost" size="sm" type="button" onClick={()=>setSort({key,asc:sort?.key!==key||!sort.asc})}>{text}<Icon size={13}/></Button>;
  };
  return <section className="qt-list" aria-label="Partidas de la cotización">
    <div className="qt-tools">
      <h2>Partidas <small>{visible.length===rows.length ? rows.length : visible.length+" / "+rows.length}</small></h2>
      <div className="qt-actions">
        {importPdf && <><Button variant="ghost" size="icon" title="Revisar PDF antes de importar" aria-label="Revisar antes de importar" onClick={review}><FileSearch/></Button>
          <Button variant="outline" onClick={importPdf}><FileUp/>Importar cotización</Button></>}
        <Button onClick={add}><Plus/>Partida</Button>
      </div>
    </div>
    <div className="qt-filters">
      <label className="qt-search"><Search size={16}/><Input type="search" placeholder="Buscar partida o código…" aria-label="Buscar partidas" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label className="qt-filter"><ListFilter size={15}/><select aria-label="Filtrar categoría" value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">Categorías</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
      <select aria-label="Filtrar tipo de costo" value={kind} onChange={e=>setKind(e.target.value)}>
        <option value="">Tipo de costo</option>{Object.entries(costNames).map(([id,text])=><option value={id} key={id}>{text}</option>)}
        {!!unassigned && <option value="check">Por clasificar ({unassigned})</option>}
      </select>
      {(count>0 || pending) && <Button size="sm" variant={pending?"default":"outline"} aria-pressed={pending} onClick={()=>setPending(!pending)}>Pendientes ({count})</Button>}
      {pending && visible.some(({item})=>item.reviewStatus==="pending"&&!item.documentImport?.unpriced) && <Button size="sm" variant="outline" onClick={()=>mark(visible.map(row=>row.item.id))}>Marcar visibles como revisadas</Button>}
      {(query||kind||category||sort||pending) && <Button size="icon-sm" aria-label="Limpiar filtros" variant="ghost" onClick={clear}><X/></Button>}
    </div>
    {visible.length>0 ? <>
      <div className="qt-line qt-head">{header("codigo","Código")}{header("descripcion","Descripción")}<span>Tipo de costo</span><span>Cantidad</span><span>Precio unit.</span>{header("subtotal","Subtotal")}<span/></div>
      {visible.map(({item,calc,allocation})=>{
        const Icon=icons[allocation.kind as CostKind];
        const missing=!!item.documentImport?.unpriced && !calc.precioUnitario;
        return <Button variant="ghost" type="button" key={item.id} className="qt-line qt-row" onClick={()=>edit(item.id,visible.map(row=>row.item.id))} aria-label={"Editar "+(item.codPartida || "partida")+" "+item.descripcion}>
          <span className="qt-code">{item.codPartida || "—"}</span>
          <span className="qt-name"><b>{item.descripcion || "Partida sin nombre"}</b><small>{item.categoria}{item.reviewStatus==="pending"&&!missing && " · Revisar OCR"}</small></span>
          <span className={"qt-type is-"+allocation.kind}><Icon size={14}/>{costNames[allocation.kind]}</span>
          <span className="qt-number">{item.cant} <small>{item.und}</small></span>
          <span className="qt-number">{missing ? "—" : money(calc.precioUnitario)}</span>
          <strong className={missing?"qt-due":""}>{missing ? "Por cotizar" : money(calc.subTotal)}</strong>
          <ChevronRight size={15}/>
        </Button>;
      })}
    </> : <div className="qt-empty">{rows.length?<TextSearch/>:<FileUp/>}
      <b>{rows.length?"Sin resultados":"Arrastra tu cotización aquí"}</b>
      <span>{rows.length?"Prueba con otro nombre o categoría.":"PDF de hasta 20 MB · Lectura local en tu navegador"}</span>
      {rows.length>0 && <Button variant="outline" onClick={clear}>Limpiar filtros</Button>}
    </div>}
  </section>;
}
