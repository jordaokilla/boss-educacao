// Prova as contas da Factura-Recibo emitida sem internet (lib/contingenciaContas.ts) contra as da base:
// educacao._iva, a multa de educacao._multa, public.preco_com_iva_incluido, o regime sem IVA e o hash
// (public.generate_invoice_hash). No fim, uma factura feita com linhasDaFactura entra em educacao.pagar_contingencia
// sem avisos (numa transacção desfeita).
// Precisa da base local de ./repor.sh (Postgres em /tmp, porta 5499, base «edu»):
//   node --experimental-strip-types --test base-de-testes/contingencia/contas.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { ivaDe, linhasDaFactura, multaDe, precoFinal, problemaDoNif, textoDoHash, totaisDe } from "../../lib/contingenciaContas.ts";

const PG = process.env.PGURL ?? "postgresql://postgres@/edu?host=/tmp&port=5499";
const sql = (q) => execFileSync("psql", [PG, "-tAqX", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();

// Casos aleatórios, mas sempre os mesmos (semente fixa).
let s = 20270630;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const casos = Array.from({ length: 500 }, (_, i) => ({
  preco: Math.round(rnd() * (i % 3 === 0 ? 400000 : 35000) * 100) / 100,
  taxa: [14, 7, 5, 0, 14, 1, 2][i % 7],
  multa: [10, 5, 7.5, 12.25, 3.33, 0][i % 6],
}));

test("IVA, multa e preço final iguais aos da base", () => {
  const valores = casos.map((c, i) => `(${i}, ${c.preco}::numeric, ${c.taxa}::numeric, ${c.multa}::numeric)`).join(",");
  const linhas = sql(`
    select educacao._iva(pu, taxa)::text || '|' || round(pu * mp / 100, 2)::text || '|' || public.preco_com_iva_incluido(pu, taxa)::text
      from (values ${valores}) v(i, pu, taxa, mp) order by i`).split("\n");
  casos.forEach((c, i) => {
    const [iva, multa, final] = linhas[i].split("|");
    assert.equal(ivaDe(c.preco, c.taxa), Number(iva), `IVA de ${c.preco} a ${c.taxa}%`);
    const cob = { id: "x", aluno_id: "a", matricula_id: "m", tipo: "propina", mes: "2026-09-01", descricao: "P", produto: null, preco: c.preco, taxa: c.taxa, isencao: null, valor: 0, vencimento: "2026-09-10" };
    assert.equal(multaDe(cob, c.multa, "2026-12-25"), Number(multa), `multa de ${c.preco} a ${c.multa}%`);
    assert.equal(precoFinal(c.preco, c.taxa), Number(final), `preço final de ${c.preco} a ${c.taxa}%`);
  });
});

test("multa só em propinas vencidas antes do dia", () => {
  const base = { id: "x", aluno_id: "a", matricula_id: "m", mes: "2026-12-01", descricao: "P", produto: null, preco: 20000, taxa: 0, isencao: "M11", valor: 20000 };
  assert.equal(multaDe({ ...base, tipo: "propina", vencimento: "2026-12-25" }, 10, "2026-12-25"), 0);
  assert.equal(multaDe({ ...base, tipo: "propina", vencimento: "2026-12-24" }, 10, "2026-12-25"), 2000);
  assert.equal(multaDe({ ...base, tipo: "matricula", vencimento: "2026-09-01" }, 10, "2026-12-25"), 0);
});

test("hash igual ao da base (SHA-256 de data;número;total;anterior)", () => {
  for (const [total, anterior] of [[1234.5, null], [0.1, "abc"], [99999.999, "f".repeat(64)], [40, "0"]]) {
    const texto = textoDoHash("2026-12-25", "FR BOSS-CT1-26/7", total, anterior);
    const daBase = sql(`select encode(extensions.digest('2026-12-25' || ';' || 'FR BOSS-CT1-26/7' || ';' || ${total}::numeric(15,2)::text || ';' || coalesce(${anterior ? `'${anterior}'` : "null"}, '0'), 'sha256'), 'hex')`);
    assert.equal(createHash("sha256").update(texto).digest("hex"), daBase);
  }
});

test("regime sem IVA: linhas com IVA passam a 0 % com o mesmo preço final", () => {
  const artigo = { id: "u", nome: "Uniforme", preco: 4385.96, taxa: 14, isencao: null };
  const normal = linhasDaFactura({ cobrancas: [], artigos: [{ artigo, quantidade: 3 }], multaPercent: 0, dia: "2026-12-25" });
  const sem = linhasDaFactura({ cobrancas: [], artigos: [{ artigo, quantidade: 3 }], multaPercent: 0, dia: "2026-12-25", regimeSemIva: "M04" });
  const unit = Number(sql(`select public.preco_com_iva_incluido(4385.96, 14)`));
  assert.equal(sem[0].taxa, 0);
  assert.equal(sem[0].isencao, "M04");
  assert.equal(sem[0].preco, unit);
  assert.equal(sem[0].subtotal, Math.round(3 * unit * 100) / 100);
  assert.ok(Math.abs(totaisDe(sem).total - totaisDe(normal).total) <= 0.03);
});

test("NIF escrito sem internet", () => {
  assert.equal(problemaDoNif("5417 0379 21"), null);
  assert.equal(problemaDoNif("004567890LA042"), null);
  assert.notEqual(problemaDoNif("999999999"), null);
  assert.notEqual(problemaDoNif("12345"), null);
});

test("factura feita com linhasDaFactura entra no BOSS sem avisos", () => {
  // As cobranças do Bruno (c2) e os artigos, tal como a cópia do aparelho os recebe.
  const prep = JSON.parse(sql(`select set_config('t.uid', '00000000-0000-0000-0000-0000000000f1', false);
    select educacao.contingencia_preparar('22222222-2222-4222-8222-222222222222')::text`).split("\n").pop());
  assert.ok(prep.ligada, "preparar ligado");
  const cob = prep.cobrancas.filter((c) => c.aluno_id === "00000000-0000-0000-0000-0000000000c2").map((c) => ({ ...c, preco: Number(c.preco), taxa: Number(c.taxa), valor: Number(c.valor) }));
  const escolhidas = cob.filter((c) => c.tipo === "matricula" || c.mes <= "2026-10-01");
  const uniforme = prep.produtos.find((p) => Number(p.taxa) > 0);
  const linhas = linhasDaFactura({
    cobrancas: escolhidas, artigos: [{ artigo: { ...uniforme, preco: Number(uniforme.preco), taxa: Number(uniforme.taxa) }, quantidade: 3 }],
    multaPercent: Number(prep.escola.multa_percent), dia: prep.dia,
  });
  const serie = prep.series[0];
  const numero = serie.ultimo_numero + 1;
  const full = `FR ${serie.series_code}/${numero}`;
  const total = totaisDe(linhas).total;
  const hash = createHash("sha256").update(textoDoHash(prep.dia, full, total, serie.ultimo_hash ?? null)).digest("hex");
  const lit = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'`;
  // O dia já foi fechado pelas provas de 10_provas.sql: o fecho sai só dentro desta transacção.
  const r = JSON.parse(sql(`begin;
    delete from educacao.fechos;
    select set_config('t.uid', '00000000-0000-0000-0000-0000000000f1', false);
    select educacao.pagar_contingencia('22222222-2222-4222-8222-222222222222', '${serie.id}', ${numero}, now(), '${prep.dia}',
      '00000000-0000-0000-0000-0000000000c2', ${lit(linhas)}::jsonb, ${lit([{ forma: "numerario", valor: total }])}::jsonb, ${total}, '${hash}', null, null)::text;
    rollback;`).split("\n").filter((x) => x.startsWith("{")).pop());
  assert.equal(r.estado, "feito", r.mensagem ?? "");
  assert.equal(r.numero, full);
  assert.ok(linhas.some((l) => l.multa_de), "com multa");
});
