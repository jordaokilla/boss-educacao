// Prova no navegador das facturas sem internet do BOSS Educação (receber propinas sem ligação), com a base simulada:
// não toca em nenhuma base. Uso: npm run build && npx next start -p 3100; depois:
//   node base-de-testes/contingencia/provas_navegador.mjs <pasta-capturas>
import { createHash } from "node:crypto";
import { chromium } from "playwright";
const BASE = "http://localhost:3100", SB = "https://zryznrmlesjlgufqykye.supabase.co";
const PASTA = process.argv[2] ?? "/tmp/provas-contingencia/capturas";
const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Luanda" }));
const HOJE = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
const mesDe = (n) => { const d = new Date(Date.UTC(agora.getFullYear(), agora.getMonth() + n, 1)); return d.toISOString().slice(0, 10); };
const NOME_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const nomeMes = (m) => `${NOME_MES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
let passou = 0, falhou = 0;
const ok = (c, nome, extra = "") => { c ? passou++ : falhou++; console.log(`${c ? "✓" : "✗"} ${nome}${c ? "" : "  → " + extra}`); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ── a escola de exemplo (nomes inventados) ──
const SEC = "5ec0a000-0000-4000-8000-000000000001", DIR = "d1ec0000-0000-4000-8000-000000000001";
const EMPRESA = "0c0c0c0c-0000-4000-8000-000000000001";
const ESCOLA = { id: "e5c01a00-0000-4000-8000-000000000001", nome: "Colégio Pequenos Génios", tipo: "colegio", largura_talao: 80, peso_continua: 40 };
const euDe = (id, papel, nome) => ({ user_id: id, nome, company_id: EMPRESA, empresa: "Colégio Pequenos Génios", gere_empresa: papel === "direccao", activo: true, modulo: "activo", ja_configurado: true, demonstracao: false, bloqueio: null, papel, escola: ESCOLA, ano: { id: "a1", nome: "2026/2027", inicio: "2026-09-01", fim: "2027-07-15" }, casa: null, casas: [], sem_casa: false, escola_da_empresa: true });
const ALUNOS = { "a1000000-0000-4000-8000-000000000001": { nome: "Juliana Mendes", processo: 101, turma: "3.ª A", cliente: { id: "c1000000-0000-4000-8000-000000000001", nome: "Grace Mendes", nif: "004567890LA042" }, encarregado: "Grace Mendes" },
  "a1000000-0000-4000-8000-000000000002": { nome: "Rafael Domingos", processo: 102, turma: "4.ª B", cliente: null, encarregado: "Pedro Domingos" } };
const MAT = { "a1000000-0000-4000-8000-000000000001": "m1000000-0000-4000-8000-000000000001", "a1000000-0000-4000-8000-000000000002": "m1000000-0000-4000-8000-000000000002" };
const cobrancas = [];
for (const [aluno, a] of Object.entries(ALUNOS)) {
  for (const n of [-2, -1, 0, 1]) {
    const mes = mesDe(n);
    cobrancas.push({ id: `${aluno.slice(0, 8)}-c000-4000-8000-00000000000${n + 3}`, aluno_id: aluno, matricula_id: MAT[aluno], tipo: "propina", mes, descricao: `Propina de ${nomeMes(mes)} · ${a.turma}`,
      produto: "b1000000-0000-4000-8000-000000000001", preco: 25000, taxa: 0, isencao: "M11", valor: 25000, vencimento: mes.slice(0, 8) + "10" });
  }
}
const SERIE = { id: "5e1e0000-0000-4000-8000-000000000001", ano: agora.getFullYear(), series_code: `BOSS-CT1-${String(agora.getFullYear()).slice(2)}`, agt_series_code: "FRCT1A26", ultimo_numero: 0, ultimo_hash: null };
const SERIE_SEM_AGT = { ...SERIE, id: "5e1e0000-0000-4000-8000-000000000002", series_code: `ESC-CT1-${String(agora.getFullYear()).slice(2)}`, agt_series_code: null, sem_agt: true };
const preparar = (semAgt = false) => ({
  ligada: true, motivo: null, dia: HOJE, limite_dias: 60, aviso_horas: 48, series: [semAgt ? SERIE_SEM_AGT : SERIE], agt: !semAgt, regime_sem_iva: null,
  cliente: { id: "f9000000-0000-4000-8000-000000000001", name: "Consumidor final", nif: "999999999" },
  company: { name: "Colégio Pequenos Génios, Lda", nif: "5417037921", address: "Rua da Missão, Luanda", phone: null, email: null },
  settings: { invoice_footer: null }, establishment: null,
  escola: { nome: ESCOLA.nome, multa_percent: 10, largura_talao: 80 },
  cobrancas, alunos: Object.fromEntries(Object.entries(ALUNOS).map(([id, a]) => [id, { id, ...a }])),
  produtos: [{ id: "b2000000-0000-4000-8000-000000000001", nome: "Uniforme de verão", preco: 7500, taxa: 14, isencao: null }, { id: "b2000000-0000-4000-8000-000000000002", nome: "Caderno de actividades", preco: 2000, taxa: 0, isencao: "M11" }],
  clientes: [{ id: "c2000000-0000-4000-8000-000000000001", nome: "Empresa Kianda, Lda", nif: "5000123456" }],
});

function jwt(sub) { const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"); return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.x`; }

