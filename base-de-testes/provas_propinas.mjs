// Provas das propinas do BOSS Educação (matrícula, mensalidades, Factura-Recibo, multa, descontos, bolsas, dívidas,
// painel e fecho do dia), feitas pela API como a aplicação.
// Uso: URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas_propinas.mjs
// Corre contra a base de testes depois de provas_base.mjs. Pode repetir-se. Nunca contra a base do BOSS.
// Para haver propinas em atraso, a prova põe o dia limite no dia 1 enquanto corre (e repõe o dia 10 no fim);
// se correr num dia 1, as provas da multa e das dívidas não se aplicam.
const URL = process.env.URL, CHAVE = process.env.CHAVE, SENHA = process.env.SENHA;
if (!URL || !CHAVE || !SENHA) { console.error("Faltam URL, CHAVE ou SENHA."); process.exit(2); }

let passou = 0, falhou = 0;
const ok = (cond, nome, extra = "") => { cond ? passou++ : falhou++; console.log(`${cond ? "✓" : "✗"} ${nome}${cond ? "" : "  → " + extra}`); };
const js = (x) => JSON.stringify(x).slice(0, 400);

async function entrar(email) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  return { token: j.access_token, id: j.user.id };
}
function cliente(sessao) {
  const h = { apikey: CHAVE, "Content-Type": "application/json", Authorization: `Bearer ${sessao.token}` };
  const ler = async (r) => { const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; } return r.ok ? { d } : { erro: d?.message ?? String(t), estado: r.status }; };
  return {
    id: sessao.id,
    rpc: async (fn, args = {}) => ler(await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...h, "Content-Profile": "educacao" }, body: JSON.stringify(args) })),
  };
}

const dona = cliente(await entrar("dona@escola.teste"));
const secretaria = cliente(await entrar("secretaria@escola.teste"));
const prof1 = cliente(await entrar("prof1@escola.teste"));
const corrida = String(Date.now()).slice(-6);
const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Luanda" }));
const dia1 = agora.getDate() === 1;
let r;

// --- preparação (a base tem de ter corrido)
r = await dona.rpc("classes");
const c1 = r.d?.find((c) => c.nome === "1.ª classe");
r = await dona.rpc("turmas");
const t1a = r.d?.find((t) => t.classe_id === c1?.id && t.nome === "A");
r = await dona.rpc("produtos", { p_texto: "" });
const prod = Object.fromEntries((r.d ?? []).map((p) => [p.nome, p]));
const pPropina = prod["Propina · Ensino Primário"], pMatricula = prod["Matrícula"], pUniforme = prod["Uniforme"], pSemMotivo = prod["Livro (sem motivo de isenção)"];
ok(!!c1 && !!t1a && !!pPropina && !!pMatricula && !!pUniforme && !!pSemMotivo, "a escola tem a 1.ª A e os produtos de teste", js(r));
ok(pPropina?.preco === 25000 && pUniforme?.preco === 13680 && pSemMotivo?.sem_motivo === true, "os produtos mostram o preço final e a falta do motivo de isenção", js([pPropina, pUniforme, pSemMotivo]));

// --- o dinheiro não é do professor
for (const [fn, args] of [["produtos", {}], ["conta", { p_aluno: c1.id }], ["pagar", { p_aluno: c1.id, p_cobrancas: [] }], ["painel", {}], ["dividas", {}], ["bolsas", {}], ["fecho", {}]]) {
  r = await prof1.rpc(fn, args);
  ok(!!r.erro && /permissão/i.test(r.erro), `o professor não chega a ${fn}`, js(r));
}

// --- preços da classe
ok(!!(await secretaria.rpc("classe_precos", { p_classe: c1.id, p_propina: pPropina.product_id, p_matricula: pMatricula.product_id })).erro, "a secretaria não muda os preços");
r = await dona.rpc("classe_precos", { p_classe: c1.id, p_propina: pPropina.product_id, p_matricula: pMatricula.product_id });
ok(!r.erro && r.d.find((c) => c.id === c1.id)?.propina_product_id === pPropina.product_id, "a direcção põe a propina e a matrícula na 1.ª classe", js(r));
ok(!!(await dona.rpc("classe_precos", { p_classe: c1.id, p_propina: c1.id, p_matricula: null })).erro, "um produto que não existe é recusado");
ok(!(await dona.rpc("definicoes_guardar", { p: { dia_limite: 1, multa_percent: 10 } })).erro, "(prova) o dia limite passa para o dia 1, com 10% de multa");

