import { parseConstructionNumber, type SourceQuote, type SourceQuoteRow } from "./documentImport";
import { buildQuoteLines, tokenRegion, type QuotePage, type QuoteToken } from "./quoteLayout";
import { normalizeCotUnit } from "../project/quotationImport";

const fold = (s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const money = (s:string)=>s.match(/[\d,.]*\d[.,]\d{2}$/)?.[0] ?? null;
const center = (t:QuoteToken)=>t.y+t.height/2;
const cents = (n:number)=>Math.round(n*100);

// A joint quote has multiline descriptions. Anchor each band on its metrado,
// rather than treating each visual line as a new item.
export function jointRows(page:QuotePage): SourceQuoteRow[] | null {
  const tokens = page.tokens;
  const header = tokens.filter(t=>fold(t.text)==="metrado").sort((a,b)=>b.y-a.y)[0];
  if (!header) return null;
  const columns = ["descripcion","responsable","metrado","unidad","precio","subtotal"].map(name=>
    tokens.find(t=>fold(t.text)===name && Math.abs(t.y-header.y)<header.height)?.x);
  if (columns.some((x,i)=>x===undefined || (i>0 && x<=columns[i-1]!))) return null;
  const [description,person,qty,unit,price,subtotal] = (columns as number[]).map(x=>x-header.height*.45);
  const end = tokens.find(t=>t.y>header.y && t.x<description && /^total$/i.test(t.text))?.y ?? page.height;
  const body = tokens.filter(t=>t.y>header.y+header.height*1.6 && t.y<end-header.height);
  const anchors = body.filter(t=>t.x>=qty && t.x<unit && parseConstructionNumber(t.text)!>0).sort((a,b)=>a.y-b.y);
  if (!anchors.length || anchors.length>500) return null;
  const rows:SourceQuoteRow[] = [];
  for(const [i,anchor] of anchors.entries()){
    const y = center(anchor);
    const low = i ? (center(anchors[i-1])+y)/2 : header.y+header.height*2;
    const high = i+1<anchors.length ? (center(anchors[i+1])+y)/2 : y+header.height*2.5;
    const band = body.filter(t=>center(t)>=low && center(t)<high);
    const cell = (a:number,b=Infinity)=>buildQuoteLines(band.filter(t=>t.x>=a && t.x<b)).map(l=>l.text).join(" ").replace(/\s+/g," ").trim();
    const codigo=cell(0,description), descripcion=cell(description,person), responsable=cell(person,qty);
    const unidad=cell(unit,price), pu=cell(price,subtotal), partial=cell(subtotal);
    const unpriced = /^por cotizar$/i.test(pu) && /^por cotizar$/i.test(partial);
    const precioUnitario=money(pu), parcial=money(partial);
    if (!normalizeCotUnit(unidad) || !descripcion || !responsable || !codigo || cell(qty,unit)!==anchor.text) return null;
    if (!unpriced && (!precioUnitario || !parcial ||
        cents(Number(parseConstructionNumber(precioUnitario))*Number(parseConstructionNumber(anchor.text)))!==cents(Number(parseConstructionNumber(parcial))))) return null;
    rows.push({codigo,descripcion,responsable,unidad,cantidad:anchor.text,precioUnitario,parcial,unpriced,
      categoria:responsable,manoObra:null,materiales:null,utilidadPct:null,riesgoPct:null,pagina:page.page,
      region:tokenRegion(band),evidencia:[codigo,descripcion,responsable,anchor.text,unidad,pu,partial].join(" | ")});
  }
  // Recover a split prefix only if both adjacent codes and the visible suffix agree.
  for(const [i,row] of rows.entries()){
    if (/^[A-Z]+-\d+$/i.test(row.codigo!)) continue;
    const before = rows[i-1]?.codigo?.match(/^([A-Z]+-)(\d+)$/i);
    const after = rows[i+1]?.codigo?.match(/^([A-Z]+-)(\d+)$/i);
    const suffix = row.codigo!.match(/\s(\d+)$/)?.[1];
    if (!before || !after || before[1]!==after[1] || Number(after[2])-Number(before[2])!==2 || !suffix) return null;
    const code = before[1]+String(Number(before[2])+1).padStart(before[2].length,"0");
    if (!code.endsWith(suffix) || code[0]!==row.codigo![0]) return null;
    row.codigo=code;
  }
  return rows;
}

export function parseJointQuote(pages:QuotePage[]): SourceQuote | null {
  const lines = pages.flatMap(p=>buildQuoteLines(p.tokens).map(l=>fold(l.text).replace(/\s+/g," ")));
  const summary = lines.find(l=>/^total cotizado .*s\//.test(l));
  const note = lines.find(l=>l.includes("sin recargos ni igv adicionales"));
  if (!summary || !note) return null;
  const groups = pages.map(jointRows);
  if(groups.some(group=>!group)) return null;
  const partidas = (groups as SourceQuoteRow[][]).flat();
  if (partidas.length>500) return null;
  const base = partidas.reduce((a,r)=>a+Number(parseConstructionNumber(r.parcial)),0);
  const pending = Number(note.match(/(\d+) partidas asignadas sin precio/)?.[1] ?? 0);
  if (pending!==partidas.filter(r=>r.unpriced).length || cents(base)!==cents(Number(parseConstructionNumber(money(summary))))) return null;
  const total = money(lines.findLast(l=>/^total s\//.test(l)) ?? "");
  if(!total) return null;
  const fee = lines.find(l=>l.includes("costos de obra de "))?.match(/costos de obra de (.+?) \((\d+)%.*?\s([\d.]+)$/);
  const supervision = lines.find(l=>l.includes("supervision"))?.match(/\((\d+)% del total cotizado\)\s+([\d.]+)$/);
  if(!fee || !supervision) return null;
  const supplier = partidas.filter(r=>fold(r.responsable!)===fee[1]);
  const supplierBase = supplier.reduce((a,r)=>a+Number(parseConstructionNumber(r.parcial)),0);
  const work = supplierBase*Number(fee[2])/100, oversight = base*Number(supervision[1])/100;
  if (!Number.isFinite(Number(fee[3])) || !Number.isFinite(Number(supervision[2])) || Number(fee[2])>100 || Number(supervision[1])>100) return null;
  if (!supplier.length || Math.abs(work-Number(fee[3]))>.005 || Math.abs(oversight-Number(supervision[2]))>.005 ||
      cents(base+work+oversight)!==cents(Number(parseConstructionNumber(total)))) return null;
  return {partidas,total,moneda:"PEN",preciosIncluyenIgv:false,igvPct:"0",gastosGeneralesPct:"0",supervisionPct:"0",advertencias:[],
    joint:{base:cents(base)/100, supplier:supplier[0].responsable!,workPct:Number(fee[2]),supervisionPct:Number(supervision[1]), pending}};
}
