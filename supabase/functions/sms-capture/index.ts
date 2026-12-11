import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = (Deno.env.get("BANKING_ALLOWED_ORIGINS") ??
  "https://control-gastos-seven-beige.vercel.app,http://localhost:4200,http://localhost:8100,capacitor://localhost")
  .split(",").map((origin) => origin.trim()).filter(Boolean);

const corsHeaders = (origin: string | null): Record<string, string> => ({
  ...(origin && allowedOrigins.includes(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim().replace(/\s+/g, " ").toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function parseMessage(message: string) {
  const normalized = message.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const amountMatch = message.match(/(?:\$\s*|\bCOP\s*)(\d[\d.,]*)/i);
  let amount: number | null = null;
  if (amountMatch?.[1]) {
    const digits = amountMatch[1].replace(/[.,\s]/g, "");
    const parsed = Number(digits);
    if (Number.isSafeInteger(parsed) && parsed > 0) amount = parsed;
  }

  const entity = /\b(nequi)\b/i.test(message) ? "Nequi"
    : /\b(davivienda|daviplata)\b/i.test(message) ? "Davivienda"
    : /\b(bancolombia|banco colombia)\b/i.test(message) ? "Bancolombia"
    : /\b(bbva)\b/i.test(message) ? "BBVA"
    : /\b(dale!?|dale\.)\b/i.test(message) ? "Dale!"
    : "Desconocida";

  const isIncome = /recibiste|te enviaron|abono|consignacion|transferencia recibida|ingreso a tu cuenta/.test(normalized);
  const isExpense = /compra|pago|retiro|debito|se debitaron|transaccion aprobada|transaccion realizada/.test(normalized);
  const type = isIncome && !isExpense ? "ingreso" : isExpense ? "egreso" : "desconocido";

  const merchantMatch = message.match(/(?:en|comercio)\s+([A-ZÁÉÍÓÚÑ0-9 .&'-]{2,40})/i);
  const description = merchantMatch?.[1]?.trim().replace(/[.,;:]+$/, "") ?? "Movimiento detectado por SMS";

  return { amount, entity, type, description };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.includes(origin)) {
    return new Response("Origen no permitido", { status: 403, headers: corsHeaders(null) });
  }
  if (request.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  if (request.method !== "POST") return json({ error: "Método no permitido" }, 405, origin);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return json({ error: "Debes iniciar sesión para capturar mensajes." }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return json({ error: "Configuración del servidor incompleta." }, 500, origin);

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return json({ error: "La sesión no es válida. Inicia sesión nuevamente." }, 401, origin);

    const body = await request.json().catch(() => null);
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (message.length < 8 || message.length > 4000) {
      return json({ error: "El mensaje debe tener entre 8 y 4.000 caracteres." }, 400, origin);
    }

    const parsed = parseMessage(message);
    const huella = await sha256(message);
    const { data, error } = await supabase.from("capturas_sms").insert({
      usuario_id: authData.user.id,
      mensaje_original: message,
      huella,
      entidad: parsed.entity,
      monto: parsed.amount,
      tipo_movimiento: parsed.type,
      descripcion: parsed.description,
    }).select("id, entidad, monto, tipo_movimiento, descripcion, estado, creado_en").single();

    if (error?.code === "23505") return json({ error: "Este mensaje ya fue capturado anteriormente." }, 409, origin);
    if (error) {
      console.error("sms-capture insert error", error);
      return json({ error: "No se pudo guardar el mensaje para revisión." }, 500, origin);
    }

    return json({ success: true, captura: data }, 201, origin);
  } catch (error) {
    console.error("sms-capture error", error);
    return json({ error: "No fue posible procesar el mensaje." }, 500, origin);
  }
});
