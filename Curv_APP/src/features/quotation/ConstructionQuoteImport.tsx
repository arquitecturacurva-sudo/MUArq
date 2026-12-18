import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { CotPartida } from "../../domain/project/construction";
import type { QuoteDraft, QuoteExtraction } from "../../domain/quotation/documentImport";
import { buildQuoteDrafts, createSpecializedQuoteParts, expectedQuotePartial, parseConstructionNumber, quoteDraftIssues, SPANISH_QUOTE_EXAMPLE } from "../../domain/quotation/documentImport";
import { calculateQuotationTotals } from "../../domain/quotation/quotationRules";
import { canImportDirectly, applyQuoteBatch, prepareQuoteRows, isQuoteReviewed, selectQuoteRows, type QuoteSelection } from "../../domain/quotation/quoteReview";
import { COT_UNITS } from "../../domain/project/toolDefaults";
import { si } from "../ui/tokens";
import "./constructionQuoteImport.css";
import { Button } from "../ui/kit";
import { FileText, LoaderCircle, X } from "lucide-react";
const testPdfUrl = import.meta.env.BASE_URL+"examples/cotizacion-obra-prueba.pdf";

type Props = {
  initialFile: File | null;
  extract: (file: File, signal: AbortSignal, onProgress?: (message: string) => void) => Promise<QuoteExtraction>;
  currency: "PEN" | "USD" | "MXN"; rates: {igvPct: number; ggPct: number; supPct: number};
  existing: CotPartida[]; startId: number;
  onClose: () => void;
  currentPaymentTerms: string;
  onImport: (parts: CotPartida[], rates: Props["rates"], paymentTerms?: string) => void;
};
const numericKeys = ["cantidad", "precioUnitario", "manoObra", "materiales", "utilidadPct", "riesgoPct"] as const;
const labels = {cantidad:"Cantidad / metrado", precioUnitario:"Precio unitario ofertado", manoObra:"Mano de obra unitaria", materiales:"Materiales unitarios", utilidadPct:"Utilidad %", riesgoPct:"Riesgo %"};
const nullableNumber = (value: string) => value.trim() === "" ? null : Number(value);

