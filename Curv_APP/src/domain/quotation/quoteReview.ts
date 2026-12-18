import { parseConstructionNumber, buildQuoteDrafts, type SourceQuote, quoteDraftIssues, type QuoteDraft } from "./documentImport";

export const isQuoteReviewed = (row: QuoteDraft) => (row.reviewed || row.batch === "matched") && quoteDraftIssues(row).length === 0;
export type QuoteSelection = "all" | "none" | "reviewed";
/** Selection changes never undo completed review or accepted partial differences. */
export function selectQuoteRows(rows: QuoteDraft[], selection: QuoteSelection): QuoteDraft[] {
  return rows.map(row => ({...row, selected:selection === "all" || (selection === "reviewed" && isQuoteReviewed(row))}));
}

/** Only auto-match rows with a cross-checkable amount. Other batches require a separate action. */
export function prepareQuoteRows(document: SourceQuote): QuoteDraft[] {
  return buildQuoteDrafts(document).map((row, i) => {
    const source = document.partidas[i];
    if (document.joint && row.unpriced && !quoteDraftIssues(row).length) return {...row,batch:"matched"};
    if ((row.ocrConfidence ?? 100) < 70) return row;
    if (source.parcial === null && row.mode === "offered" && !quoteDraftIssues(row).length)
      return {...row, batch:"calculate"};
    if (row.parcial === null || row.parcial <= 0) return row;
    if (row.mode === "offered" && !quoteDraftIssues(row).length) return {...row, batch:"matched"};
    if (!source.unidad && row.mode === "offered" && !quoteDraftIssues({...row, unidad:"UND"}).length)
      return {...row, batch:"unit"};
    if ((!source.unidad || row.unidad === "GLB") && source.cantidad === null && source.precioUnitario === null &&
        source.manoObra === null && source.materiales === null && source.utilidadPct === null && source.riesgoPct === null &&
        row.descripcion.length >= 3) return {...row, batch:"global"};
    return row;
  });
}

export function applyQuoteBatch(rows: QuoteDraft[], kind: "global" | "unit" | "calculate"): QuoteDraft[] {
  return rows.map(row => {
    if (!row.selected || row.batch !== kind) return row;
    const patch = kind === "global"
      ? {unidad:"GLB", cantidad:1, precioUnitario:row.parcial, mode:"offered" as const}
      : kind === "unit" ? {unidad:"UND"} : {};
    return {...row, ...patch, batch:"matched"};
  });
}

export const DEFAULT_PAYMENT_TERMS = "";

// Only the first, untouched local read may skip the confirmation dialog.
export function canImportDirectly(doc: SourceQuote, rows: QuoteDraft[], total: number, currentTerms: string) {
  const printed = parseConstructionNumber(doc.total);
  if (printed === null || printed <= 0 || !Number.isFinite(total) ||
      Math.round(printed*100) !== Math.round(total*100)) return false;
  if (doc.advertencias.length || !doc.moneda || doc.preciosIncluyenIgv === null) return false;
  if (doc.paymentTerms && currentTerms && currentTerms !== doc.paymentTerms) return false;
  return rows.length > 0 && rows.length === doc.partidas.length &&
    rows.every(r=>r.selected && r.batch==="matched" && isQuoteReviewed(r)) &&
    new Set(rows.map(r=>r.codigo).filter(Boolean)).size===rows.filter(r=>r.codigo).length;
}
