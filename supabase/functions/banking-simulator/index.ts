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

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.includes(origin)) {
    return new Response("Origen no permitido", { status: 403, headers: corsHeaders(null) });
  }
  if (request.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") return json({ error: "Método no permitido" }, 405, origin);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return json({ error: "Sesión requerida" }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Configuración del servidor incompleta" }, 500, origin);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Sesión inválida" }, 401, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const userId = authData.user.id;
  const institutionId = "nequi-demo";
  const provider = "simulator";
  let syncLogId: string | undefined;

  try {
    const { data: allowed, error: rateLimitError } = await admin.rpc(
      "registrar_intento_banking",
      { p_usuario_id: userId },
    );
    if (rateLimitError) throw rateLimitError;
    if (allowed !== true) {
      return json({ error: "Has alcanzado el límite de sincronizaciones. Inténtalo nuevamente en un minuto." }, 429, origin);
    }

    const { data: existingConnection, error: connectionReadError } = await admin
      .from("conexiones_bancarias")
      .select("id")
      .eq("usuario_id", userId)
      .eq("institucion_id", institutionId)
      .eq("proveedor", provider)
      .eq("estado", "activa")
      .maybeSingle();
    if (connectionReadError) throw connectionReadError;

    let connectionId = existingConnection?.id as string | undefined;
    if (!connectionId) {
      const { data: connection, error } = await admin
        .from("conexiones_bancarias")
        .insert({
          usuario_id: userId,
          institucion_id: institutionId,
          proveedor: provider,
          tipo_conexion: "simulador",
          estado: "activa",
          consentimiento_otorgado_en: new Date().toISOString(),
          metadata: { demo: true, label: "Cuenta Nequi ficticia" },
        })
        .select("id")
        .single();
      if (error?.code === "23505") {
        const { data: racedConnection, error: rereadError } = await admin
          .from("conexiones_bancarias")
          .select("id")
          .eq("usuario_id", userId)
          .eq("institucion_id", institutionId)
          .eq("proveedor", provider)
          .eq("estado", "activa")
          .single();
        if (rereadError) throw rereadError;
        connectionId = racedConnection.id;
      } else if (error) {
        throw error;
      } else {
        connectionId = connection.id;
      }
    }

    const { error: consentError } = await admin
      .from("consentimientos_bancarios")
      .upsert({
        usuario_id: userId,
        conexion_id: connectionId,
        version_politica: "demo-1.0",
        alcances: ["accounts", "transactions"],
        canal: "simulador",
      }, { onConflict: "conexion_id,version_politica", ignoreDuplicates: true });
    if (consentError) throw consentError;

    const { data: syncLog, error: syncStartError } = await admin
      .from("registros_sincronizacion")
      .insert({ usuario_id: userId, conexion_id: connectionId, estado: "iniciado" })
      .select("id")
      .single();
    if (syncStartError) throw syncStartError;
    syncLogId = syncLog.id;

    const externalAccountId = "nequi-demo-wallet";
    const { data: account, error: accountError } = await admin
      .from("cuentas_bancarias")
      .upsert({
        usuario_id: userId,
        conexion_id: connectionId,
        external_id: externalAccountId,
        nombre: "Billetera Nequi de demostración",
        tipo_cuenta: "billetera",
        moneda: "COP",
        saldo: 1250000,
      }, { onConflict: "conexion_id,external_id" })
      .select("id")
      .single();
    if (accountError) throw accountError;
    const accountId = account.id;

    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const transactions = [
      { external_id: `demo-${day}-001`, monto: 12500, direccion: "debito", tipo_movimiento: "compra", descripcion: "Café y panadería", offset: 60 },
      { external_id: `demo-${day}-002`, monto: 86400, direccion: "debito", tipo_movimiento: "compra", descripcion: "Mercado de barrio", offset: 180 },
      { external_id: `demo-${day}-003`, monto: 250000, direccion: "credito", tipo_movimiento: "transferencia_recibida", descripcion: "Transferencia recibida", offset: 300 },
      { external_id: `demo-${day}-004`, monto: 42000, direccion: "debito", tipo_movimiento: "compra", descripcion: "Restaurante", offset: 420 },
      { external_id: `demo-${day}-005`, monto: 150000, direccion: "debito", tipo_movimiento: "transferencia_propia", descripcion: "Movimiento entre cuentas propias", offset: 540, ownTransfer: true },
    ];

    const rows = transactions.map((transaction) => {
      const { offset, ownTransfer, ...row } = transaction;
      return {
        usuario_id: userId,
        cuenta_id: accountId,
        proveedor: provider,
        ...row,
        moneda: "COP",
        fecha_transaccion: new Date(now.getTime() - offset * 60_000).toISOString(),
        estado: "completado",
        estado_conciliacion: "pendiente",
        es_transferencia_propia: ownTransfer ?? false,
        raw_payload: { demo: true, fuente: "banking-simulator" },
      };
    });

    const { data: inserted, error: transactionError } = await admin
      .from("movimientos_bancarios")
      .upsert(rows, {
        onConflict: "cuenta_id,proveedor,external_id",
        ignoreDuplicates: true,
      })
      .select("id");
    if (transactionError) throw transactionError;

    const finishedAt = new Date().toISOString();
    const { error: syncFinishError } = await admin
      .from("registros_sincronizacion")
      .update({
        estado: "exitoso",
        finalizada_en: finishedAt,
        movimientos_recibidos: rows.length,
        movimientos_nuevos: inserted?.length ?? 0,
      })
      .eq("id", syncLogId)
      .eq("usuario_id", userId);
    if (syncFinishError) throw syncFinishError;

    const { error: connectionUpdateError } = await admin
      .from("conexiones_bancarias")
      .update({ ultima_sincronizacion: finishedAt })
      .eq("id", connectionId)
      .eq("usuario_id", userId);
    if (connectionUpdateError) throw connectionUpdateError;

    return json({
      success: true,
      demo: true,
      institution: "Nequi (demostración)",
      connectionId,
      accountId,
      received: rows.length,
      inserted: inserted?.length ?? 0,
      message: "Se sincronizaron movimientos ficticios. No son transacciones reales.",
    }, 200, origin);
  } catch (error) {
    console.error("banking-simulator error", error);
    if (syncLogId) {
      const detail = error instanceof Error ? error.message : "Error inesperado";
      const { error: logError } = await admin
        .from("registros_sincronizacion")
        .update({
          estado: "error",
          finalizada_en: new Date().toISOString(),
          codigo_error: "BANKING_SIMULATOR_FAILED",
          detalle_error: detail.slice(0, 500),
        })
        .eq("id", syncLogId)
        .eq("usuario_id", userId);
      if (logError) console.error("banking-simulator log error", logError);
    }
    return json({ error: "No fue posible generar los movimientos de demostración." }, 500, origin);
  }
});
