export function parseMessage(message: string) {
  const normalized = message.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  // Algunos bancos incluyen el monto después de "Pagaste" sin símbolo monetario.
  const amountMatch = message.match(
    /(?:\$\s*|\bCOP\s*|\b(?:pagaste|compra|pago|retiro|debito|debito por)\s*)(\d[\d.,]*)/i,
  );
  let amount: number | null = null;
  if (amountMatch?.[1]) {
    const raw = amountMatch[1].replace(/\s/g, "");
    let normalizedAmount = raw;

    // Formato colombiano con miles y decimales: 538.585,00 -> 538585.
    if (/^\d{1,3}(?:\.\d{3})+,\d{2}$/.test(raw)) {
      normalizedAmount = raw.replace(/\./g, "").replace(/,\d{2}$/, "");
    } else if (/^\d+,\d{2}$/.test(raw)) {
      normalizedAmount = raw.replace(/,\d{2}$/, "");
    } else {
      // Para importes sin decimales, los puntos y comas son separadores de miles.
      normalizedAmount = raw.replace(/[.,]/g, "");
    }

    const parsed = Number(normalizedAmount);
    if (Number.isSafeInteger(parsed) && parsed > 0) amount = parsed;
  }

  const entity = /\b(nequi)\b/i.test(message) ? "Nequi"
    : /\b(davivienda|daviplata)\b/i.test(message) ? "Davivienda"
    : /\b(bancolombia|banco colombia)\b/i.test(message) ? "Bancolombia"
    : /\b(bbva)\b/i.test(message) ? "BBVA"
    : /\b(dale!?|dale\.)\b/i.test(message) ? "Dale!"
    : "Desconocida";

  const isIncome = /recibiste|te enviaron|abono|consignacion|transferencia recibida|ingreso a tu cuenta/.test(normalized);
  const isExpense = /compra|pago|pagaste|retiro|debito|se debitaron|transaccion aprobada|transaccion realizada/.test(normalized);
  const type = isIncome && !isExpense ? "ingreso" : isExpense ? "egreso" : "desconocido";

  const merchantMatch = message.match(/(?:en|comercio)\s+([A-ZÁÉÍÓÚÑ0-9 .&'-]{2,40})/i);
  const description = merchantMatch?.[1]?.trim().replace(/[.,;:]+$/, "") ?? "Movimiento detectado por SMS";

  return { amount, entity, type, description };
}