async function contexto(browser, { escuro = false, largura = 390, quem = "secretaria", resposta = null, semAgt = false } = {}) {
  const id = quem === "direccao" ? DIR : SEC;
  const eu = euDe(id, quem, quem === "direccao" ? "Diana Direcção" : "Sara Secretaria");
  const estado = { semRede: false, chamadas: [], desconhecidas: new Set() };
  const ctx = await browser.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, deviceScaleFactor: 2, colorScheme: escuro ? "dark" : "light", locale: "pt-AO", timezoneId: "Africa/Luanda" });
  const user = { id, aud: "authenticated", role: "authenticated", email: `${quem}@escola.teste`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const sessao = { access_token: jwt(id), refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await ctx.addInitScript(([s]) => {
    if (!localStorage.getItem("boss-educacao")) localStorage.setItem("boss-educacao", s);
    window.__impressoes = 0;
    window.print = () => { window.__impressoes++; };
    window.open = () => { window.__impressoes++; return null; };
    window.__taloes = [];
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.tagName === "IFRAME" && n.srcdoc) { window.__impressoes++; window.__taloes.push(n.srcdoc); } })
      .observe(document, { childList: true, subtree: true });
  }, [JSON.stringify(sessao)]);
  await ctx.route(`${SB}/**`, async (route) => {
    if (estado.semRede) return route.abort("internetdisconnected");
    const url = new URL(route.request().url());
    const json = (d, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(d), headers: { "access-control-allow-origin": "*" } });
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (url.pathname === "/auth/v1/health") return json({ name: "GoTrue" });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/auth/v1/")) return json(sessao);
    let args = {}; try { args = JSON.parse(route.request().postData() || "{}"); } catch { /* */ }
    if (url.pathname === "/functions/v1/contingencia-serie") { estado.chamadas.push({ fn: "contingencia-serie", args }); return json({ preparar: preparar(semAgt) }); }
    const m = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (!m) return json(null);
    const fn = m[1];
    estado.chamadas.push({ fn, args });
    switch (fn) {
      case "eu": return json(eu);
      case "turmas": case "anos": case "alunos": return json([]);
      case "painel": return json({ dia: HOJE, hoje: HOJE, mes: mesDe(0), mes_nome: "Dezembro", ano: "2026/2027", dinheiro: { numerario: 0, multicaixa: 0, transferencia: 0, recebido: 0, pagamentos: 0, multas: 0, bolsas_facturadas: 0 }, alunos: 2, em_divida: { alunos: 2, valor: 100000 }, propinas_do_mes: { total: 2, pagas: 0, por_pagar: 2, valor_por_pagar: 50000, vencimento: mesDe(0).slice(0, 8) + "10" }, turmas: [], fecho: null });
      case "pagar_contingencia": estado.serieEnviada = args.p_serie; if (resposta?.(args)?.erro) return json({ code: "P0001", message: resposta(args).erro, details: null, hint: null }, 400);
        return json(resposta ? resposta(args) : { estado: "feito", mensagem: null, numero: `FR ${SERIE.series_code}/${args.p_numero}`, invoice_id: "1e000000-0000-4000-8000-000000000001", pagamento_id: "9a000000-0000-4000-8000-000000000001", repetida: false });
      case "contingencia_periodo": return json({ ok: true });
      default: estado.desconhecidas.add(fn); return json(null);
    }
  });
  const offline = async (sim) => { estado.semRede = sim; await ctx.setOffline(sim); };
  return { ctx, estado, offline };
}

