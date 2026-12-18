import { expect, it } from "vitest";
import { createSpecializedQuoteParts, SPANISH_QUOTE_EXAMPLE } from "./documentImport";
import { calculateQuotationTotals } from "./quotationRules";
import { prepareQuoteRows, applyQuoteBatch, isQuoteReviewed } from "./quoteReview";
import { parseConstructionQuote } from "./localQuoteParser";
import type { QuoteToken } from "./quoteLayout";
const line=(y:number, cells:[string,number,number?][]):QuoteToken[]=>cells.map(([text,x,width])=>({text,x,y,width:width??text.length*6,height:12}));
const tokens=[
  ...line(90,[["P. UNITARIO",450],["P. TOTAL",570]]),
  ...line(106,[["ITEM",20],["DESCRIPCIÓN",220],["CANT.",390]]),
  ...line(150,[["Transporte de equipo",55],["80.00",570]]),
  ...line(180,[["Baño 1",55]]),
  ...line(210,[["Tablero 120 cm x 40 cm",55],["1.20",390],["S/ 100.00",450],["120.00",570]]),
  ...line(250,[["3",20],["Limpieza",55],["50.00",570]]),
  ...line(280,[["GARANTÍA: 12 MESES",55],["SUBTOTAL",450],["250.00",570]]),
  ...line(310,[["PAGO: 70% ADELANTO",55],["7%",450],["Utilidad",475],["17.50",570]]),
  ...line(340,[["1.G.V",450],["18%",490],["48.15",570]]),
  ...line(370,[["TOTAL (S/.)",450],["315.65",570]]),
];
it("reads split centered headers, missing item codes and summary alongside payment terms at multiple scales",()=>{
  for(const scale of [1,.5,3]){
    const doc=parseConstructionQuote([{page:1,width:700*scale,height:900*scale,method:"ocr",tokens:tokens.map(t=>({...t,x:t.x*scale,y:t.y*scale,width:t.width*scale,height:t.height*scale}))}]);
    expect(doc.partidas).toHaveLength(3);
    expect(doc.partidas.map(r=>r.parcial)).toEqual(["80.00","120.00","50.00"]);
    expect(doc.partidas[1]).toMatchObject({categoria:"Baño 1",cantidad:"1.20",precioUnitario:"S/ 100.00",unidad:null,codigo:null});
    expect(doc.partidas[2].categoria).toBeNull();
    expect(doc).toMatchObject({total:"315.65",igvPct:"18",supervisionPct:null});
    expect(doc.advertencias.join(" ")).toContain("7% Utilidad 17.50");
  }
});

function withCharges(fee = "20.00", total = "339.25") {
  return parseConstructionQuote([{page:1,width:700,height:900,method:"ocr",tokens:[
    ...tokens.filter(t=>t.y<=280),
    ...line(305,[["8%MAQ. G.O",450],[fee,570]]),
    ...line(330,[["7% Utilidad",450],["17.50",570]]),
    ...line(355,[["SUBTOTAL",450],["287.50",570]]),
    ...line(380,[["I.G.V 18%",450],["51.75",570]]),
    ...line(405,[["TOTAL (S/.)",450],[total,570]]),
  ]}]);
}

it("applies verified supplier charges to imported rows only and preserves them on reload",()=>{
  const document = withCharges();
  expect(document.verifiedCharges).toEqual({obraPct:8,utilidadPct:7});
  expect(document.preciosIncluyenIgv).toBe(false);
  const rows = applyQuoteBatch(applyQuoteBatch(prepareQuoteRows(document),"unit"),"global");
  const parts = createSpecializedQuoteParts(rows.map(r=>({...r,reviewed:isQuoteReviewed(r)})),
    {...SPANISH_QUOTE_EXAMPLE,document},{startId:1,batchId:"test",currency:"PEN",prices:"net",igvPct:18,acknowledgeCurrency:false});
  const restored = JSON.parse(JSON.stringify(parts));
  expect(calculateQuotationTotals(restored,0,0,18)).toMatchObject({obraMonto:20,utilidadMonto:17.5,total:339.25});
  expect(calculateQuotationTotals([...parts,{...parts[0],documentImport:undefined}],0,0,18).total).toBeCloseTo(433.65);
});

it("keeps warnings and avoids automatic charges if the fee or final total differs",()=>{
  for(const document of [withCharges("20.01"),withCharges("20.00","339.24")]){
    expect(document.verifiedCharges).toBeUndefined();
    expect(document.advertencias.join(" ")).toContain("Utilidad");
    expect(document.preciosIncluyenIgv).toBeNull();
  }
});

function readPayment(...lines:string[]) {
  return parseConstructionQuote([{page:1,width:700,height:900,method:"ocr",
    tokens:lines.flatMap((text,i)=>line(50+i*30,[[text,20]]))}]);
}

it("separates payment conditions from fees on the same scan line",()=>{
  const doc = parseConstructionQuote([{page:1,width:700,height:900,method:"ocr",tokens:[
    ...line(50,[["FORMA DE PAGO: 70% ADELANDO, 30% SALDO",20],["7% Utilidad",450],["524.30",570]]),
  ]}]);
  expect(doc.paymentTerms).toBe("70% adelanto, 30% saldo");
  expect(doc.advertencias.join(" ")).toContain("7% Utilidad");
  expect(doc.partidas).toHaveLength(0);
});

it("accepts complete payment terms and preserves the project terms if incomplete or conflicting",()=>{
  expect(readPayment("Condiciones de pago: Al contado").paymentTerms).toBe("Al contado");
  expect(readPayment("PAGO: 60 % al inicio y 40 % al entregar").paymentTerms).toBe("60% al inicio y 40% al entregar");
  expect(readPayment("Forma de pago: 70% adelanto, 20% saldo").paymentTerms).toBeUndefined();
  expect(readPayment("PAGO: 70% ADELANTO").paymentTerms).toBeUndefined();
  expect(readPayment("PAGO: Al contado","PAGO: A crédito").paymentTerms).toBeUndefined();
  expect(readPayment("GARANTÍA: 12 meses").paymentTerms).toBeUndefined();
});