// --- um aluno novo: a matrícula gera a taxa e as propinas do ano
async function novoAluno(nome, desconto = 0, quem = secretaria) {
  const a = await secretaria.rpc("aluno_guardar", { p: { nome: `${nome} ${corrida}`, sexo: "f", encarregado: { nome: `Encarregado de ${nome} ${corrida}`, telefone: `9240${corrida}` } } });
  const m = await quem.rpc("matricular", { p_aluno: a.d.id, p_turma: t1a.id, p_desconto: desconto, p_desconto_motivo: desconto ? "Irmãos na escola" : null });
  if (m.erro) throw new Error(`matricular ${nome}: ${m.erro}`);
  return { ...a.d, matricula: m.d.matricula };
}
const mesesAteJulho = (2027 - agora.getFullYear()) * 12 + 7 - agora.getMonth();
const beatriz = await novoAluno("Beatriz Lopes");
r = await secretaria.rpc("conta", { p_aluno: beatriz.id });
let conta = r.d;
const props = (conta?.cobrancas ?? []).filter((c) => c.tipo === "propina");
const taxa = (conta?.cobrancas ?? []).find((c) => c.tipo === "matricula");
ok(!r.erro && taxa?.valor === 15000 && taxa?.atrasada === false, "a matrícula gera a taxa de 15 000 Kz, ainda não vencida", js(r));
ok(props.length === mesesAteJulho && props.every((c) => c.valor === 25000 && c.estado === "aberta"), `gera ${mesesAteJulho} propinas de 25 000 Kz, do mês corrente a Julho`, js(props));
ok(props[0]?.descricao?.startsWith("Propina de ") && props[0]?.descricao?.endsWith("· 1.ª A"), "a propina diz o mês e a turma", props[0]?.descricao);
if (!dia1) {
  ok(props[0]?.atrasada === true && props[0]?.multa === 2500 && conta.em_atraso === 25000 && conta.meses_em_atraso === 1, "a propina do mês já venceu (dia 1) e leva 2 500 Kz de multa", js(conta));
}

// --- pagar
r = await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [props[1].id], p_forma: "numerario" });
ok(!!r.erro && /pela ordem/.test(r.erro), "não se paga Janeiro com Dezembro em aberto (paga-se pela ordem)", js(r));
ok(!!(await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [props[0].id], p_forma: "numerario", p_sem_multa: true })).erro, "a secretaria não dispensa a multa");
ok(!!(await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [props[0].id] })).erro, "sem a forma de pagamento não se recebe");
ok(!!(await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [], p_forma: "numerario" })).erro, "sem nada escolhido não se recebe");
r = await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [taxa.id, props[0].id], p_forma: "numerario", p_extras: [{ product_id: pSemMotivo.product_id, quantidade: 1 }] });
ok(!!r.erro && /motivo de isenção/.test(r.erro), "um artigo sem IVA nem motivo de isenção trava a factura (e nada fica pago)", js(r));
r = await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [taxa.id, props[0].id], p_forma: "numerario" });
const pagBeatriz = r.d;
const esperado = 15000 + 25000 + (dia1 ? 0 : 2500);
ok(!r.erro && /^FR /.test(pagBeatriz?.numero ?? "") && pagBeatriz.total === esperado && pagBeatriz.multa === (dia1 ? 0 : 2500), `a secretaria recebe a matrícula e o mês com Factura-Recibo (${esperado} Kz)`, js(r));
ok(pagBeatriz?.linhas?.length === (dia1 ? 2 : 3) && pagBeatriz?.formas?.[0]?.forma === "numerario" && pagBeatriz?.cliente === "Consumidor Final", "o recibo tem as linhas, a forma e sai em nome do Consumidor final", js(pagBeatriz));
r = await secretaria.rpc("pagar", { p_aluno: beatriz.id, p_cobrancas: [props[0].id], p_forma: "numerario" });
ok(!!r.erro && /já não está por pagar/.test(r.erro), "o que já foi pago não se paga outra vez", js(r));
r = await secretaria.rpc("conta", { p_aluno: beatriz.id });
const pagas = r.d.cobrancas.filter((c) => c.estado === "paga");
ok(pagas.length === 2 && pagas.every((c) => c.factura?.numero === pagBeatriz.numero) && r.d.em_atraso === 0 && r.d.pagamentos.length === 1, "a conta mostra o pago, com a factura, e já não há atraso", js(r.d));
r = await secretaria.rpc("talao", { p_pagamento: pagBeatriz.id });
ok(!r.erro && r.d.invoice?.full_number === pagBeatriz.numero && r.d.items.length === pagBeatriz.linhas.length && r.d.escola === "Colégio Kilamba", "o talão traz a factura do BOSS", js(r));

