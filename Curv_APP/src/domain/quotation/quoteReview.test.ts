import { expect, it } from "vitest";
import { buildQuoteDrafts, SPANISH_QUOTE_EXAMPLE } from "./documentImport";
import { canImportDirectly, applyQuoteBatch, prepareQuoteRows, isQuoteReviewed, selectQuoteRows } from "./quoteReview";

it("deselecting and reselecting preserves review, corrected data and accepted differences",()=>{
  const rows=buildQuoteDrafts(SPANISH_QUOTE_EXAMPLE.document);
  rows[0]={...rows[0],reviewed:true,precioUnitario:11,acceptPartialDifference:true};
  const none=selectQuoteRows(rows,"none");
  expect(none.every(row=>!row.selected)).toBe(true);
  expect(selectQuoteRows(none,"all")).toEqual(rows);
  expect(rows[0].selected).toBe(true);
});

it("selects only reviewed valid rows, excluding incomplete rows even with a stale reviewed flag",()=>{
  const rows=buildQuoteDrafts(SPANISH_QUOTE_EXAMPLE.document);
  rows[0].reviewed=true;
  rows[1]={...rows[1],reviewed:true,cantidad:null};
  expect(selectQuoteRows(rows,"reviewed").map(row=>row.selected)).toEqual([true,false]);
  expect(rows.map(isQuoteReviewed)).toEqual([true,false]);
});

const doc = SPANISH_QUOTE_EXAMPLE.document;
const first = doc.partidas[0];
it("prepares matching rows without recording manual approval",()=>{
  const rows = prepareQuoteRows(doc);
  expect(rows.every(isQuoteReviewed)).toBe(true);
  expect(rows.some(row=>row.reviewed)).toBe(false);
});

it("keeps uncertain, inconsistent or ambiguous amounts out of every batch",()=>{
  const rows = prepareQuoteRows({...doc, partidas:[
    {...first, ocrConfidence:69}, {...first, parcial:"20"}, {...first, parcial:"1,000"},
    {...first, cantidad:"1.000", unidad:null, precioUnitario:null}, {...first, unidad:"??"},
  ]});
  expect(rows.every(row=>!row.batch && !isQuoteReviewed(row))).toBe(true);
});

it("requires explicit batch actions and respects deselection",()=>{
  const global = {...first, cantidad:null, precioUnitario:null, unidad:null};
  let rows = prepareQuoteRows({...doc, partidas:[global,global,{...first,unidad:null},{...first,parcial:null}]});
  rows[1].selected=false;
  expect(rows.some(isQuoteReviewed)).toBe(false);
  rows=applyQuoteBatch(rows,"global");
  expect(rows[0]).toMatchObject({unidad:"GLB",cantidad:1,precioUnitario:1000});
  expect(rows.map(isQuoteReviewed)).toEqual([true,false,false,false]);
  rows=applyQuoteBatch(applyQuoteBatch(rows,"unit"),"calculate");
  expect(rows[2]).toMatchObject({unidad:"UND",cantidad:100,precioUnitario:10});
  expect(rows.map(isQuoteReviewed)).toEqual([true,false,true,true]);
});

it("skips confirmation only on a clean cent-level match without overwriting custom terms",()=>{
  const clean = {...doc,advertencias:[],paymentTerms:"70% adelanto, 30% saldo"};
  const ready = prepareQuoteRows(clean);
  expect(canImportDirectly(clean,ready,3540,"")).toBe(true);
  expect(canImportDirectly(clean,ready,3539.99,"")).toBe(false);
  expect(canImportDirectly(clean,ready,3540,"Al contado")).toBe(false);
  expect(canImportDirectly({...clean,advertencias:["Revisar"]},ready,3540,"")).toBe(false);
  expect(canImportDirectly({...clean,total:null},ready,3540,"")).toBe(false);
  expect(canImportDirectly(clean,[ready[0],ready[0]],3540,"")).toBe(false);
  expect(canImportDirectly(clean,buildQuoteDrafts(clean),3540,"")).toBe(false);
});