async function swPronto(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  for (let i = 0; i < 40; i++) {
    const n = await page.evaluate(async () => { let t = 0; for (const k of await caches.keys()) t += (await (await caches.open(k)).keys()).length; return t; });
    if (n >= 10) return n;
    await espera(250);
  }
  return 0;
}
const foto = (page, nome, inteira = false) => page.screenshot({ path: `${PASTA}/${nome}.png`, fullPage: inteira });
const fila = (page) => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open("boss-sem-rede", 1);
  r.onsuccess = () => { const db = r.result; const t = db.transaction("fila").objectStore("fila"); const ks = t.getAllKeys(); const vs = t.getAll();
    vs.onsuccess = () => res(ks.result.map((k, i) => [String(k), vs.result[i]])); };
  r.onerror = () => res([]);
}));
const facturas = async (page) => (await fila(page)).filter(([k]) => k.startsWith("contingencia:educacao:") && !k.endsWith("|estado") && k.includes("|")).map(([, v]) => v).filter((v) => v && v.full_number);

async function prepararComRede(P, p) {
  await p.goto(`${BASE}/hoje`);
  await p.getByRole("heading", { name: "Hoje" }).waitFor({ timeout: 15000 });
  for (let i = 0; i < 40 && !P.estado.chamadas.some((c) => c.fn === "contingencia-serie"); i++) await espera(250);
  await espera(800);
  return swPronto(p);
}

