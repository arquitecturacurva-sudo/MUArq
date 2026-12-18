import { expect, it } from "vitest";
import { costAllocation, inferCostKind } from "./costAllocation";
import { newCotPartida } from "../project/construction";
import { calculateQuotationPart } from "./quotationRules";
import { SPANISH_QUOTE_EXAMPLE, buildQuoteDrafts, createSpecializedQuoteParts } from "./documentImport";

it.each([
  ["Lavandería · Instalación de lavabo","labor"],
  ["Zona de parrilla - Instalacion de porcelanato tipo madera","labor"],
  ["Celosía para TV con acabado de barniz y mueble","unknown"],
  ["Zona de Parrilla Instalacién de porcelanato tipo madera","labor"],
  ["Picado de piso","labor"],
  ["Compra de cemento y arena","materials"],
  ["Compra de pegamento para la instalación","materials"],
  ["Suministro e instalación de tablero","mixed"],
  ["Materiales y mano de obra","mixed"],
  ["Mueble de TV 2.5 x 0.52","unknown"],
])("classifies %s", (text,expected)=>expect(inferCostKind(text)).toBe(expected));

it("uses the offer only once when applying percentages after classification",()=>{
  const offer = {...newCotPartida(1,"Obra"),descripcion:"Demolición de pared",precioUnitarioFijo:100,cant:2};
  const {manoObra,materiales} = costAllocation(offer);
  expect([manoObra,materiales]).toEqual([100,0]);
  const edited = {...offer,manoObra,materiales,precioUnitarioFijo:undefined,utilidadPct:15,riesgoPct:10};
  expect(calculateQuotationPart(edited).subTotal).toBeCloseTo(253);
  expect(costAllocation({...offer,costKind:"materials"})).toMatchObject({manoObra:0,materiales:100});
  expect(costAllocation({...offer,costKind:"mixed"}).allocated).toBe(false);
});

it("prefers an explicit matching breakdown over keywords",()=>{
  const row=buildQuoteDrafts(SPANISH_QUOTE_EXAMPLE.document)[0];
  const [item]=createSpecializedQuoteParts([{...row,reviewed:true,manoObra:3,materiales:7}],SPANISH_QUOTE_EXAMPLE,
    {startId:1,batchId:"qa",currency:"PEN",prices:"net",igvPct:18,acknowledgeCurrency:false});
  expect(costAllocation(item)).toEqual({kind:"mixed",manoObra:3,materiales:7,allocated:true});
});
