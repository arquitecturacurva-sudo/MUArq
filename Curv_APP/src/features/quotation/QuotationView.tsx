import React, { useEffect, useMemo, useState } from "react";
import { assertQuotationImportSize } from "../../domain/quotation/documentImport";
import { ConstructionQuoteImport } from "./ConstructionQuoteImport";
import { StepNav } from "../ui/kit/stepNav";
import { cardS, lb, G, DK } from "../ui/tokens";
import { Fld, Inp, Btn } from "../ui/form-primitives";
import { DocHeader } from "../ui/documentHeader";
import { QuotationTable } from "./QuotationTable";
import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, Input, Pill } from "../ui/kit";
import { Settings2, Layers3, Percent, ReceiptText, Wallet, Plus, ChevronLeft, ChevronRight, Check, ArrowRight } from "lucide-react";
import { QuotationItem } from "./QuotationItem";
import { COT_CATEGORIES_BASE } from "../../domain/project/toolDefaults";
import type { CotPartida } from "../../domain/project/construction";
import { newCotPartida } from "../../domain/project/construction";
import { calculateQuotationPart, calculateQuotationTotals, groupQuotationParts } from "../../domain/quotation/quotationRules";
import type { QuotationState } from "../../application/quotation/quotationState";
import type { QuotationViewServices } from "../../application/quotation/quotationPorts";