export function ConstructionQuoteImport({initialFile, extract, currency, rates: initialRates, existing, startId, currentPaymentTerms, onClose, onImport}: Props) {
  const [result, setResult] = useState<QuoteExtraction | null>(null);
  const [rows, setRows] = useState<QuoteDraft[]>([]);
  const [usePaymentTerms, setUsePaymentTerms] = useState(true);
  const [onlyPending, setOnlyPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [prices, setPrices] = useState<"" | "net" | "gross">("");
  const [rates, setRates] = useState(initialRates);
  const [currencyConfirmed, setCurrencyConfirmed] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [page, setPage] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [externalConsent, setExternalConsent] = useState(false);
  const [alternative, setAlternative] = useState<QuoteExtraction | null>(null);
  const [localResult, setLocalResult] = useState<QuoteExtraction | null>(null);
  const controller = useRef<AbortController | null>(null);
  const firstButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const url = useRef("");
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    firstButton.current?.focus();
    return () => { controller.current?.abort(); if (url.current) URL.revokeObjectURL(url.current); previousFocus?.focus(); };
  }, []);
  const update = (id: string, patch: Partial<QuoteDraft>) => {

    setRows(prev => prev.map(r => r.id === id ? {...r, acceptPartialDifference: false, ...patch, batch:undefined, reviewed: false} : r));
  };
  const load = (data: QuoteExtraction) => {
    setUsePaymentTerms(true);
    setOnlyPending(true);
    const prepared = prepareQuoteRows(data.document);
    const auto = data.document.verifiedCharges && data.document.moneda===currency && prepared.every(row=>row.batch);
    setResult(data);
    setRows(auto ? applyQuoteBatch(applyQuoteBatch(prepared,"global"),"unit") : prepared); setError(""); setCurrencyConfirmed(false); setPage(1);
    setPrices(data.document.preciosIncluyenIgv === null ? "" : data.document.preciosIncluyenIgv ? "gross" : "net");
    const rate = (raw: string | null, fallback: number) => {
      const value = parseConstructionNumber(raw);
      return value !== null && value >= 0 && value <= 100 ? value : fallback;
    };
    setRates(existing.length ? initialRates : {
      igvPct:rate(data.document.igvPct,initialRates.igvPct),
      ggPct:rate(data.document.gastosGeneralesPct,initialRates.ggPct),
      supPct:rate(data.document.supervisionPct,initialRates.supPct),
    });
  };
  const run = async (file: File) => {
    setFile(file); setExternalConsent(false); setAlternative(null); setLocalResult(null);
    setBusy(true); setProgress("Abriendo PDF en tu dispositivo…"); setError(""); setResult(null); setRows([]);
    const current = new AbortController(); controller.current = current;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(file); setSourceUrl(url.current);
    try { const data = await extract(file, current.signal, message => { if (!current.signal.aborted) setProgress(message); }); if (!current.signal.aborted) { load(data); setLocalResult(data); } }
    catch (e) { if (!current.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo leer el PDF."); }
    finally { if (!current.signal.aborted) setBusy(false); }
  };
  const openFile = useEffectEvent((pdf: File)=>{ void run(pdf); });
  useEffect(()=>{
    if (initialFile) openFile(initialFile);
  },[initialFile]);
  const runNvidia = async () => {
    if (!file || !externalConsent || busy) return;
    const current = new AbortController(); controller.current = current;
    setBusy(true);setError("");setAlternative(null);setProgress("Preparando lectura con NVIDIA…");
    try {
      const {extractNvidiaQuote}=await import("../../infrastructure/quotation/extractNvidiaQuote");
      const data=await extractNvidiaQuote(file,current.signal,message=>{if(!current.signal.aborted)setProgress(message);});
      if(!current.signal.aborted)setAlternative(data);
    } catch(e) {if(!current.signal.aborted)setError(e instanceof Error?e.message:"NVIDIA no está disponible. Conservamos la lectura local.");}
    finally {if(!current.signal.aborted)setBusy(false);}
  };
  const cancel = () => { controller.current?.abort(); onClose(); };
  const duplicates = result && existing.some(r => r.documentImport?.fileHash === result.fileHash);
  const selected = rows.filter(r => r.selected);
  const inferred = useMemo(()=>result?.document.verifiedCharges ? prepareQuoteRows(result.document) : [],[result]);
  const inferredCount = (kind:"unit"|"global")=>selected.filter(row=>row.batch==="matched" && inferred[Number(row.id.slice(6))]?.batch===kind).length;
  const globals = selected.filter(r=>r.batch==="global").length;
  const calculate = selected.filter(r=>r.batch==="calculate").length;
  const units = selected.filter(r=>r.batch==="unit").length;
  const confirmedRows = useMemo(()=>rows.map(row=>({...row, reviewed:isQuoteReviewed(row)})),[rows]);
  const pending = selected.filter(r => !isQuoteReviewed(r)).length;
  const reviewedCount = rows.filter(isQuoteReviewed).length;
  const choose = (selection: QuoteSelection) => {setRows(prev=>selectQuoteRows(prev,selection));};
  const nextPending = () => {
    const row = rows.find(r=>r.selected && !isQuoteReviewed(r));
    if (!row) return;
    const card = document.getElementById(`quote-review-${row.id}`);
    card?.scrollIntoView({block:"start"}); card?.focus({preventScroll:true});
  };
  const validRates = [rates.igvPct, rates.ggPct, rates.supPct].every(v => Number.isFinite(v) && v >= 0 && v <= 100);
  const blockers = [
    !result && "Carga un documento o abre el ejemplo.",
    busy && "Espera a que termine la lectura.",
    duplicates && "Este documento ya tiene partidas importadas.",
    !!result && !selected.length && "Selecciona al menos una partida.",
    pending > 0 && `Falta revisar ${pending} de las partidas seleccionadas.`,
    !!result && !prices && "Confirma si los precios incluyen IGV, arriba de las partidas.",
    !validRates && "Corrige los porcentajes de recargos e IGV (0 a 100).",
    !!result && result.document.moneda !== currency && !currencyConfirmed && "Confirma la moneda del documento.",
    prices === "gross" && selected.some(r=>r.mode==="costs") && "Para descontar IGV, cambia las partidas a precio ofertado.",
  ].filter((reason): reason is string => typeof reason === "string");

  const totals = useMemo(() => {
    if (!result || !prices || !validRates || pending) return null;
    try {
      const parts = createSpecializedQuoteParts(confirmedRows, result, {startId, batchId:"preview", currency, prices, igvPct:rates.igvPct, acknowledgeCurrency:currencyConfirmed});
      return calculateQuotationTotals(parts, rates.ggPct, rates.supPct, rates.igvPct);
    } catch { return null; }
  }, [result, prices, validRates, pending, confirmedRows, startId, currency, rates, currencyConfirmed]);
  if (!totals && !blockers.length) blockers.push("No se pudo calcular el total. Reduce la selección o revisa los datos.");
  const canImport = blockers.length === 0;
  const money = (n: number) => new Intl.NumberFormat("es-PE", {style:"currency",currency}).format(n);
  const originalTotal = result ? parseConstructionNumber(result.document.total) : null;
  const differentTotal = totals && originalTotal !== null && Math.abs(totals.total - originalTotal) > 0.02;
  const submit = () => {
    if (!canImport || !result || !prices) return;
    try {
      onImport(createSpecializedQuoteParts(confirmedRows, result, {startId, batchId:`obra-es-${Date.now()}`, currency, prices, igvPct:rates.igvPct, acknowledgeCurrency:currencyConfirmed}), rates, usePaymentTerms ? result.document.paymentTerms : undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Revisa las partidas."); }
  };
  const direct = useRef(!!initialFile);
  const finishRead = useEffectEvent(()=>{
    if (!direct.current || busy || (!result && !error)) return;
    direct.current = false;
    if (result && result === localResult && !error && canImport && totals &&
        canImportDirectly(result.document, rows, totals.total, currentPaymentTerms)) submit();
  });
  useEffect(()=>{ finishRead(); },[busy,result,error]);
  return <div className="quote-import-overlay">
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="quote-import-title" className="quote-import-dialog" data-stage={busy?"reading":result?"review":"upload"}
      onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); cancel(); }
        if (event.key === "Tab") {
          const elements = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea,a[href]');
          if (!elements?.length) return;
          const first = elements[0], last = elements[elements.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      }}>
      <header className="quote-import-header">
        <div><h2 id="quote-import-title">Importar cotización</h2><p>Verificamos las cantidades y los importes contra el PDF.</p></div>
        <Button variant="ghost" size="icon" ref={firstButton} type="button" onClick={cancel} aria-label={busy ? "Cancelar lectura y cerrar" : "Cerrar lector"}><X/></Button>
      </header>
      <div className="quote-import-content">
        {busy ? <div className="quote-reading" role="status">
          <LoaderCircle className="animate-spin" size={32}/>
          <strong>{progress || "Leyendo cotización…"}</strong>
          <span><FileText size={16}/>{file?.name}</span>
          <Button variant="outline" type="button" onClick={cancel}>Cancelar lectura</Button>
        </div> : <>
        <div className="quote-import-upload">
          <label>Seleccionar PDF (hasta 20 MB y 30 páginas)
            <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e => {const file=e.target.files?.[0]; e.target.value=""; if(file) void run(file);}} />
          </label>
          <Button variant="outline" type="button" disabled={busy} onClick={() => {
            if(url.current) URL.revokeObjectURL(url.current); url.current=""; setSourceUrl(""); setFile(null); setAlternative(null); setLocalResult(null); load(SPANISH_QUOTE_EXAMPLE);
          }}>Ver ejemplo de revisión</Button>
          <a href={testPdfUrl} download="cotizacion-obra-prueba.pdf">Descargar PDF de prueba</a>
        </div>
        <p className="quote-import-muted">El PDF se lee en tu navegador. Los archivos escaneados pueden tardar un poco más.</p>
        {file && <details><summary>Comparar con NVIDIA (opcional)</summary>
          <label><input type="checkbox" disabled={busy} checked={externalConsent} onChange={e=>setExternalConsent(e.target.checked)}/> Comparar con NVIDIA: autorizo enviar las imágenes de todas las páginas a este servicio externo.</label>
          <Button variant="outline" type="button" disabled={busy || !externalConsent} onClick={()=>void runNvidia()}>Leer también con NVIDIA</Button>
          <p>Requiere sesión de Curv y configuración del servidor. Nemotron Parse 2.0; puede omitir información. La disponibilidad depende de NVIDIA.</p>
        </details>}
        {alternative && <p role="status">NVIDIA encontró {alternative.document.partidas.length} partidas. <Button variant="outline" type="button" disabled={busy} onClick={()=>{load(alternative);setAlternative(null);}}>Usar lectura NVIDIA y reiniciar revisión</Button></p>}
        {localResult && result?.schemaVersion === "obra-nvidia-v1" && <Button variant="outline" type="button" disabled={busy} onClick={()=>load(localResult)}>Volver a lectura local y reiniciar revisión</Button>}
        </>}
        {error && <p role="alert" className="quote-import-warning">{error}</p>}
        {duplicates && <p role="alert" className="quote-import-warning">Este documento ya tiene partidas importadas en la cotización. Elimina esas partidas antes de volver a importarlo.</p>}
        {result && <>
          <p><strong>{result.fileName}</strong> · {result.pages.length} {result.pages.length===1 ? "página" : "páginas"} · {rows.length} partidas · {result.model === "ejemplo" ? "Ejemplo ficticio de revisión, sin leer un archivo" : result.model}</p>
          {result.document.joint && <p className="quote-import-warning">
            {result.document.joint.pending} partidas por cotizar. Las partidas con precio suman {money(result.document.joint.base)}.
            El total final del PDF incluye {result.document.joint.workPct}% sobre las partidas de {result.document.joint.supplier} y {result.document.joint.supervisionPct}% de supervisión, aunque las observaciones los describen como excluidos.
          </p>}
          {result.document.paymentTerms && <div className="quote-review-controls">
            <label><input type="checkbox" checked={usePaymentTerms} onChange={e=>setUsePaymentTerms(e.target.checked)}/> Usar condiciones de pago del PDF para toda la cotización</label>
            <p><strong>{result.document.paymentTerms}</strong></p>
            {currentPaymentTerms && currentPaymentTerms!==result.document.paymentTerms &&
              <small>{usePaymentTerms ? "Reemplazará" : "Se conservará"} «{currentPaymentTerms}»</small>}
          </div>}
          {result.document.verifiedCharges && <section className="quote-review-controls">
            <strong>Recargos del proveedor verificados con el PDF</strong>
            <p>Gastos de obra {result.document.verifiedCharges.obraPct}% {totals && money(totals.obraMonto)} · Utilidad {result.document.verifiedCharges.utilidadPct}% {totals && money(totals.utilidadMonto)} · IGV {rates.igvPct}% {totals && money(totals.igvMonto)}</p>
            {(inferredCount("global")+inferredCount("unit")>0) && <p>Sin unidad impresa. Se usarán {inferredCount("global")} importes globales (1 GLB) y {inferredCount("unit")} partidas en UND con su cantidad original. Puedes editarlas antes de confirmar.</p>}
          </section>}
          {result.document.advertencias.map((warning,i) => <p className="quote-import-warning" key={i}>{warning}</p>)}
          {!rows.length && <p role="status">No se identificaron partidas con suficiente estructura. Puedes agregarlas manualmente usando el original como referencia o probar otro PDF más legible.</p>}
          <div className="quote-review-actions">
            {globals>0 && <Button variant="outline" type="button" onClick={()=>setRows(applyQuoteBatch(rows,"global"))}>Aceptar {globals} importes sin desglose como globales (1 GLB por importe)</Button>}
            {calculate>0 && <Button variant="outline" type="button" onClick={()=>setRows(applyQuoteBatch(rows,"calculate"))}>Calcular {calculate} parciales ausentes con cantidad × precio</Button>}
            {units>0 && <Button variant="outline" type="button" onClick={()=>setRows(applyQuoteBatch(rows,"unit"))}>Usar UND en {units} partidas sin unidad que cuadran</Button>}
          </div>
          <div className="quote-import-settings">
            <label>Precios unitarios del documento
              <span className="quote-review-actions">
                <Button variant="outline" type="button" aria-pressed={prices==="net"} onClick={()=>setPrices("net")}>Sin IGV</Button>
                <Button variant="outline" type="button" aria-pressed={prices==="gross"} onClick={()=>setPrices("gross")}>Incluyen IGV</Button>
              </span>
            </label>
            {(["ggPct","supPct","igvPct"] as const).map((key,i)=><label key={key}>{["Gastos generales %","Supervisión %","IGV %"][i]}
              <input style={si} type="number" min="0" max="100" step="any" value={Number.isFinite(rates[key]) ? rates[key] : ""} onChange={e=>{setRates({...rates,[key]:e.target.value===""?NaN:Number(e.target.value)});}} />
            </label>)}
          </div>
          <p className="quote-import-muted">{result.document.verifiedCharges ? "Porcentajes adicionales del proyecto. " : "Recargos en origen: GG "}{!result.document.verifiedCharges && <> {result.document.gastosGeneralesPct ?? "sin dato"}%, supervisión {result.document.supervisionPct ?? "sin dato"}%, IGV {result.document.igvPct ?? "sin dato"}%. </>}Los porcentajes de arriba se aplicarán a toda la cotización, incluidas las partidas existentes.</p>
          {result.document.moneda !== currency && <label className="quote-import-warning"><input type="checkbox" checked={currencyConfirmed} onChange={e=>{setCurrencyConfirmed(e.target.checked);}} /> El documento indica {result.document.moneda || "moneda desconocida"} y el proyecto usa {currency}. Confirmo que he convertido o verificado todos los importes en {currency}.</label>}
          {prices==="gross" && selected.some(r=>r.mode==="costs") && <p role="alert" className="quote-import-warning">Para descontar IGV usa precio ofertado por partida. No se descuenta automáticamente de costos desglosados.</p>}
          <Button variant="outline" type="button" onClick={()=>setOnlyPending(!onlyPending)}>{onlyPending ? "Ver y editar todas ("+rows.length+")" : "Ver solo pendientes ("+(rows.length-reviewedCount)+")"}</Button>
          {(!onlyPending || reviewedCount < rows.length || !rows.length) && <div className="quote-import-workspace">
            <section className="quote-import-source" aria-label="Documento de origen">
              <h3>Referencia del documento</h3>
              <label>Página <select value={page} onChange={e=>setPage(Number(e.target.value))}>{result.pages.map(p=><option value={p.page} key={p.page}>{p.page}</option>)}</select></label>
              {sourceUrl && <><a href={`${sourceUrl}#page=${page}`} target="_blank" rel="noreferrer">Abrir PDF original en otra pestaña</a><object key={page} data={`${sourceUrl}#page=${page}`} type="application/pdf" aria-label={`PDF original, página ${page}`}><p>Abre el original con el enlace de arriba.</p></object></>}
              <pre>{result.pages.find(p=>p.page===page)?.text || "Página sin texto extraído."}</pre>
            </section>
            <section className="quote-import-rows" aria-label="Partidas extraídas">
              <h3>Revisar partidas</h3>
              <div className="quote-review-controls">
                <p role="status">{reviewedCount} de {rows.length} listas · {rows.length-reviewedCount} pendientes · {selected.length} seleccionadas</p>
                <div className="quote-review-actions">
                  <Button variant="outline" type="button" disabled={busy || !rows.length} onClick={()=>choose("all")}>Seleccionar todas</Button>
                  <Button variant="outline" type="button" disabled={busy || !selected.length} onClick={()=>choose("none")}>Quitar todas</Button>
                  <Button variant="outline" type="button" disabled={busy || !reviewedCount} onClick={()=>{choose("reviewed");setOnlyPending(false);}}>Seleccionar solo listas ({reviewedCount})</Button>
                </div>
                <p className="quote-import-muted">Quitar de la selección conserva los datos y las revisiones.</p>
              </div>
              <Button variant="outline" type="button" onClick={() => {
                const manual = buildQuoteDrafts({...result.document, partidas:[{categoria:null,codigo:null,descripcion:"",unidad:null,cantidad:null,precioUnitario:null,manoObra:null,materiales:null,utilidadPct:null,riesgoPct:null,parcial:null,pagina:page,evidencia:"Partida agregada manualmente. Contrasta sus valores con el PDF original."} ]})[0];
                setRows(prev => [...prev, {...manual,id:`manual-${Date.now()}-${prev.length}`}]);
              }}>+ Partida manual</Button>
              {rows.map((row,index) => {
                const issues=quoteDraftIssues(row);
                if (onlyPending && isQuoteReviewed(row)) return null;
                return <article key={row.id} id={`quote-review-${row.id}`} tabIndex={-1} className="quote-import-row">
                  <div className="quote-import-row-title">
                    <label><input type="checkbox" checked={row.selected} onChange={e=>{const selected=e.target.checked;setRows(prev=>prev.map(r=>r.id===row.id?{...r,selected}:r));}}/> Incluir partida {index+1}</label>
                    <Button variant="outline" type="button" onClick={()=>setPage(row.pagina)}>Ver página {row.pagina}</Button>
                  </div>
                  <p className={isQuoteReviewed(row) ? "quote-review-ready" : "quote-import-warning"}>
                    {row.unpriced && row.precioUnitario===null ? "Por cotizar · no suma al total" : row.batch==="matched" ? "Lista para confirmar en bloque" : isQuoteReviewed(row) ? "Revisada" : issues.length ? `Pendiente: ${issues.join(" · ")}` : "Pendiente: marca «He contrastado esta partida con el original»."}
                    {!row.selected && " · Fuera de la selección"}
                  </p>
                  <blockquote>{row.evidencia}</blockquote>
                  {row.parcial !== null && row.cantidad === null && row.precioUnitario === null && <Button variant="outline" type="button" disabled={busy} onClick={()=>update(row.id,{unidad:"GLB",cantidad:1,precioUnitario:row.parcial,mode:"offered"})}>Confirmar importe global de {money(row.parcial)} (cantidad 1)</Button>}
                  {row.ocrConfidence !== undefined && row.ocrConfidence < 70 && <p className="quote-import-warning">El reconocimiento de esta fila tiene baja confianza. Revisa especialmente los números y la unidad.</p>}
                  <div className="quote-import-fields">
                    <label>Capítulo<input style={si} value={row.categoria} onChange={e=>update(row.id,{categoria:e.target.value})}/></label>
                    <label>Código<input style={si} value={row.codigo} onChange={e=>update(row.id,{codigo:e.target.value})}/></label>
                    <label className="quote-import-wide">Descripción<input style={si} value={row.descripcion} onChange={e=>update(row.id,{descripcion:e.target.value})}/></label>
                    <label>Unidad<select style={si} value={row.unidad} onChange={e=>update(row.id,{unidad:e.target.value})}><option value="">Revisar unidad</option>{COT_UNITS.map(u=><option key={u}>{u}</option>)}</select></label>
                    <label>Usar para cotizar<select style={si} value={row.mode} onChange={e=>update(row.id,{mode:e.target.value as QuoteDraft["mode"]})}><option value="offered">Precio ofertado, sin añadir margen</option><option value="costs">Costos desglosados + margen</option></select></label>
                    {numericKeys.filter(key=>key==="cantidad" || (row.mode==="offered" ? key==="precioUnitario" : key!=="precioUnitario")).map(key=><label key={key}>{labels[key]}
                      <input style={si} type="number" step="any" min="0" value={row[key] ?? ""} placeholder="Sin dato" onChange={e=>update(row.id,{[key]:nullableNumber(e.target.value)})}/>
                    </label>)}
                  </div>
                  {row.mode==="offered" && <p className="quote-import-muted">Se conserva como precio ofertado. Mano de obra, materiales, utilidad y riesgo no se suman otra vez.</p>}
                  {issues.length>0 && <ul className="quote-import-warning">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>}
                  {row.parcial!==null && expectedQuotePartial(row)!==null && Math.abs(expectedQuotePartial(row)!-row.parcial)>0.02 &&
                    <label className="quote-import-warning"><input type="checkbox" checked={row.acceptPartialDifference} onChange={e=>update(row.id,{acceptPartialDifference:e.target.checked})}/> He comprobado la diferencia con el parcial original y acepto recalcularlo con la cantidad y precio revisados.</label>}
                  {row.parcial !== null && <p>Parcial en origen: {row.parcial.toLocaleString("es-PE",{minimumFractionDigits:2})}</p>}
                  <label><input type="checkbox" checked={isQuoteReviewed(row)} disabled={issues.length>0} onChange={e=>{setRows(prev=>prev.map(r=>r.id===row.id?{...r,batch:undefined,reviewed:e.target.checked}:r));}}/> {row.batch==="matched" ? "Aceptar en bloque" : "He contrastado esta partida con el original"}</label>
                </article>;
              })}
            </section>
          </div>}
        </>}
      </div>
      {!!result && !busy && <footer className="quote-import-footer">
        <section className="quote-review-summary" aria-label="Estado de importación">
          <span role="status">{selected.length} seleccionadas · {selected.length-pending} listas · {pending} pendientes de revisión</span>
          {result && <div><strong>{totals ? "Total a agregar "+money(totals.total) : "Total por calcular"}</strong> · PDF {result.document.total ?? "sin total"} {result.document.moneda}</div>}
          {differentTotal && <strong className="quote-import-warning">El total difiere del PDF. Comprueba los recargos y las partidas seleccionadas.</strong>}
          {blockers.length > 0 && <details><summary>Falta para agregar: {blockers[0]}{blockers.length>1 && ` (+${blockers.length-1})`}</summary><ul>{blockers.map(reason=><li key={reason}>{reason}</li>)}</ul></details>}
          {pending > 0 && <Button variant="outline" type="button" onClick={nextPending}>Ir a la primera pendiente seleccionada</Button>}
        </section>
        <div><Button variant="outline" type="button" onClick={cancel}>Cancelar</Button><Button variant="brand" type="button" className="quote-import-primary" disabled={!canImport} onClick={submit}>{differentTotal ? "Aceptar diferencia e importar" : "Confirmar e importar"} {selected.length} partidas</Button></div>
      </footer>}
    </div>
  </div>;
}
