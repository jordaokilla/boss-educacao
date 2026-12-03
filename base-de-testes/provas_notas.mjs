// Provas das presenças e notas do BOSS Educação (chamada, faltas e justificação, notas de 0 a 20, pautas, fecho do
// trimestre e boletim), feitas pela API como a aplicação.
// Uso: URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas_notas.mjs
// Corre contra a base de testes depois de provas_base.mjs. Pode repetir-se. Nunca contra a base do BOSS.
// As provas da chamada de hoje precisam de que hoje esteja num trimestre do ano 2026/2027; fora disso não se aplicam.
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
const prof2 = cliente(await entrar("prof2@escola.teste"));
const corrida = String(Date.now()).slice(-6);
const iso = (d) => d.toISOString().slice(0, 10);
const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Luanda" }));
const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
const diasAtras = (n) => iso(new Date(Date.parse(hoje) - n * 86400000));
let r;

// --- preparação
r = await dona.rpc("anos");
const ano = r.d?.find((a) => a.nome === "2026/2027");
const triHoje = ano?.trimestres?.find((t) => t.inicio <= hoje && hoje <= t.fim);
const tri3 = ano?.trimestres?.find((t) => t.numero === 3);
r = await dona.rpc("disciplinas");
const disc = Object.fromEntries((r.d ?? []).map((d) => [d.nome, d.id]));
r = await dona.rpc("classes");
const c1 = r.d?.find((c) => c.nome === "1.ª classe");
r = await dona.rpc("turmas");
const t1a = r.d?.find((t) => t.classe_id === c1?.id && t.nome === "A");
const t1b = r.d?.find((t) => t.classe_id === c1?.id && t.nome === "B");
ok(!!ano && !!tri3 && !!t1a && !!t1b && t1a.director_id === prof1.id, "a escola tem o ano, as turmas e o director da 1.ª A", js({ ano, t1a }));
// a professora 2 passa a dar Estudo do Meio na 1.ª A (sem ser directora dessa turma)
ok(!(await dona.rpc("turma_professor", { p_turma: t1a.id, p_disciplina: disc["Estudo do Meio"], p_professor: prof2.id })).erro, "a professora 2 dá Estudo do Meio na 1.ª A");

async function novo(nome) {
  const a = await secretaria.rpc("aluno_guardar", { p: { nome: `${nome} ${corrida}`, encarregado: { nome: `Pai de ${nome}`, telefone: `9250${corrida}` } } });
  const m = await secretaria.rpc("matricular", { p_aluno: a.d.id, p_turma: t1a.id });
  return { id: a.d.id, matricula: m.d.matricula.id };
}
const rui = await novo("Rui Notas"), sara = await novo("Sara Notas");