const browser = await chromium.launch();
try {
  // ── 1. secretaria, telemóvel, claro ──
  const P = await contexto(browser);
  const p = await P.ctx.newPage();
  p.on("pageerror", (e) => console.log("  [erro na página]", e.message));
  p.on("dialog", (d) => d.accept());
  ok((await prepararComRede(P, p)) >= 10, "o service worker guardou as páginas (com Alunos e a ficha do aluno)");
  const pedido = P.estado.chamadas.find((c) => c.fn === "contingencia-serie");
  ok(pedido?.args?.aplicacao === "educacao" && /^[0-9a-f-]{36}$/.test(pedido.args.aparelho), "com internet, o aparelho pede a sua série de contingência", JSON.stringify(pedido?.args));
  await p.goto(`${BASE}/alunos`);
  await p.waitForLoadState("networkidle");

  await P.offline(true);
  await p.goto(`${BASE}/alunos`);
  await p.getByText("Juliana Mendes").waitFor({ timeout: 15000 });
  ok(await p.getByText(/2 alunos com propinas por pagar/).isVisible(), "sem internet: Alunos mostra quem tem propinas por pagar, da cópia");
  ok(await p.getByText(/em atraso/).first().isVisible(), "mostra o valor em atraso");
  await foto(p, "c01-alunos-sem-internet");
  await p.getByPlaceholder("Nome, n.º de processo ou turma").fill("4.ª B");
  ok(await p.getByText("Rafael Domingos").isVisible() && !(await p.getByText("Juliana Mendes").isVisible()), "a procura filtra pela turma");
  await p.getByPlaceholder("Nome, n.º de processo ou turma").fill("");

  await p.getByRole("button", { name: /Juliana Mendes/ }).click();
  await p.getByText("O que vai pagar").waitFor({ timeout: 8000 });
  const caixas = p.getByRole("dialog").locator('input[type="checkbox"]');
  const marcadas = await caixas.evaluateAll((l) => l.map((x) => x.checked));
  ok(marcadas[0] && marcadas[1] && marcadas[2] && !marcadas[3], "vêm marcadas as propinas vencidas (até à deste mês, vencida a dia 10)", JSON.stringify(marcadas));
  ok(await p.getByText(/multa 2\s?500/).first().isVisible(), "a multa de 10 % aparece ao lado das propinas vencidas");
  ok(!(await p.getByText("Dispensar a multa").isVisible()), "a secretaria não dispensa a multa");
  await caixas.nth(0).click();
  const depois = await caixas.evaluateAll((l) => l.map((x) => x.checked));
  ok(!depois[0] && !depois[1], "desmarcar um mês desmarca os seguintes (as propinas pagam-se pela ordem)", JSON.stringify(depois));
  for (const i of [0, 1, 2]) await caixas.nth(i).click();
  await p.getByRole("button", { name: "Juntar artigo" }).click();
  await p.getByRole("button", { name: /Uniforme de verão/ }).click();
  await p.getByLabel("Quantidade de Uniforme de verão").fill("2");
  // 3 propinas de 25 000 + 3 multas de 2 500 + 2 uniformes de 7 500 + 14 % = 82 500 + 17 100 = 99 600
  const totalTexto = await p.getByRole("dialog").getByText(/^Total$/).locator("..").innerText();
  ok(/99\s?600/.test(totalTexto.replace(/\u00a0|\u202f/g, " ")), "total certo: propinas, multas e artigos com IVA", totalTexto);
  ok(await p.getByRole("dialog").getByText("Grace Mendes").first().isVisible(), "a factura vai por omissão em nome do encarregado, com NIF");
  await p.getByRole("button", { name: /Pagou parte em numerário/ }).click();
  await p.getByLabel("Valor da primeira parte").fill("50000");
  await foto(p, "c02-receber-sem-internet");
  await p.getByRole("button", { name: /^Receber 99/ }).click();
  await p.getByText(/Recebido 99/).waitFor({ timeout: 8000 });
  ok(await p.getByText(`FR ${SERIE.series_code}/1`).first().isVisible(), "emite a FR com o número da série deste aparelho");
  ok(await p.getByText("Emitido em contingência, pendente de autorização.").first().isVisible(), "com a menção de contingência");
  await espera(800);
  const taloes = await p.evaluate(() => window.__taloes);
  ok(taloes.length >= 1 && taloes[0].includes("contingência") && taloes[0].includes("FRCT1A26/1") && taloes[0].includes("Grace Mendes"), "o talão sai logo para a impressora, com a menção, o número e o cliente", String(taloes.length));
  const f1 = (await facturas(p))[0];
  const esperado = createHash("sha256").update(`${HOJE};FR ${SERIE.series_code}/1;99600.00;0`).digest("hex");
  ok(f1 && f1.hash === esperado && f1.estado === "por_enviar", "a factura fica guardada no aparelho, por enviar, com o hash encadeado", JSON.stringify({ hash: f1?.hash, estado: f1?.estado }));
  await foto(p, "c03-recebido-sem-internet");
  await p.getByRole("button", { name: "Fechar" }).last().click();

  // segunda: Rafael, cliente novo com nome e NIF
  await p.getByRole("button", { name: /Rafael Domingos/ }).click();
  await p.getByText("O que vai pagar").waitFor({ timeout: 8000 });
  ok(await p.getByText("Consumidor final").first().isVisible(), "sem cliente do encarregado, a factura vai para Consumidor final");
  await p.getByRole("button", { name: "Mudar", exact: true }).click();
  ok((await p.getByLabel("Nome do cliente").inputValue()) === "Pedro Domingos", "propõe o nome do encarregado");
  await p.getByLabel("NIF do cliente").fill("123");
  await p.getByRole("button", { name: "Usar" }).click();
  ok(await p.getByRole("alert").first().isVisible(), "NIF inválido é recusado logo no aparelho");
  await p.getByLabel("NIF do cliente").fill("004111222LA033");
  await p.getByRole("button", { name: "Usar" }).click();
  ok(await p.getByText("NIF 004111222LA033").isVisible(), "aceita nome e NIF escritos sem internet");
  await p.getByRole("button", { name: /^Receber / }).click();
  await p.getByText(/Recebido /).waitFor({ timeout: 8000 });
  ok(await p.getByText(`FR ${SERIE.series_code}/2`).first().isVisible(), "a seguinte leva o número seguinte");
  await p.getByRole("button", { name: "Fechar" }).last().click();
  await p.reload();
  await p.getByText("Facturas emitidas sem internet neste aparelho").waitFor({ timeout: 15000 });
  ok(await p.getByText(/2 ainda não chegaram/).isVisible(), "a lista das facturas por enviar sobrevive a recarregar a página");
  await foto(p, "c04-facturas-por-enviar");

  // ficha do aluno sem internet
  await p.goto(`${BASE}/aluno?a=a1000000-0000-4000-8000-000000000001`);
  await p.getByRole("heading", { name: "Juliana Mendes" }).waitFor({ timeout: 15000 });
  ok(await p.getByRole("button", { name: "Receber" }).isVisible(), "a ficha do aluno abre sem internet só com o que se recebe");
  await foto(p, "c05-ficha-do-aluno-sem-internet");

  // volta a ligação
  await P.offline(false);
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let i = 0; i < 60 && P.estado.chamadas.filter((c) => c.fn === "pagar_contingencia").length < 2; i++) await espera(500);
  const envios = P.estado.chamadas.filter((c) => c.fn === "pagar_contingencia");
  ok(envios.length === 2 && envios[0].args.p_numero === 1 && envios[1].args.p_numero === 2, "com a ligação, as facturas seguem por ordem", envios.map((e) => e.args.p_numero).join(","));
  const a1 = envios[0]?.args ?? {};
  ok(a1.p_total === 99600 && a1.p_hash === esperado && a1.p_linhas?.length === 7 && a1.p_linhas.filter((l) => l.multa_de).length === 3, "a 1.ª leva total, hash e as 7 linhas (3 multas)", JSON.stringify({ t: a1.p_total, n: a1.p_linhas?.length }));
  ok(JSON.stringify(a1.p_pagamentos) === JSON.stringify([{ forma: "numerario", valor: 50000 }, { forma: "multicaixa", valor: 49600 }]), "com as duas partes do pagamento", JSON.stringify(a1.p_pagamentos));
  ok(envios[1]?.args?.p_cliente?.nif === "004111222LA033" && envios[1].args.p_cliente.encarregado === true, "a 2.ª leva o cliente novo, marcado como o encarregado", JSON.stringify(envios[1]?.args?.p_cliente));
  ok(P.estado.chamadas.some((c) => c.fn === "contingencia_periodo"), "regista o período de contingência");
  await espera(800);
  const restantes = await facturas(p);
  ok(restantes.every((f) => f.estado === "feito" && f.dados === null), "depois de chegarem, os dados saem do aparelho", JSON.stringify(restantes.map((f) => [f.estado, !!f.dados])));
  ok(P.estado.desconhecidas.size === 0, "nenhuma função desconhecida chamada", [...P.estado.desconhecidas].join(","));
  await P.ctx.close();

  // ── 2. direcção, computador, escuro: dispensar a multa; recusa do BOSS ──
  const D = await contexto(browser, { escuro: true, largura: 1280, quem: "direccao", resposta: () => ({ erro: "Uma das linhas da factura não é válida." }) });
  const d = await D.ctx.newPage();
  d.on("pageerror", (e) => console.log("  [erro na página]", e.message));
  d.on("dialog", (x) => x.accept());
  await prepararComRede(D, d);
  await D.offline(true);
  await d.goto(`${BASE}/alunos`);
  await d.getByRole("button", { name: /Juliana Mendes/ }).click();
  await d.getByText("Dispensar a multa").waitFor({ timeout: 8000 });
  ok(true, "a direcção pode dispensar a multa");
  await d.getByText("Dispensar a multa").click();
  const totalD = await d.getByRole("dialog").getByText(/^Total$/).locator("..").innerText();
  ok(/75\s?000/.test(totalD.replace(/\u00a0|\u202f/g, " ")), "sem multa, o total é só das propinas", totalD);
  await foto(d, "c06-receber-direccao-escuro");
  await d.getByRole("button", { name: /^Receber 75/ }).click();
  await d.getByText(/Recebido 75/).waitFor({ timeout: 8000 });
  await foto(d, "c07-recebido-direccao-escuro");
  await d.getByRole("button", { name: "Fechar" }).last().click();
  await D.offline(false);
  await d.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let i = 0; i < 60 && !(await facturas(d)).some((f) => f.estado === "recusado"); i++) await espera(500);
  await d.goto(`${BASE}/hoje`);
  await d.getByText("Recusada").waitFor({ timeout: 15000 }).catch(() => {});
  ok(await d.getByText("Recusada").isVisible().catch(() => false), "uma factura recusada aparece em Hoje, com o motivo");
  ok((await facturas(d)).some((f) => f.estado === "recusado" && f.dados), "a recusada fica no aparelho com os dados (para voltar a seguir)");
  await foto(d, "c08-hoje-factura-recusada-escuro");
  await D.ctx.close();

  // ── 2b. escola sem a AGT ligada: emite na mesma, sem menção de contingência nem envio à AGT ──
  const S = await contexto(browser, { semAgt: true });
  const sp = await S.ctx.newPage();
  sp.on("pageerror", (e) => console.log("  [erro na página]", e.message));
  sp.on("dialog", (x) => x.accept());
  await prepararComRede(S, sp);
  await S.offline(true);
  await sp.goto(`${BASE}/alunos`);
  await sp.getByRole("button", { name: /Juliana Mendes/ }).click();
  await sp.getByText("O que vai pagar").waitFor({ timeout: 8000 });
  ok(await sp.getByRole("button", { name: /^Receber 82/ }).isEnabled(), "sem AGT: o aparelho pode receber sem internet");
  ok(!(await sp.getByRole("dialog").getByText(/menção/).isVisible()), "sem AGT: não fala da menção de contingência");
  await sp.getByRole("button", { name: /^Receber 82/ }).click();
  await sp.getByText(/Recebido 82/).waitFor({ timeout: 8000 });
  ok(await sp.getByText(`FR ${SERIE_SEM_AGT.series_code}/1`).first().isVisible() && !(await sp.getByText("Emitido em contingência, pendente de autorização.").isVisible()), "sem AGT: FR da série do BOSS, sem a menção");
  await espera(800);
  const tS = await sp.evaluate(() => window.__taloes);
  ok(tS.length >= 1 && tS[0].includes(`FR ${SERIE_SEM_AGT.series_code}/1`) && !tS[0].includes("contingência"), "sem AGT: o talão leva o número do BOSS e não leva a menção", String(tS.length));
  await foto(sp, "c11-recebido-sem-agt");
  await sp.getByRole("button", { name: "Fechar" }).last().click();
  await S.offline(false);
  await sp.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let i = 0; i < 60 && !S.estado.serieEnviada; i++) await espera(500);
  ok(S.estado.serieEnviada === SERIE_SEM_AGT.id, "sem AGT: a factura chega ao BOSS quando a ligação volta");
  await S.ctx.close();

  // ── 3. telemóvel escuro e computador claro (só capturas) ──
  for (const [escuro, largura, nome] of [[true, 390, "c09-alunos-sem-internet-escuro"], [false, 1280, "c10-alunos-sem-internet-computador"]]) {
    const X = await contexto(browser, { escuro, largura });
    const x = await X.ctx.newPage();
    await prepararComRede(X, x);
    await X.offline(true);
    await x.goto(`${BASE}/alunos`);
    await x.getByText("Juliana Mendes").waitFor({ timeout: 15000 });
    await x.getByRole("button", { name: /Juliana Mendes/ }).click();
    await x.getByText("O que vai pagar").waitFor({ timeout: 8000 });
    await foto(x, nome);
    await X.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