export function QuotationView({toolId, onPrint, state, services}: {toolId: string; onPrint: () => void; state: QuotationState; services: QuotationViewServices}) {
  const {step:[step,setStep],cl:[cl,scl],pr:[pr,spr],cod:[cod,scod],ub:[ub,sub],fe:[fe,sfe],categorias:[categorias,setCategorias],newCategoria:[newCategoria,setNewCategoria],nextId:[nextId,setNextId],partidas:[partidas,setPartidas],nCuenta:[nCuenta,sNCuenta],banco:[banco,sBanco],cci:[cci,sCci],ggPct:[ggPct,sGgPct],supPct:[supPct,sSupPct],igvPct:[igvPct,sIgvPct],condPago:[condPago,sCondPago],obs:[obs,sObs],showPendingOcrOnly:[showPendingOcrOnly,setShowPendingOcrOnly]} = state;
  const pdfPicker = React.useRef<HTMLInputElement>(null);
  const [importRequest, setImportRequest] = useState<{file: File | null} | null>(null);
  const [lastImport, setLastImport] = useState<{
    count: number; parts: CotPartida[]; categories:string[]; undo: ()=>void; terms:string; rates:number[];
  } | null>(null);
  const canUndo = lastImport && lastImport.terms===condPago &&
    lastImport.rates.every((rate,index)=>rate===[ggPct,supPct,igvPct][index]) &&
    lastImport.parts===partidas && lastImport.categories.length===categorias.length &&
    lastImport.categories.every((name,index)=>name===categorias[index]);
  // The legacy empty editor creates one untouched starter row. It is not a quoted item.
  const existingParts = partidas.length===1 && nextId===2 &&
    JSON.stringify(partidas[0])===JSON.stringify(newCotPartida(1,COT_CATEGORIES_BASE[0])) ? [] : partidas;
  const readPdf = (file?: File)=>{
    if (file) setImportRequest({file});
  };
  const categoriasSafe = useMemo(() => (
    categorias.length ? categorias : COT_CATEGORIES_BASE
  ), [categorias]);
  const flaggedPartidaCount = useMemo(() => (
    partidas.filter((item) => (Number(item.cant) || 0) <= 0 || calculateQuotationPart(item).precioUnitario <= 0).length
  ), [partidas]);
  const [settings,setSettings] = useState(false);
  const [editing,setEditing] = useState<number|null>(null);
  const [resetKey,setResetKey] = useState(0);
  // Freeze the visible order while editing so a change of price or status cannot skip a row.
  const [editOrder,setEditOrder] = useState<number[]>([]);
  const editingIndex = editing===null ? -1 : editOrder.indexOf(editing);
  const selectedItem = partidas.find(item=>item.id===editing);

  useEffect(() => {
    const maxId = partidas.reduce((max, item) => Math.max(max, Number(item?.id) || 0), 0);
    if (nextId <= maxId) setNextId(maxId + 1);
  }, [nextId, partidas, setNextId]);

  const addCategoria = () => {
    const name = newCategoria.trim();
    if (!name) return;
    if (categoriasSafe.some((cat) => cat.toLowerCase() === name.toLowerCase())) {
      setNewCategoria("");
      return;
    }
    setCategorias((prev) => [...prev, name]);
    setNewCategoria("");
  };

  const addPartida = () => {
    setResetKey(n=>n+1); setShowPendingOcrOnly(false);
    const categoriaDefault = categoriasSafe[0] || "General";
    const id = nextId; setEditOrder([...partidas.map(item=>item.id),id]); setEditing(id);
    setPartidas((prev: CotPartida[]) => [...prev, newCotPartida(id, categoriaDefault)]);
    setNextId((n) => n + 1);
  };
  const delPartida = (id: number) => setPartidas((prev: CotPartida[]) => prev.filter((item) => item.id !== id));
  const markOcrRowsReviewed = (ids?: number[]) => {
    const idSet = ids ? new Set(ids) : null;
    const targetIds = partidas
      .filter((item) => !!item.importSource && item.reviewStatus === "pending" && !(item.documentImport?.unpriced && !calculateQuotationPart(item).precioUnitario) && (!idSet || idSet.has(item.id)))
      .map((item) => item.id);
    const targetSet = new Set(targetIds);
    const reviewedCount = targetIds.length;
    if (!reviewedCount) return;
    setPartidas((prev: CotPartida[]) => prev.map((item) => {
      const shouldReview = targetSet.has(item.id);
      if (!shouldReview) return item;
      return {...item, reviewStatus: "reviewed"};
    }));
    services.trackEvent({
      name: "cot.ocr_row_reviewed",
      payload: {count: reviewedCount},
    });
  };

  const calcPartida = calculateQuotationPart;
  const sums = useMemo(() => calculateQuotationTotals(partidas, ggPct, supPct, igvPct), [ggPct, igvPct, partidas, supPct]);
  const hasJoint = partidas.some(p=>p.documentImport?.supervisionPct!==undefined);
  const jointEnabled = partidas.some(p=>p.documentImport?.supervisionPct!==undefined && !p.documentImport.excludeCharges);
  const jointLines = [
    ...(sums.jointWork ? [["Utilidad y costos de obra",services.formatMoney(sums.jointWork)]] : []),
    ...(sums.jointSupervision ? [["Supervisión del PDF",services.formatMoney(sums.jointSupervision)]] : []),
    ...(sums.rounding ? [["Ajuste de redondeo",services.formatMoney(sums.rounding)]] : []),
  ];
  const unpricedCount = partidas.filter(p=>p.documentImport?.unpriced && !calculateQuotationPart(p).precioUnitario).length;
  const partidasByCategory = useMemo(() => groupQuotationParts(partidas, categoriasSafe), [categoriasSafe, partidas]);

  const ST = ["Partidas y categorías","Documento final"];

  return (
    <div className="qi-view">
      <StepNav steps={ST} current={step} onSelect={setStep} allowAhead />

      {step === 1 && (
        <div className="qi-edit" onDragOver={e=>{if(services.extractDocument)e.preventDefault()}}
          onDrop={e=>{e.preventDefault();if(services.extractDocument && e.dataTransfer.files.length===1) readPdf(e.dataTransfer.files[0])}}>
          <input hidden ref={pdfPicker} type="file" accept=".pdf,application/pdf" onChange={e=>{readPdf(e.target.files?.[0]);e.target.value=""}}/>
          <div className="qt-banner">
            <div><small>{cod||"Sin código"} · {cl||"Sin cliente"}</small><h2>{pr||"Nueva cotización"}</h2></div>
            <Button variant="outline" size="sm" onClick={()=>setSettings(true)}><Settings2/> Datos y categorías</Button>
          </div>
          <section className="qt-stats" aria-label="Resumen económico">
            <div><span><Layers3/>Subtotal</span><b>{services.formatMoney(sums.subtotalPartidas)}</b></div>
            <div><span><Percent/>Recargos</span><b>{services.formatMoney(sums.baseImponible-sums.subtotalPartidas)}</b></div>
            <div><span><ReceiptText/>IGV · {igvPct}%</span><b>{services.formatMoney(sums.igvMonto)}</b></div>
            <div><span><Wallet/>Total cliente</span><b>{services.formatMoney(sums.total)}</b></div>
          </section>
          <Drawer open={settings} onOpenChange={setSettings}>
            <DrawerContent className="qt-sheet">
              <DrawerHeader><DrawerTitle>Datos y categorías</DrawerTitle><DrawerDescription>Información que identifica esta cotización.</DrawerDescription></DrawerHeader>
              <div>
                <Fld label="Cliente"><Inp value={cl} onChange={scl} placeholder="Nombre del cliente"/></Fld>
                <Fld label="Proyecto"><Inp value={pr} onChange={spr} placeholder="Nombre del proyecto"/></Fld>
                <Fld label="Código"><Inp value={cod} onChange={scod} placeholder="COT-001"/></Fld>
                <Fld label="Ubicación"><Inp value={ub} onChange={sub} placeholder="Ciudad / distrito"/></Fld>
                <Fld label="Fecha"><Inp type="date" value={fe} onChange={sfe}/></Fld>
              </div>
              <form className="qt-actions" onSubmit={e=>{e.preventDefault();addCategoria()}}>
                <Input style={{flex:1}} aria-label="Nueva categoría" placeholder="Nueva categoría" value={newCategoria} onChange={e=>setNewCategoria(e.target.value)}/>
                <Button variant="outline" type="submit"><Plus/>Categoría</Button>
              </form>
              <div className="qt-actions">{categoriasSafe.map(c=><Pill key={c}>{c}</Pill>)}</div>
              <Button onClick={()=>setSettings(false)}>Listo</Button>
            </DrawerContent>
          </Drawer>
          <Drawer open={!!selectedItem} onOpenChange={open=>{if(!open)setEditing(null)}}>
            {selectedItem && <DrawerContent className="qt-sheet">
              <DrawerHeader><DrawerTitle>Editar partida</DrawerTitle><DrawerDescription>Los importes se actualizan al editar.</DrawerDescription></DrawerHeader>
              <QuotationItem key={selectedItem.id} item={selectedItem} categories={categoriasSafe} money={services.formatMoney}
                update={patch=>setPartidas(prev=>prev.map(p=>p.id===selectedItem.id ? {...p,...patch} : p))}
                remove={()=>{delPartida(selectedItem.id);setEditing(null)}} review={()=>markOcrRowsReviewed([selectedItem.id])}/>
              <div className="qt-done"><Button variant="outline" disabled={editingIndex===0} aria-label="Partida anterior" onClick={()=>setEditing(editOrder[editingIndex-1])}><ChevronLeft/></Button>
                <span>{editingIndex+1} de {editOrder.length}</span>
                <Button variant="outline" disabled={editingIndex===editOrder.length-1} aria-label="Siguiente partida" onClick={()=>setEditing(editOrder[editingIndex+1])}><ChevronRight/></Button>
                <Button onClick={()=>setEditing(null)}><Check/>Listo</Button>
              </div>
            </DrawerContent>}
          </Drawer>
          {flaggedPartidaCount>unpricedCount && <p className="qt-notice">Revisa la cantidad o el costo de {flaggedPartidaCount-unpricedCount} partida(s).</p>}
          {lastImport && canUndo && <div className="quote-drop" role="status">
              <span>{lastImport.count} partidas importadas · Total {services.formatMoney(sums.total)} · {unpricedCount ? unpricedCount+" por cotizar" : condPago || "Sin condiciones de pago"}</span>
              <Button size="sm" variant="outline" onClick={lastImport.undo}>Deshacer importación</Button>
            </div>}
            {hasJoint && <div className="quote-drop">
              <span className="qt-charges"><b>{jointEnabled?"Total con recargos del PDF":"Solo partidas del PDF"}</b>
                <small>{jointEnabled ? jointLines.map(([label,value])=>label+" "+value).join(" · ") : "Se excluyen los costos de obra y la supervisión."}</small></span>
              <Button variant="outline" type="button" aria-pressed={jointEnabled} aria-label={jointEnabled ? "Usar solo las partidas sin recargos del PDF" : "Restaurar recargos del total final"} onClick={()=>setPartidas(prev=>prev.map(item=>{
                if (!item.documentImport?.responsable) return item;
                return {...item,documentImport:{...item.documentImport,excludeCharges:jointEnabled}};
              }))}>{jointEnabled ? "Excluir recargos" : "Incluir recargos"}</Button>
            </div>}
          <QuotationTable rows={partidas} money={services.formatMoney} edit={(id,order)=>{setEditOrder(order);setEditing(id);}} add={addPartida}
            importPdf={services.extractDocument ? ()=>pdfPicker.current?.click() : undefined}
            review={()=>setImportRequest({file:null})} categories={categoriasSafe} pending={showPendingOcrOnly}
            setPending={setShowPendingOcrOnly} mark={markOcrRowsReviewed} clearFilter={()=>setShowPendingOcrOnly(false)} resetKey={resetKey}/>
          <div className="qt-footer">
            <span>{partidas.length} {partidas.length===1?"partida":"partidas"}{unpricedCount>0 && " · "+unpricedCount+" por cotizar"}</span>
            <strong>{services.formatMoney(sums.total)}</strong>
            <Button onClick={()=>setStep(2)}>Documento final <ArrowRight/></Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div style={{...cardS,padding:18}}>
            <h2 className="qt-pay-title">Pago y recargos</h2>
            <div data-tool-grid style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14}}>
              <Fld label="Banco"><Inp value={banco} onChange={sBanco} placeholder="Banco"/></Fld>
              <Fld label="N.° cuenta"><Inp value={nCuenta} onChange={sNCuenta} placeholder="N.° de cuenta"/></Fld>
              <Fld label="CCI"><Inp value={cci} onChange={sCci} placeholder="CCI"/></Fld>
            </div>
            <div data-tool-grid style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14}}>
              <Fld label="Gastos generales %"><Input type="number" value={ggPct} onChange={(e) => sGgPct(Number(e.target.value) || 0)}/></Fld>
              <Fld label="Supervisión %"><Input type="number" value={supPct} onChange={(e) => sSupPct(Number(e.target.value) || 0)}/></Fld>
              <Fld label="IGV %"><Input type="number" value={igvPct} onChange={(e) => sIgvPct(Number(e.target.value) || 0)}/></Fld>
            </div>
            <div data-tool-grid style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <Fld label="Condiciones de pago"><Inp value={condPago} onChange={sCondPago} placeholder="Sin condiciones de pago"/></Fld>
              <Fld label="Observaciones"><Inp value={obs} onChange={sObs} placeholder="Notas adicionales"/></Fld>
            </div>
            <div data-tool-grid style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginTop:4}}>
              {[
                ["Subtotal partidas", services.formatMoney(sums.subtotalPartidas)],
                [`Gastos generales (${Number(ggPct)||0}%)`, services.formatMoney(sums.ggMonto)],
                [`Supervisión (${Number(supPct)||0}%)`, services.formatMoney(sums.supMonto)],
                ...(sums.obraMonto ? [["Gastos de obra del proveedor", services.formatMoney(sums.obraMonto)]] : []),
                ...(sums.utilidadMonto ? [["Utilidad del proveedor", services.formatMoney(sums.utilidadMonto)]] : []),
                ...jointLines,
                ["Base imponible", services.formatMoney(sums.baseImponible)],
                [`IGV (${Number(igvPct)||0}%)`, services.formatMoney(sums.igvMonto)],
                ["Total final", services.formatMoney(sums.total)],
              ].map(([k,v]) => (
                <div key={k} className="qt-pay-total">
                  <span>{k}</span><strong>{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="qt-document" data-doc-id={toolId} style={{...cardS,padding:26}}>
            <DocHeader title="Cotización de Obra" cl={cl} pr={pr} fe={fe}/>
            <div data-tool-grid style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12,marginBottom:14}}>
              {[
                ["Código", cod || "—"],
                ["Ubicación", ub || "—"],
                ["Banco", banco || "—"],
                ["N.° cuenta", nCuenta || "—"],
              ].map(([k,v]) => (
                <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px solid #F0EBE0"}}>
                  <span style={{fontSize:10,color:"#888"}}>{k}</span>
                  <span style={{fontSize:10,fontWeight:700}}>{v}</span>
                </div>
              ))}
            </div>

            <div style={{fontSize:9,fontWeight:700,color:G,textTransform:"uppercase",letterSpacing:"0.8px",marginBottom:7}}>Detalle por partidas</div>
            <div className="workspace-table" tabIndex={0} role="region" aria-label="Tabla de datos"><table style={{width:"100%",borderCollapse:"collapse",border:"1px solid #E5DDD0",marginBottom:14}}>
              <thead>
                <tr data-document-band="dark" style={{background:"#1A1A1A"}}>
                  {["COD. PARTIDA","DESCRIPCIÓN","UND","CANT","PRECIO UNITARIO","PARCIAL","SUB-TOTAL"].map((h, i) => (
                    <th key={h} style={{padding:"6px 8px",fontSize:9,color:G,textAlign:i>=3?"right":"left",borderBottom:"1px solid #222"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!partidas.length && (
                  <tr><td colSpan={7} style={{padding:14,textAlign:"center",fontSize:10,color:"#AAA"}}>Sin partidas registradas.</td></tr>
                )}
                {partidasByCategory.map((group) => (
                  <React.Fragment key={group.cat}>
                    <tr style={{background:"#F8F6F1"}}>
                      <td colSpan={7} style={{padding:"6px 8px",fontSize:9,fontWeight:800,color:"#6F5A2F",textTransform:"uppercase"}}>{group.cat}</td>
                    </tr>
                    {group.items.map((item, idx) => {
                      const calc = calcPartida(item);
                      return (
                        <tr key={item.id} style={{background:idx%2?"#fff":"#FAFAF7",borderBottom:"1px solid #F0EBE0"}}>
                          <td style={{padding:"6px 8px",fontSize:10,fontWeight:600}}>{item.codPartida || "—"}</td>
                          <td style={{padding:"6px 8px",fontSize:10}}>{item.descripcion || "—"}</td>
                          <td style={{padding:"6px 8px",fontSize:10}}>{item.und || "—"}</td>
                          <td style={{padding:"6px 8px",fontSize:10,textAlign:"right"}}>{Number(item.cant||0).toLocaleString("es-PE")}</td>
                          <td style={{padding:"6px 8px",fontSize:10,textAlign:"right"}}>{item.documentImport?.unpriced && !calc.precioUnitario ? "Por cotizar" : services.formatMoney(calc.precioUnitario)}</td>
                          <td style={{padding:"6px 8px",fontSize:10,textAlign:"right"}}>{item.documentImport?.unpriced && !calc.precioUnitario ? "—" : services.formatMoney(calc.parcial)}</td>
                          <td style={{padding:"6px 8px",fontSize:10,textAlign:"right",fontWeight:700,color:G}}>{item.documentImport?.unpriced && !calc.precioUnitario ? "—" : services.formatMoney(calc.subTotal)}</td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr style={{background:"#F8F6F1",borderTop:"2px solid #E5DDD0"}}>
                  <td colSpan={6} style={{padding:"7px 9px",fontSize:10,fontWeight:700}}>Subtotal partidas</td>
                  <td style={{padding:"7px 9px",fontSize:10,fontWeight:800,textAlign:"right",color:G}}>{services.formatMoney(sums.subtotalPartidas)}</td>
                </tr>
              </tfoot>
            </table></div>

            <div data-tool-grid style={{display:"grid",gridTemplateColumns:"1.3fr 1fr",gap:16}}>
              <div style={{border:"1px solid #E5DDD0",borderRadius:6,padding:"10px 12px"}}>
                <div style={{...lb,color:G,marginBottom:8}}>Información de pago</div>
                {[
                  ["Banco", banco || "—"],
                  ["N.° Cuenta", nCuenta || "—"],
                  ["CCI", cci || "—"],
                  ["Condiciones", condPago || "—"],
                ].map(([k,v]) => (
                  <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:"1px solid #F0EBE0"}}>
                    <span style={{fontSize:10,color:"#888"}}>{k}</span>
                    <span style={{fontSize:10,fontWeight:600}}>{v}</span>
                  </div>
                ))}
              </div>
              <div style={{border:"1px solid #E5DDD0",borderRadius:6,padding:"10px 12px"}}>
                <div style={{...lb,color:G,marginBottom:8}}>Resumen económico final</div>
                {unpricedCount>0 && <p>{unpricedCount} partidas por cotizar, excluidas del total.</p>}
                {[
                  [`Gastos generales (${Number(ggPct)||0}%)`, services.formatMoney(sums.ggMonto)],
                  [`Supervisión (${Number(supPct)||0}%)`, services.formatMoney(sums.supMonto)],
                  ...(sums.obraMonto ? [["Gastos de obra del proveedor", services.formatMoney(sums.obraMonto)]] : []),
                ...(sums.utilidadMonto ? [["Utilidad del proveedor", services.formatMoney(sums.utilidadMonto)]] : []),
                ...jointLines,
                ["Base imponible", services.formatMoney(sums.baseImponible)],
                  [`IGV (${Number(igvPct)||0}%)`, services.formatMoney(sums.igvMonto)],
                  ["Total final", services.formatMoney(sums.total)],
                ].map(([k,v]) => (
                  <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:"1px solid #F0EBE0"}}>
                    <span style={{fontSize:10,color:"#888"}}>{k}</span>
                    <span style={{fontSize:10,fontWeight:700,color:k==="Total final"?G:DK}}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
            {obs && <div style={{marginTop:12,borderTop:"1px solid #E5DDD0",paddingTop:8,fontSize:9,color:"#7A7A7A"}}><b>Observaciones:</b> {obs}</div>}
          </div>

          <div className="workspace-actions" style={{display:"flex",justifyContent:"space-between",marginTop:10}}>
            <Btn v="ol" onClick={() => setStep(1)}>← Anterior</Btn>
            <Btn onClick={onPrint}>🖨 Imprimir / Guardar PDF</Btn>
          </div>
        </div>
      )}
      {importRequest && services.extractDocument && <ConstructionQuoteImport initialFile={importRequest.file}
        extract={services.extractDocument} currency={services.getCurrency?.() || "PEN"}
        rates={{ggPct, supPct, igvPct}} existing={existingParts} currentPaymentTerms={condPago}
        startId={Math.max(nextId, ...partidas.map(p=>p.id+1))}
        onClose={()=>setImportRequest(null)}
        onImport={(imported, rates, paymentTerms)=>{
          const parts = [...existingParts,...imported];
          assertQuotationImportSize(parts);
          const categories = [...new Set([...categorias,...imported.map(p=>p.categoria)])];
          setLastImport({count:imported.length, parts, categories, terms:paymentTerms || condPago, rates:[rates.ggPct,rates.supPct,rates.igvPct],
            undo:()=>{
              setPartidas(partidas); setCategorias(categorias); setNextId(nextId);
              sGgPct(ggPct); sSupPct(supPct); sIgvPct(igvPct); sCondPago(condPago);
              setLastImport(null);
            }});
          setResetKey(n=>n+1); setShowPendingOcrOnly(false);
          setPartidas(parts);
          setNextId(Math.max(...imported.map(p=>p.id))+1);
          setCategorias(categories);
          if (paymentTerms) sCondPago(paymentTerms);
          sGgPct(rates.ggPct); sSupPct(rates.supPct); sIgvPct(rates.igvPct);
          services.trackEvent({name:"cot.document_imported",payload:{rowCount:imported.length}});
          setImportRequest(null);
        }}
      />}
    </div>
  );
}