// --- a chamada
if (triHoje) {
  r = await prof1.rpc("chamada", { p_turma: t1a.id });
  ok(!r.erro && r.d.alunos.find((a) => a.matricula_id === rui.matricula)?.estado === "presente" && r.d.trimestre?.numero === triHoje.numero,
    "o professor abre a chamada de hoje: quem não está marcado está presente", js(r));
  ok(!!(await prof2.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: disc["Matemática"], p_marcados: [] })).erro,
    "a professora 2 não faz a chamada de uma disciplina que não dá");
  r = await prof1.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: null, p_marcados: [{ matricula_id: rui.matricula, estado: "falta" }] });
  ok(!r.erro && r.d.feita === true && r.d.alunos.find((a) => a.matricula_id === rui.matricula)?.estado === "falta"
     && r.d.alunos.find((a) => a.matricula_id === sara.matricula)?.estado === "presente", "o professor marca a falta do Rui; a Sara fica presente", js(r));
  ok(!!(await prof1.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: null, p_marcados: [{ matricula_id: rui.matricula, estado: "doente" }] })).erro,
    "uma marca inválida é recusada");
  ok(!!(await prof1.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: null, p_marcados: [{ matricula_id: t1a.id, estado: "falta" }] })).erro,
    "um aluno que não é da turma é recusado");
  // a professora 2 faz a chamada de Estudo do Meio; a falta justificada pela secretaria não volta atrás
  r = await prof2.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: disc["Estudo do Meio"], p_marcados: [{ matricula_id: rui.matricula, estado: "falta" }] });
  const chamadaEM = r.d;
  ok(!r.erro && r.d.disciplina === "Estudo do Meio", "a professora 2 faz a chamada da sua disciplina", js(r));
  ok(!!(await prof2.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: disc["Estudo do Meio"], p_marcados: [{ matricula_id: sara.matricula, estado: "justificada" }] })).erro,
    "quem não é director de turma não justifica faltas na chamada");
  r = await secretaria.rpc("faltas", { p_aluno: rui.id });
  const faltaEM = r.d?.lista?.find((f) => f.disciplina === "Estudo do Meio" && f.dia === hoje);
  ok(!r.erro && r.d.total.faltas >= 2 && !!faltaEM, "a secretaria vê as faltas do Rui", js(r));
  ok(!!(await prof2.rpc("falta_justificar", { p_chamada: faltaEM.chamada_id, p_matricula: rui.matricula, p_motivo: "Doente" })).erro, "a professora 2 não justifica faltas");
  ok(!!(await secretaria.rpc("falta_justificar", { p_chamada: faltaEM.chamada_id, p_matricula: rui.matricula, p_motivo: "" })).erro, "a justificação precisa de motivo");
  r = await secretaria.rpc("falta_justificar", { p_chamada: faltaEM.chamada_id, p_matricula: rui.matricula, p_motivo: "Atestado médico" });
  ok(!r.erro && r.d.lista.find((f) => f.chamada_id === faltaEM.chamada_id)?.estado === "justificada", "a secretaria justifica a falta com o atestado", js(r));
  r = await prof2.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: disc["Estudo do Meio"], p_marcados: [] });
  ok(!r.erro && r.d.alunos.find((a) => a.matricula_id === rui.matricula)?.estado === "justificada", "o professor volta a guardar a chamada e a falta continua justificada", js(r));
  ok(!!(await secretaria.rpc("falta_justificar", { p_chamada: faltaEM.chamada_id, p_matricula: rui.matricula, p_motivo: "De novo" })).erro, "não se justifica o que já está justificado");
}
ok(!!(await prof1.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: diasAtras(10), p_disciplina: null, p_marcados: [] })).erro, "o professor não faz a chamada de há 10 dias");
const haDez = diasAtras(10);
if (ano.trimestres.some((t) => t.inicio <= haDez && haDez <= t.fim)) {
  r = await secretaria.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: haDez, p_disciplina: null, p_marcados: [{ matricula_id: rui.matricula, estado: "atraso" }] });
  ok(!r.erro && r.d.alunos.find((a) => a.matricula_id === rui.matricula)?.estado === "atraso", "a secretaria regista um atraso de há 10 dias", js(r));
}
ok(!!(await secretaria.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: iso(new Date(Date.parse(hoje) + 86400000)), p_disciplina: null, p_marcados: [] })).erro, "não se faz a chamada de amanhã");
r = await secretaria.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: "2026-08-15", p_disciplina: null, p_marcados: [] });
ok(!!r.erro && /trimestre/.test(r.erro), "um dia fora dos trimestres é recusado", js(r));
ok(!!(await prof2.rpc("chamada", { p_turma: "00000000-0000-0000-0000-000000000000" })).erro, "uma turma que não existe é recusada");

// --- as notas
r = await prof1.rpc("pauta", { p_turma: t1a.id, p_disciplina: disc["Língua Portuguesa"], p_trimestre: tri3.id });
ok(!r.erro && r.d.pode_lancar === true && Number(r.d.peso_continua) === 40 && r.d.alunos.some((a) => a.matricula_id === rui.matricula),
  "o professor abre a pauta de Português (peso 40/60)", js(r));