// --- desconto, artigos e pagamento dividido
const carlos = await novoAluno("Carlos Lopes", 50, dona);
r = await secretaria.rpc("conta", { p_aluno: carlos.id });
const pc = r.d.cobrancas.filter((c) => c.tipo === "propina");
ok(pc.every((c) => c.valor === 12500 && Number(c.desconto_percent) === 50), "com 50% de desconto a propina é 12 500 Kz", js(pc));
const totalCarlos = 12500 + 2 * 13680;
r = await dona.rpc("pagar", { p_aluno: carlos.id, p_cobrancas: [pc[0].id], p_sem_multa: true, p_extras: [{ product_id: pUniforme.product_id, quantidade: 2 }],
  p_partes: [{ forma: "numerario", valor: 10000 }, { forma: "multicaixa", valor: 1 }] });
ok(!!r.erro && /soma das partes/.test(r.erro), "as partes têm de somar o total", js(r));
r = await dona.rpc("pagar", { p_aluno: carlos.id, p_cobrancas: [pc[0].id], p_sem_multa: true, p_extras: [{ product_id: pUniforme.product_id, quantidade: 2 }],
  p_partes: [{ forma: "numerario", valor: 10000 }, { forma: "multicaixa", valor: totalCarlos - 10000 }] });
ok(!r.erro && r.d.total === totalCarlos && r.d.multa === 0 && r.d.formas.length === 2, `a direcção dispensa a multa e junta dois uniformes, pago em duas formas (${totalCarlos} Kz)`, js(r));
r = await dona.rpc("matricula_desconto", { p_matricula: beatriz.matricula.id, p_desconto: 20, p_motivo: "Filha de funcionária" });
r = await secretaria.rpc("conta", { p_aluno: beatriz.id });
const pb = r.d.cobrancas.filter((c) => c.tipo === "propina");
ok(pb[0].estado === "paga" && pb.slice(1).every((c) => c.valor === 20000), "o novo desconto muda só o que está por pagar", js(pb));

// --- cliente do encarregado
r = await secretaria.rpc("encarregado_cliente", { p_encarregado: carlos.encarregado.id, p_nif: "12 34" });
ok(!!r.erro, "um NIF inválido é recusado");
r = await secretaria.rpc("encarregado_cliente", { p_encarregado: carlos.encarregado.id, p_nif: `00${corrida}LA04` });
ok(!r.erro && r.d.nome === `Encarregado de Carlos Lopes ${corrida}`, "a secretaria cria o cliente do encarregado no BOSS", js(r));
r = await secretaria.rpc("pagar", { p_aluno: carlos.id, p_cobrancas: [pc[1].id], p_forma: "transferencia" });
ok(!r.erro && r.d.cliente === `Encarregado de Carlos Lopes ${corrida}`, "a factura seguinte sai em nome do encarregado", js(r));

// --- bolsa de empresa
const diana = await novoAluno("Diana Bolsa");
r = await secretaria.rpc("clientes", { p_texto: "Sonangol" });
const sonangol = r.d?.[0];
r = await secretaria.rpc("clientes", { p_texto: "Consumidor" });
const consumidor = r.d?.[0];
ok(!!(await secretaria.rpc("matricula_bolsa", { p_matricula: diana.matricula.id, p_cliente: sonangol.id })).erro, "a secretaria não dá bolsas");
ok(!!(await dona.rpc("matricula_bolsa", { p_matricula: diana.matricula.id, p_cliente: consumidor.id })).erro, "a bolsa não é do Consumidor final");
r = await dona.rpc("matricula_bolsa", { p_matricula: diana.matricula.id, p_cliente: sonangol.id });
ok(!r.erro && r.d.matricula?.bolsa_client_id === sonangol.id, "a direcção dá a bolsa da Sonangol", js(r));
r = await secretaria.rpc("conta", { p_aluno: diana.id });
const pd = r.d.cobrancas.filter((c) => c.tipo === "propina");
const taxaDiana = r.d.cobrancas.find((c) => c.tipo === "matricula");
ok(pd.every((c) => c.bolsa === "Sonangol Distribuidora") && taxaDiana.bolsa === null && r.d.em_atraso === 0, "as propinas passam para a bolsa; a matrícula fica para a família", js(r.d));
r = await secretaria.rpc("pagar", { p_aluno: diana.id, p_cobrancas: [pd[0].id], p_forma: "numerario" });
ok(!!r.erro && /bolsa/.test(r.erro), "a propina da bolsa não se cobra ao encarregado", js(r));
r = await secretaria.rpc("bolsas");
const b = r.d?.find((x) => x.cliente_id === sonangol.id);
ok(!r.erro && b?.por_facturar >= 1, "a lista das bolsas mostra o que está por facturar à Sonangol", js(r));
r = await secretaria.rpc("bolsa_facturar", { p_cliente: sonangol.id });
ok(!r.erro && /^FT /.test(r.d?.numero ?? "") && r.d.bolsa === true && r.d.total === b.valor && r.d.linhas.some((l) => l.descricao.includes("Diana Bolsa")), "a secretaria factura à empresa numa FT a crédito, uma linha por aluno e mês", js(r));
r = await secretaria.rpc("bolsa_facturar", { p_cliente: sonangol.id });
ok(!!r.erro && /Não há propinas/.test(r.erro), "o que já foi facturado não se factura outra vez", js(r));
r = await secretaria.rpc("conta", { p_aluno: diana.id });
ok(r.d.cobrancas.find((c) => c.id === pd[0].id)?.estado === "facturada", "a propina fica facturada à empresa", js(r.d.cobrancas[1]));

