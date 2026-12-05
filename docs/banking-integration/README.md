# Integración bancaria - Control de Gastos

## Estado

Primera etapa: fundamento de datos y simulador autenticado. No existe conexión real con Nequi, Bancolombia, Davivienda o Nu en esta etapa.

## Arquitectura

- SwiftUI y Angular/Capacitor: clientes de la misma cuenta Supabase.
- Supabase Auth: identidad del usuario.
- PostgreSQL: instituciones, conexiones, cuentas, movimientos, consentimientos y bitácora de sincronización.
- Edge Functions: única capa autorizada para crear conexiones e importar movimientos.
- Adaptadores futuros: Open Finance / proveedor agregador.

La tabla gastos existente permanece intacta. Los movimientos bancarios se guardan inicialmente en movimientos_bancarios con estado_conciliacion = pendiente. Solo una acción explícita de conciliación debe crear o vincular un gasto.

## Archivos

- supabase/migrations/20261204000100_banking_foundation.sql
- supabase/functions/banking-simulator/index.ts

## Despliegue manual

1. Ejecutar la migración en Supabase SQL Editor o con Supabase CLI.
2. Desplegar la función: supabase functions deploy banking-simulator
3. Confirmar que la función exige JWT. No deshabilitar verify_jwt.
4. Invocarla desde un usuario autenticado con POST a banking-simulator.
5. Confirmar que se crean una conexión demo, una cuenta ficticia, cinco movimientos y un registro de sincronización.

La función valida el JWT del usuario y usa la service role exclusivamente en servidor. Nunca exponer SUPABASE_SERVICE_ROLE_KEY en SwiftUI, Angular, Capacitor, repositorio o variables públicas.

## Ejemplo de invocación desde un cliente Supabase

Swift: supabase.functions.invoke("banking-simulator", options: FunctionInvokeOptions(method: .post))

## Reglas de integridad

- Importes siempre positivos; direccion define débito o crédito.
- Idempotencia por cuenta + proveedor + identificador externo.
- Transferencias propias no deben sumarse como gasto.
- Reembolsos y anulaciones deben conservar su estado y trazabilidad.
- El payload original nunca debe contener contraseñas, tokens o secretos.
- El cliente solo puede consultar filas propias mediante RLS.
- Desconectar una cuenta debe revocar el consentimiento y detener futuras sincronizaciones.

## Próximas etapas

1. Pantalla de conexiones y movimientos en SwiftUI.
2. Integración del mismo módulo en Angular/Capacitor.
3. Flujo de conciliación de movimientos a gastos existentes.
4. Adaptador de sandbox para el primer proveedor real.
5. Webhooks y sincronización incremental productiva.