ok(!!(await prof2.rpc("pauta", { p_turma: t1a.id, p_disciplina: disc["Língua Portuguesa"], p_trimestre: tri3.id })).erro, "a professora 2 não vê as notas de Português");
r = await secretaria.rpc("pauta", { p_turma: t1a.id, p_disciplina: disc["Língua Portuguesa"], p_trimestre: tri3.id });
ok(!r.erro && r.d.pode_lancar === false, "a secretaria vê a pauta mas não lança", js(r));
const lancar = (quem, notas, d = "Língua Portuguesa", tri = tri3.id) => quem.rpc("notas_guardar", { p_turma: t1a.id, p_disciplina: disc[d], p_trimestre: tri, p_notas: notas });
ok(!!(await lancar(secretaria, [{ matricula_id: rui.matricula, continua: 12, prova: 8 }])).erro, "a secretaria não lança notas");
ok(!!(await lancar(prof2, [{ matricula_id: rui.matricula, continua: 12, prova: 8 }])).erro, "a professora 2 não lança Português");
ok(!!(await lancar(prof1, [{ matricula_id: rui.matricula, continua: 21, prova: 8 }])).erro, "uma nota acima de 20 é recusada");
ok(!!(await lancar(prof1, [{ matricula_id: rui.matricula, continua: 12.25, prova: 8 }])).erro, "mais de uma casa decimal é recusado");
ok(!!(await lancar(prof1, [{ matricula_id: rui.matricula, continua: "doze", prova: 8 }])).erro, "uma nota que não é número é recusada");
r = await lancar(prof1, [{ matricula_id: rui.matricula, continua: 12, prova: 8 }, { matricula_id: sara.matricula, continua: 15 }]);
let pr = r.d?.alunos?.find((a) => a.matricula_id === rui.matricula), ps = r.d?.alunos?.find((a) => a.matricula_id === sara.matricula);
ok(!r.erro && Number(pr.media) === 9.6 && pr.classificacao === 10, "contínua 12 e prova 8: média 9,6, classificação 10", js(pr));
ok(Number(ps?.continua) === 15 && ps?.prova === null && ps?.media === null, "só com a contínua ainda não há média", js(ps));
r = await lancar(prof1, [{ matricula_id: rui.matricula, prova: 9.5 }]);
pr = r.d?.alunos?.find((a) => a.matricula_id === rui.matricula);
ok(!r.erro && Number(pr.continua) === 12 && Number(pr.media) === 10.5 && pr.classificacao === 11, "mudar só a prova mantém a contínua (média 10,5 → 11)", js(pr));
r = await lancar(prof1, [{ matricula_id: sara.matricula, continua: null, prova: null }]);
ps = r.d?.alunos?.find((a) => a.matricula_id === sara.matricula);
ok(!r.erro && ps.continua === null && ps.prova === null, "apagar as duas notas tira a avaliação", js(ps));
r = await lancar(dona, [{ matricula_id: sara.matricula, continua: 8, prova: 7 }], "Matemática");
ok(!r.erro, "a direcção também lança notas", js(r));

// pauta da turma
r = await prof1.rpc("pauta_turma", { p_turma: t1a.id, p_trimestre: tri3.id });
const linhaRui = r.d?.alunos?.find((a) => a.matricula_id === rui.matricula), linhaSara = r.d?.alunos?.find((a) => a.matricula_id === sara.matricula);
ok(!r.erro && linhaRui?.notas?.[disc["Língua Portuguesa"]] === 11 && linhaSara?.negativas === 1, "o director de turma vê a pauta da turma, com as negativas", js(r));
ok(!!(await prof2.rpc("pauta_turma", { p_turma: t1a.id, p_trimestre: tri3.id })).erro, "quem não é director da turma não vê a pauta da turma");

