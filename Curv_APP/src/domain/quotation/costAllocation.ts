import type { CotPartida } from "../project/construction";

export type CostKind = "labor" | "materials" | "mixed" | "unknown";
export const costNames = {labor:"Mano de obra", materials:"Materiales", mixed:"Mixto", unknown:"Sin clasificar"};

export function inferCostKind(description: string): CostKind {
  const text = description.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\b[i1l]?nsta[l1i]a[cç][i1l][oe]n(es)?\b/g,"instalacion");
  const purchase = /\b(compra|comprar|adquisicion|suministro|provision|materiales|insumos)\b/.test(text);
  const work = /\b(mano de obra|instalacion|instalaciones|instalar|intalacion|colocacion|colocar|montaje|armado|aplicacion|aplicar|pintado|enchapado|enchapar|ejecucion|fabricacion|confeccion|hacer|construccion|reparacion|reparar|reemplazo|cambio|soldadura|lijado|masillado|empastado|empaste|tarrajeo|resanes?|resanar|cortes?|desmontaje|desarmado|desinstalar|demolicion|demoler|tumbar|retiro|retirar|limpieza|trazo|acarreo|picado|picar|pulido|pulir|preparacion|sacar|anular|poner|traslado|gasfiteria|revision|inspeccion|mantenimiento|desinstalacion|instalacl[oó]n)\b/.test(text);
  if (purchase && work && !/\bpara (?:la |el )?(?:instalacion|montaje|preparacion|aplicacion|colocacion|fabricacion|limpieza|armado|hacer|instalar)\b/.test(text)) return "mixed";
  if (purchase) return "materials";
  if (work) return "labor";
  if (/\b(mueble|celosia|ventana|tablero|puerta)\b/.test(text)) return "unknown";
  if (/\b(cemento|arena|ladrillos?|silicona|pegamento|barniz|bisagras?|correderas|sistema corredizo|tornillos|tuberias|piedra sinterizada|melamina|perfiles|griferia|lavatorios?|cables|pintura latex)\b/.test(text)) return "materials";
  if (/^(?:porcelanato|barniz|cemento)\b/.test(text)) return "materials";
  return "unknown";
}

// A fixed offer stays fixed until the user edits a component or a margin.
export function costAllocation(item: CotPartida) {
  const {manoObra, materiales, precioUnitarioFijo: price} = item;
  if (price===undefined && (manoObra || materiales)) {
    const kind:CostKind = manoObra && materiales ? "mixed" : manoObra ? "labor" : "materials";
    return {kind,manoObra,materiales,allocated:true};
  }
  const kind = item.costKind ?? inferCostKind(item.descripcion);
  const breakdown = item.documentImport?.breakdown;
  if (price!==undefined && !item.costKind && breakdown && Math.abs(breakdown.manoObra+breakdown.materiales-price)<.00001) {
    const kind:CostKind = breakdown.manoObra && breakdown.materiales ? "mixed" : breakdown.manoObra ? "labor" : "materials";
    return {kind,...breakdown,allocated:true};
  }
  return {kind,manoObra:kind==="labor"?price ?? 0:0,materiales:kind==="materials"?price ?? 0:0,
    allocated:price===undefined || kind==="materials" || kind==="labor"};
}
