// Prova no navegador da chamada e das notas sem internet do BOSS Educação, com a base simulada (não toca em nenhuma base).
// Uso: npm run build && npx next start -p 3100; depois: node base-de-testes/sem-rede/provas_navegador.mjs <pasta-capturas>
import { chromium } from "playwright";
const BASE = "http://localhost:3100", SB = "https://zryznrmlesjlgufqykye.supabase.co";
const PASTA = process.argv[2] ?? "/tmp/provas-sem-rede/capturas";
const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Luanda" }));
const HOJE = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
const dia = (n) => new Date(Date.parse(HOJE + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
let passou = 0, falhou = 0;
const ok = (c, nome, extra = "") => { c ? passou++ : falhou++; console.log(`${c ? "✓" : "✗"} ${nome}${c ? "" : "  → " + extra}`); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ── a escola de exemplo (nomes inventados) ──
const PROF = "b2b682eb-048c-44e9-b1bd-11f9821f8595";
const ESCOLA = { id: "e5c01a00-0000-4000-8000-000000000001", nome: "Colégio Pequenos Génios", tipo: "colegio", largura_talao: 80, peso_continua: 40 };
const TURMA = "f6839026-c95c-47e8-a8e7-5596981b10ab", MAT = "625f68bc-9671-4704-9553-1313e1f7e558", POR = "efe0f5f3-59b1-4b0f-8da1-d818004195ae";
const TRI = { id: "faa77b43-26af-4d08-9997-a92c85d11263", numero: 1, inicio: dia(-60), fim: dia(30), fechado: false };
const NOMES = ["Ana Baptista", "Bruno Cassoma", "Carla Domingos", "Daniel Ekuikui", "Elsa Fernandes", "Filipe Gaspar", "Graça Hossi", "Hélder Inácio", "Isabel João", "José Kiala"];
const mat = (i) => `00000000-0000-4000-8000-0000000000${String(i + 10)}`;
const eu = { user_id: PROF, nome: "Paulo Professor", company_id: "0c0c0c0c-0000-4000-8000-000000000001", empresa: "Colégio Pequenos Génios", gere_empresa: false, activo: true, modulo: "activo", ja_configurado: true, demonstracao: false, bloqueio: null, papel: "professor", escola: ESCOLA, ano: { id: "a1", nome: "2026/2027", inicio: dia(-60), fim: dia(200) }, casa: null, casas: [], sem_casa: false, escola_da_empresa: true };
const turmas = [{ id: TURMA, nome: "A", designacao: "3.ª A", ano_id: "a1", classe_id: "c3", classe: "3.ª classe", turno: "manha", sala: "Sala 4", capacidade: 30, activo: true, director_id: PROF, director: "Paulo Professor", alunos: NOMES.length,
  professores: [{ disciplina_id: MAT, disciplina: "Matemática", professor_id: PROF, professor: "Paulo Professor" }, { disciplina_id: POR, disciplina: "Língua Portuguesa", professor_id: "outro", professor: "Patrícia Professora" }] }];
const anos = [{ id: "a1", nome: "2026/2027", inicio: dia(-60), fim: dia(200), actual: true, trimestres: [TRI] }];
const alunos = NOMES.map((nome, i) => ({ id: `al-${i}`, processo: 100 + i, nome, numero: i + 1, sexo: i % 2 ? "m" : "f" }));
const chamada = (d, disc) => ({ turma: "3.ª A", turma_id: TURMA, dia: d, disciplina: disc === MAT ? "Matemática" : null, trimestre: { id: TRI.id, numero: 1, fechado: false }, feita: false, feita_por: null, feita_em: null,
  alunos: NOMES.map((nome, i) => ({ matricula_id: mat(i), numero: i + 1, nome, estado: i === 9 ? "justificada" : "presente", nota: i === 9 ? "atestado médico" : null })) });
const pauta = () => ({ turma: "3.ª A", turma_id: TURMA, disciplina: "Matemática", disciplina_id: MAT, professor: "Paulo Professor", trimestre: TRI, peso_continua: 40, pode_lancar: true,
  alunos: NOMES.map((nome, i) => ({ matricula_id: mat(i), numero: i + 1, nome, continua: i < 3 ? 12 + i : null, prova: null, media: null, classificacao: null })) });

function jwt(sub) { const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"); return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.x`; }

async function contexto(browser, { escuro = false, largura = 390, notasAviso = false } = {}) {
  const estado = { semRede: false, chamadas: [], desconhecidas: new Set() };
  const ctx = await browser.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, deviceScaleFactor: 2, colorScheme: escuro ? "dark" : "light", locale: "pt-AO", timezoneId: "Africa/Luanda" });
  const user = { id: PROF, aud: "authenticated", role: "authenticated", email: "prof1@escola.teste", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const sessao = { access_token: jwt(PROF), refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await ctx.addInitScript(([s]) => { if (!localStorage.getItem("boss-educacao")) localStorage.setItem("boss-educacao", s); }, [JSON.stringify(sessao)]);
  await ctx.route(`${SB}/**`, async (route) => {
    if (estado.semRede) return route.abort("internetdisconnected");
    const url = new URL(route.request().url());
    const json = (d, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(d), headers: { "access-control-allow-origin": "*" } });
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (url.pathname === "/auth/v1/health") return json({ name: "GoTrue" });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/auth/v1/")) return json(sessao);
    const m = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (!m) return json(null);
    const fn = m[1]; let args = {}; try { args = JSON.parse(route.request().postData() || "{}"); } catch { /* */ }
    estado.chamadas.push({ fn, args });
    const envio = (accao, extra) => ({ envio: args.p_envio, accao, estado: "feito", mensagem: null, feita_em: args.p_feita_em, recebido_em: new Date().toISOString(), repetido: false, ...extra });
    switch (fn) {
      case "eu": return json(eu);
      case "turmas": return json(turmas);
      case "anos": return json(anos);
      case "alunos": return json(alunos);
      case "chamada": return json(chamada(args.p_dia, args.p_disciplina));
      case "pauta": return json(pauta());
      case "chamada_sem_rede": return json(envio("chamada", { chamada: { ...chamada(args.p_dia, args.p_disciplina), feita: true, feita_por: "Paulo Professor", feita_em: args.p_feita_em } }));
      case "notas_sem_rede": return json(notasAviso
        ? envio("notas", { estado: "ultrapassado", mensagem: "1 de 2 alunos foram mudados no BOSS depois de lançar neste aparelho: ficaram as notas mais recentes. As outras guardaram-se.", pauta: pauta() })
        : envio("notas", { pauta: pauta() }));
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
    if (n >= 8) return n;
    await espera(250);
  }
  return 0;
}
const foto = (page, nome) => page.screenshot({ path: `${PASTA}/${nome}.png`, fullPage: false });
const copias = (page) => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open("boss-sem-rede", 1);
  r.onsuccess = () => { const db = r.result; const t = db.transaction("copias").objectStore("copias"); const ks = t.getAllKeys(); const vs = t.getAll();
    vs.onsuccess = () => res(ks.result.map((k, i) => [String(k), vs.result[i]])); };
  r.onerror = () => res([]);
}));

const browser = await chromium.launch();
try {
  const P = await contexto(browser, { notasAviso: true });
  const p = await P.ctx.newPage();
  p.on("pageerror", (e) => console.log("  [erro na página]", e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(`${BASE}/turmas`);
  await p.getByText("3.ª A").first().waitFor({ timeout: 15000 });
  ok((await swPronto(p)) >= 8, "o service worker guardou as páginas e os ficheiros");
  for (let i = 0; i < 40 && !P.estado.chamadas.some((c) => c.fn === "pauta"); i++) await espera(250);
  await espera(800);
  const fns = new Set(P.estado.chamadas.map((c) => c.fn));
  ok(["turmas", "anos", "alunos", "chamada", "pauta"].every((f) => fns.has(f)), "ao entrar com internet, o professor fica com as cópias das suas turmas", [...fns].join(","));
  const cs = await copias(p);
  const ch = cs.find(([k]) => k.includes("|chamada:"));
  ok(ch && ch[1].dados.alunos.every((a) => a.nota === null), "a chamada guardada no aparelho não leva as notas das faltas", JSON.stringify(ch?.[1]?.dados?.alunos?.[9] ?? null));
  ok(!JSON.stringify(cs).match(/telefone|encarregado|email/), "nenhum contacto fica no aparelho");
  for (const c of ["/turma?t=" + TURMA, `/chamada?t=${TURMA}&d=${MAT}`, `/pauta?t=${TURMA}&d=${MAT}`]) { await p.goto(`${BASE}${c}`); await p.waitForLoadState("networkidle"); }

  await P.offline(true);
  await p.goto(`${BASE}/turmas`);
  await p.getByText("3.ª A").first().waitFor({ timeout: 15000 });
  ok(await p.getByText("Sem internet", { exact: true }).first().isVisible(), "sem internet: as turmas abrem da cópia, com a faixa");
  ok(await p.getByText(/a mostrar a cópia/).first().isVisible(), "diz de quando é a cópia");
  await foto(p, "e01-turmas-sem-internet");

  await p.getByRole("link", { name: "Chamada" }).first().click();
  await p.waitForURL(/\/chamada/);
  await p.getByText("Ana Baptista").waitFor({ timeout: 15000 });
  // professor sem disciplina escolhida: escolhe Matemática
  if (!p.url().includes("d=")) { await p.goto(`${BASE}/chamada?t=${TURMA}&d=${MAT}`); await p.getByText("Ana Baptista").waitFor({ timeout: 15000 }); }
  await p.getByRole("button", { name: /Bruno Cassoma/ }).click();
  await p.getByRole("button", { name: /Daniel Ekuikui/ }).click();
  await p.getByRole("button", { name: /Daniel Ekuikui/ }).click();
  await p.getByRole("button", { name: "Guardar a chamada" }).click();
  await p.getByText(/Guardada neste aparelho/).waitFor({ timeout: 8000 });
  ok(true, "sem internet: a chamada fica guardada no aparelho");
  await foto(p, "e02-chamada-guardada-no-aparelho");
  await p.reload();
  await p.getByText("Ana Baptista").waitFor({ timeout: 15000 });
  ok(await p.getByRole("button", { name: "Bruno Cassoma: Falta" }).isVisible() && await p.getByRole("button", { name: "Daniel Ekuikui: Atraso" }).isVisible(), "depois de recarregar sem internet, a chamada mostra o que se marcou");
  ok(await p.getByText(/guardada neste aparelho às .*por enviar/).isVisible(), "diz que está por enviar");

  await p.goto(`${BASE}/chamada?t=${TURMA}&d=${MAT}&dia=${dia(-1)}`);
  await p.getByText("Ana Baptista").waitFor({ timeout: 15000 }).catch(() => {});
  ok(await p.getByText("Ana Baptista").isVisible().catch(() => false) && await p.getByText(/ainda não foi feita/).isVisible().catch(() => false), "um dia que não ficou guardado abre com os alunos da turma");
  await foto(p, "e03-chamada-de-ontem-sem-copia");

  await p.goto(`${BASE}/pauta?t=${TURMA}&d=${MAT}`);
  await p.getByText("Ana Baptista").waitFor({ timeout: 15000 });
  const campos = p.locator("input[inputmode]");
  await campos.nth(2).fill("15,5");
  await campos.nth(6).fill("11");
  await p.getByRole("button", { name: "Guardar as notas" }).click();
  await p.getByText(/Guardadas neste aparelho/).waitFor({ timeout: 8000 });
  ok(true, "sem internet: as notas ficam guardadas no aparelho");
  await foto(p, "e04-notas-guardadas-no-aparelho");
  ok(!P.estado.chamadas.some((c) => c.fn.endsWith("_sem_rede")), "nada foi enviado enquanto não havia internet");

  await P.offline(false);
  for (let i = 0; i < 100 && P.estado.chamadas.filter((c) => c.fn.endsWith("_sem_rede")).length < 2; i++) await espera(400);
  const envios = P.estado.chamadas.filter((c) => c.fn.endsWith("_sem_rede"));
  ok(envios.filter((c) => c.fn === "chamada_sem_rede").length === 1 && envios.filter((c) => c.fn === "notas_sem_rede").length === 1, "ao voltar a internet, a chamada e as notas seguem uma vez cada", envios.map((c) => c.fn).join(","));
  const ec = envios.find((c) => c.fn === "chamada_sem_rede")?.args ?? {};
  ok(ec.p_envio && ec.p_feita_em && ec.p_aparelho && ec.p_disciplina === MAT && JSON.stringify(ec.p_marcados).includes("falta") && JSON.stringify(ec.p_marcados).includes("atraso"), "a chamada leva o número do envio, a hora, o aparelho e as marcas", JSON.stringify(ec).slice(0, 300));
  ok(!JSON.stringify(ec.p_marcados).includes("atestado"), "a nota da falta justificada não sai do aparelho (a base mantém a sua)");
  await p.getByText(/precisa da sua atenção/).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await p.getByText(/precisa da sua atenção/).first().isVisible().catch(() => false), "a faixa avisa das notas que não ficaram como se lançaram");
  await p.getByRole("button", { name: /precisa da sua atenção/ }).click().catch(() => {});
  await espera(400);
  await foto(p, "e05-aviso-notas-ao-voltar");

  // sair da conta apaga as cópias
  await p.goto(`${BASE}/turmas`); await p.getByText("3.ª A").first().waitFor();
  await p.getByRole("button", { name: "Sair da conta" }).click();
  await p.waitForURL(/entrar/, { timeout: 10000 }).catch(() => {});
  await espera(800);
  const depois = await copias(p);
  ok(!depois.some(([k]) => k.includes(PROF)), "ao sair da conta, as cópias saem do aparelho", depois.map(([k]) => k).join(","));
  await P.ctx.close();

  // escuro e computador
  for (const [nome, opc, caminho] of [["e06-chamada-escuro", { escuro: true }, `/chamada?t=${TURMA}&d=${MAT}`], ["e07-pauta-computador", { largura: 1280 }, `/pauta?t=${TURMA}&d=${MAT}`]]) {
    const X = await contexto(browser, opc); const x = await X.ctx.newPage();
    await x.goto(`${BASE}/turmas`); await x.waitForLoadState("networkidle"); await swPronto(x);
    await x.goto(`${BASE}${caminho}`); await x.waitForLoadState("networkidle");
    await X.offline(true); await x.reload(); await x.getByText(/Sem internet/).first().waitFor({ timeout: 15000 }).catch(() => {});
    await espera(800); await foto(x, nome); await X.ctx.close();
  }
  console.log("RPC sem simulação:", [...P.estado.desconhecidas].join(", ") || "nenhuma");
} finally {
  await browser.close();
  console.log(`\n${passou} passaram, ${falhou} falharam`);
}