// boletim
r = await secretaria.rpc("boletim", { p_aluno: rui.id });
const port = r.d?.disciplinas?.find((d) => d.nome === "Língua Portuguesa");
ok(!r.erro && port?.notas?.find((n) => n.trimestre === 3)?.classificacao === 11 && Number(port.media_anual) === 11 && port.notas[2].provisoria === true,
  "o boletim mostra a classificação do 3.º trimestre (provisória) e a média anual", js(port));
ok(r.d?.turma === "1.ª A" && r.d?.ano === "2026/2027" && r.d?.trimestres?.length === 3, "o boletim traz a turma, o ano e os três trimestres", js(r.d));
ok(!!(await prof2.rpc("boletim", { p_aluno: rui.id })).erro, "a professora 2 não abre o boletim de um aluno da 1.ª A");
ok(!(await prof1.rpc("boletim", { p_aluno: rui.id })).erro, "o director de turma abre o boletim");

// --- fecho do trimestre (o 3.º, que ainda não começou)
r = await secretaria.rpc("trimestre_estado", { p_trimestre: tri3.id });
ok(!r.erro && r.d.fechado === false && r.d.por_lancar.length > 0, "o estado do trimestre mostra as pautas por lançar", js(r));
ok(!!(await secretaria.rpc("trimestre_fechar", { p_trimestre: tri3.id, p_mesmo_assim: true })).erro, "a secretaria não fecha trimestres");
r = await dona.rpc("trimestre_fechar", { p_trimestre: tri3.id });
ok(!!r.erro && /Faltam notas/.test(r.erro), "com notas por lançar, a direcção tem de confirmar", js(r));
r = await dona.rpc("trimestre_fechar", { p_trimestre: tri3.id, p_mesmo_assim: true });
ok(!r.erro && r.d.fechado === true, "a direcção fecha o 3.º trimestre mesmo assim", js(r));
r = await lancar(prof1, [{ matricula_id: rui.matricula, continua: 18, prova: 18 }]);
ok(!!r.erro && /fechado/.test(r.erro), "com o trimestre fechado as notas já não mudam", js(r));
r = await prof1.rpc("pauta", { p_turma: t1a.id, p_disciplina: disc["Língua Portuguesa"], p_trimestre: tri3.id });
ok(!r.erro && r.d.pode_lancar === false && r.d.trimestre.fechado === true, "a pauta fecha a edição", js(r));
r = await secretaria.rpc("boletim", { p_aluno: rui.id });
ok(r.d?.disciplinas?.find((d) => d.nome === "Língua Portuguesa")?.notas?.[2]?.provisoria === false, "no boletim a nota deixa de ser provisória");
ok(!!(await dona.rpc("trimestre_fechar", { p_trimestre: tri3.id, p_mesmo_assim: true })).erro, "não se fecha duas vezes");
ok(!!(await dona.rpc("trimestre_reabrir", { p_trimestre: tri3.id, p_motivo: "" })).erro, "reabrir precisa de motivo");
r = await dona.rpc("trimestre_reabrir", { p_trimestre: tri3.id, p_motivo: "Correcção de uma nota" });
ok(!r.erro && r.d.fechado === false && r.d.reaberto_motivo === "Correcção de uma nota", "a direcção reabre com o motivo", js(r));

// com o trimestre de hoje fechado, a chamada também pára
if (triHoje) {
  await dona.rpc("trimestre_fechar", { p_trimestre: triHoje.id, p_mesmo_assim: true });
  r = await prof1.rpc("chamada_guardar", { p_turma: t1a.id, p_dia: hoje, p_disciplina: null, p_marcados: [] });
  ok(!!r.erro && /fechado/.test(r.erro), "com o trimestre fechado a chamada já não muda", js(r));
  r = await dona.rpc("trimestre_reabrir", { p_trimestre: triHoje.id, p_motivo: "Prova automática" });
  ok(!r.erro && r.d.fechado === false, "(prova) o trimestre de hoje volta a abrir", js(r));
}

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