// --- dívidas, dispensa e transferência
const eduardo = await novoAluno("Eduardo Devedor");
if (!dia1) {
  r = await secretaria.rpc("dividas", { p_turma: t1a.id });
  const d = r.d?.find((x) => x.aluno_id === eduardo.id);
  ok(!r.erro && d?.meses === 1 && d?.valor === 25000 && d?.turma === "1.ª A" && !!d?.telefone, "o Eduardo aparece nas dívidas com um mês em atraso", js(d));
  ok(!r.d.some((x) => x.aluno_id === diana.id), "a bolsa não conta como dívida da família");
}
r = await secretaria.rpc("conta", { p_aluno: eduardo.id });
const pe = r.d.cobrancas.filter((c) => c.tipo === "propina");
ok(!!(await secretaria.rpc("cobranca_dispensar", { p_cobranca: pe[0].id, p_motivo: "Cortesia" })).erro, "a secretaria não dispensa cobranças");
ok(!!(await dona.rpc("cobranca_dispensar", { p_cobranca: pe[0].id, p_motivo: "" })).erro, "a dispensa precisa de motivo");
r = await dona.rpc("cobranca_dispensar", { p_cobranca: pe[0].id, p_motivo: "Cortesia da direcção" });
ok(!r.erro && !r.d.cobrancas.some((c) => c.id === pe[0].id) && r.d.em_atraso === 0, "a direcção dispensa o mês; deixa de estar em dívida", js(r));
r = await dona.rpc("matricula_estado", { p_matricula: eduardo.matricula.id, p_estado: "transferida", p_motivo: "Mudou de escola" });
r = await secretaria.rpc("conta", { p_aluno: eduardo.id });
const mesSeguinte = new Date(agora.getFullYear(), agora.getMonth() + 1, 1).toISOString().slice(0, 7);
ok(!r.erro && !r.d.cobrancas.some((c) => c.tipo === "propina" && c.mes >= mesSeguinte) && r.d.cobrancas.some((c) => c.tipo === "matricula" && c.estado === "aberta"),
  "transferido: saem os meses seguintes, a taxa de matrícula fica em dívida", js(r.d.cobrancas));

// --- painel e fecho do dia
r = await secretaria.rpc("painel");
const din = r.d?.dinheiro;
ok(!r.erro && din.recebido >= esperado + totalCarlos && din.multicaixa >= totalCarlos - 10000 && din.bolsas_facturadas > 0, "o painel soma o dinheiro do dia por forma e as bolsas facturadas", js(r));
ok(r.d.propinas_do_mes.total >= 4 && r.d.turmas.some((t) => t.id === t1a.id && t.alunos >= 3), "o painel mostra as propinas do mês e os alunos por turma", js(r.d.propinas_do_mes));
r = await secretaria.rpc("pagamentos_do_dia");
ok(!r.erro && r.d.some((g) => g.id === pagBeatriz.id && g.aluno?.id === beatriz.id), "os pagamentos do dia incluem o da Beatriz", js(r));
r = await secretaria.rpc("fecho");
if (!r.d?.ja_fechado) {
  ok(!r.erro && r.d.dinheiro.recebido >= esperado && r.d.propinas_pagas >= 2 && r.d.matriculas_pagas >= 1, "o fecho do dia resume o dinheiro, as propinas e as matrículas pagas", js(r));
  r = await secretaria.rpc("fechar", { p_nota: "Caixa conferida" });
  ok(!r.erro && r.d.ja_fechado === true && r.d.nota === "Caixa conferida", "a secretaria fecha o dia", js(r));
}
ok(!!(await secretaria.rpc("fechar", {})).erro, "o mesmo dia não se fecha duas vezes");
const amanha = new Date(agora.getTime() + 86400000).toISOString().slice(0, 10);
ok(!!(await dona.rpc("fechar", { p_dia: amanha })).erro, "não se fecha um dia que ainda não chegou");
r = await dona.rpc("fechos");
ok(!r.erro && r.d.length >= 1, "a lista dos fechos tem o de hoje", js(r));

ok(!(await dona.rpc("definicoes_guardar", { p: { dia_limite: 10 } })).erro, "(prova) o dia limite volta ao dia 10");

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
