import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseMessage } from "./parser.ts";

Deno.test("Nequi: reconoce Pagaste con miles y decimales colombianos", () => {
  assertEquals(parseMessage("NEQUI: Pagaste 538.585,00 en TIENDAS ARA"), {
    amount: 538585,
    entity: "Nequi",
    type: "egreso",
    description: "TIENDAS ARA",
  });
});

Deno.test("Reconoce montos con símbolo y separador de miles", () => {
  assertEquals(parseMessage("Compra aprobada por $45.900 en RESTAURANTE").amount, 45900);
});

Deno.test("No interpreta un ingreso como egreso", () => {
  assertEquals(parseMessage("Nequi: Recibiste $50.000 de Juan").type, "ingreso");
});
