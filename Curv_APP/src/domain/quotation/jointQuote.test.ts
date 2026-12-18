import { it, expect } from "vitest";
import { parseConstructionQuote } from "./localQuoteParser";
import { prepareQuoteRows, isQuoteReviewed, canImportDirectly } from "./quoteReview";
import { createSpecializedQuoteParts, SPANISH_QUOTE_EXAMPLE } from "./documentImport";
import { calculateQuotationTotals } from "./quotationRules";

function joint(total="260.00", terms="") {
  const line = (y:number, cells:string[])=>cells.map((text,index)=>({text,x:20+index*120,y,width:75,height:8}));
  const header = ["Código","Descripción","Responsable","Metrado","Unidad","Precio","Subtotal"];
  return parseConstructionQuote([{page:1,width:950,height:900,method:"ocr",tokens:[
    ...line(10,["TOTAL PARCIAL 1 partidas asignadas sin precio Sin recargos ni IGV adicionales"]),
    ...line(35,header), ...line(55,header),
    ...line(85,["P-001","Muro","Empresa A","2","m2","S/ 100.00","S/ 200.00"]),
    ...line(115,["Pl 2","Piso","Empresa B","1","glb","Por cotizar","Por cotizar"]),
    ...line(145,["P-003","Pintura","Empresa B","1","glb","S/ 10.00","S/ 10.00"]),
    ...line(185,["TOTAL COTIZADO (S/) S/ 210.00"]),
    ...line(205,["Costos de Obra de Empresa A (15% de partidas cotizadas) 30.00"]),
    ...line(225,["Supervisión (10% del total cotizado) 21.00"]),
    ...line(245,["TOTAL S/ "+total]),
    ...(terms ? line(265,[terms]) : []),
  ]}]);
}
it("checks joint totals, separates suppliers and keeps pending prices unset",()=>{
  const document = joint("261.00");
  expect(document.joint).toMatchObject({base:210,pending:1,supplier:"Empresa A"});
  const rows=prepareQuoteRows(document).map(r=>({...r,reviewed:isQuoteReviewed(r)}));
  const parts=createSpecializedQuoteParts(rows,{...SPANISH_QUOTE_EXAMPLE,document},
    {startId:1,batchId:"qa",currency:"PEN",prices:"net",igvPct:0,acknowledgeCurrency:false});
  expect(parts[1]).toMatchObject({codPartida:"P-002",reviewStatus:"pending"});
  expect(parts[1].precioUnitarioFijo).toBeUndefined();
  const sums=calculateQuotationTotals(parts,0,0,0);
  expect(sums).toMatchObject({jointWork:30,jointSupervision:21,total:261});
  const baseOnly = parts.map(p=>({...p,documentImport:{...p.documentImport!,excludeCharges:true}}));
  expect(calculateQuotationTotals(baseOnly,0,0,0).total).toBe(210);
  expect(canImportDirectly(document,rows,sums.total,"")).toBe(true);
});
it("does not apply joint fees if footer amounts disagree",()=>{
  expect(joint().joint).toBeUndefined();
});

it("only imports payment terms printed on a joint quote",()=>{
  expect(joint("261.00").paymentTerms).toBeUndefined();
  expect(joint("261.00","Forma de pago: 70% adelanto y 30% saldo").paymentTerms).toBe("70% adelanto y 30% saldo");
});
