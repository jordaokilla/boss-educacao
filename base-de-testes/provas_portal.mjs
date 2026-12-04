// Provas do portal do encarregado e do aluno (contas, acesso, senha, leitura e separação do BOSS), feitas pela API
// como a aplicação e pela função `educacao-portal`.
// Uso: URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas_portal.mjs
// Corre contra a base de testes depois de provas_base.mjs. Pode repetir-se. Nunca contra a base do BOSS.
const URL = process.env.URL, CHAVE = process.env.CHAVE, SENHA = process.env.SENHA;
if (!URL || !CHAVE || !SENHA) { console.error("Faltam URL, CHAVE ou SENHA."); process.exit(2); }

let passou = 0, falhou = 0;
const ok = (cond, nome, extra = "") => { cond ? passou++ : falhou++; console.log(`${cond ? "✓" : "✗"} ${nome}${cond ? "" : "  → " + extra}`); };
const js = (x) => JSON.stringify(x).slice(0, 400);

async function token(email, senha) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: senha }) });
  const j = await r.json();
  return j.access_token ? { token: j.access_token, id: j.user.id, user: j.user } : null;
}
async function entrar(email, senha = SENHA) {
  const s = await token(email, senha);
  if (!s) throw new Error(`login ${email}`);
  return cliente(s);
}
function cliente(sessao) {
  const h = { apikey: CHAVE, "Content-Type": "application/json", Authorization: `Bearer ${sessao.token}` };
  const ler = async (r) => { const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; } return r.ok ? { d } : { erro: d?.message ?? d?.error ?? String(t), estado: r.status }; };
  return {
    id: sessao.id,
    user: sessao.user,
    rpc: async (fn, args = {}) => ler(await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...h, "Content-Profile": "educacao" }, body: JSON.stringify(args) })),
    portal: async (corpo) => ler(await fetch(`${URL}/functions/v1/educacao-portal`, { method: "POST", headers: h, body: JSON.stringify(corpo) })),
    senha: async (password) => ler(await fetch(`${URL}/auth/v1/user`, { method: "PUT", headers: h, body: JSON.stringify({ password }) })),
  };
}

const dona = await entrar("dona@escola.teste");
const secretaria = await entrar("secretaria@escola.teste");
const prof1 = await entrar("prof1@escola.teste");
const corrida = String(Date.now()).slice(-7);
const tel = (n) => `9${n}${corrida}`.slice(0, 9);
let r;

// --- preparação: duas crianças da 1.ª classe com o mesmo encarregado, uma da 7.ª classe com outro, e um terceiro aluno
// com outro encarregado (outro registo) mas o mesmo telefone do primeiro.
r = await dona.rpc("classes");
const c1 = r.d?.find((c) => c.nome === "1.ª classe");
const c7 = r.d?.find((c) => c.nome === "7.ª classe");
r = await dona.rpc("turmas");
let t1a = r.d?.find((t) => t.classe_id === c1?.id && t.nome === "PORTAL");
if (!t1a && c1) { r = await dona.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "PORTAL", turno: "manha", capacidade: 200 } }); t1a = r.d?.find((t) => t.classe_id === c1.id && t.nome === "PORTAL"); r = await dona.rpc("turmas"); }
let t7 = r.d?.find((t) => t.classe_id === c7?.id && t.nome === "PORTAL");
if (!t7 && c7) { r = await dona.rpc("turma_guardar", { p: { classe_id: c7.id, nome: "PORTAL", turno: "tarde", capacidade: 200 } }); t7 = r.d?.find((t) => t.classe_id === c7.id && t.nome === "PORTAL"); }
ok(!!t1a && !!t7, "há uma turma da 1.ª e uma da 7.ª classe para as provas", js({ c1, c7, t7 }));

const telPai = tel("23"), telMae = tel("34");
async function novo(nome, turma, encarregado) {
  const a = await secretaria.rpc("aluno_guardar", { p: { nome: `${nome} ${corrida}`, encarregado } });
  if (a.erro) throw new Error(`${nome}: ${a.erro}`);
  const m = await secretaria.rpc("matricular", { p_aluno: a.d.id, p_turma: turma.id });
  if (m.erro) throw new Error(`${nome}: ${m.erro}`);
  return a.d;
}
const ana = await novo("Ana Portal", t1a, { nome: `Pai Portal ${corrida}`, telefone: `+244 ${telPai.slice(0, 3)} ${telPai.slice(3, 6)} ${telPai.slice(6)}` });
const beto = await novo("Beto Portal", t1a, { id: ana.encarregado?.id ?? ana.encarregado_id });
const caio = await novo("Caio Portal", t7, { nome: `Mãe Portal ${corrida}`, telefone: telMae });
const duda = await novo("Duda Portal", t1a, { nome: `Tio Portal ${corrida}`, telefone: telPai });
const estranho = await novo("Eva Portal", t1a, { nome: `Outra ${corrida}`, telefone: tel("45") });
ok(beto.encarregado?.id === ana.encarregado?.id || beto.encarregado_id === ana.encarregado_id, "a Ana e o Beto têm o mesmo encarregado", js({ ana, beto }));

// --- o acesso, do lado da escola
r = await secretaria.rpc("portal_acessos", { p_aluno: ana.id });
ok(!r.erro && r.d.encarregado?.telefone_valido && r.d.encarregado.conta === null && r.d.aluno.pode === false, "a ficha mostra o encarregado sem conta e a Ana sem conta própria (1.ª classe)", js(r));
r = await prof1.rpc("portal_acessos", { p_aluno: ana.id });
ok(!!r.erro, "o professor não vê nem dá acessos", js(r));
r = await prof1.portal({ accao: "dar", tipo: "encarregado", aluno: ana.id });
ok(!!r.erro && r.estado === 400, "o professor não dá o acesso pela função", js(r));
r = await secretaria.portal({ accao: "dar", tipo: "aluno", aluno: ana.id });
ok(!!r.erro && /7\.ª classe/.test(r.erro), "a Ana (1.ª classe) não pode ter conta própria", js(r));
r = await secretaria.portal({ accao: "repor", tipo: "encarregado", aluno: ana.id });
ok(!!r.erro, "não se repõe a senha de quem ainda não tem acesso", js(r));

r = await secretaria.portal({ accao: "dar", tipo: "encarregado", aluno: ana.id });
const pai = r.d;
ok(!r.erro && pai?.login === telPai && /^[A-Z][a-z2-9]{3}-[a-z2-9]{4}-[a-z2-9]{4}$/.test(pai?.senha ?? "") && !pai.ja_tinha_conta,
  "a secretaria dá o acesso ao pai: o telefone (sem +244) e uma senha provisória", js(r));
ok(pai?.acessos?.encarregado?.conta?.activo === true && pai.acessos.encarregado.conta.deve_mudar_senha === true, "a ficha mostra a conta activa, à espera da primeira entrada", js(pai?.acessos));

// o mesmo telefone noutro encarregado (como noutra escola): liga à mesma conta, sem senha nova
r = await secretaria.portal({ accao: "dar", tipo: "encarregado", aluno: duda.id });
ok(!r.erro && r.d.ja_tinha_conta === true && r.d.senha === null && r.d.login === telPai, "o mesmo telefone noutro encarregado liga à conta que já existe, sem mudar a senha", js(r));

// --- o encarregado entra
let paiS = await token(`${telPai}@encarregado.interno.local`, pai.senha);
ok(!!paiS && paiS.user.app_metadata?.boss_portal === "educacao", "o pai entra com o telefone e a senha provisória; a conta está marcada como do portal", js(paiS?.user?.app_metadata));
const paiC = cliente(paiS);
r = await paiC.rpc("portal_eu");
const nomes = (r.d?.educandos ?? []).map((e) => e.nome).sort();
ok(!r.erro && r.d.tipo === "encarregado" && r.d.deve_mudar_senha === true
   && nomes.length === 3 && nomes.every((n) => /^(Ana|Beto|Duda) Portal/.test(n)),
  "o pai vê os três educandos (dois do mesmo registo e um de outro com o mesmo telefone)", js(r));
ok(r.d?.educandos?.[0]?.turma?.nome && r.d.educandos[0].escola?.nome, "cada educando traz a escola e a turma", js(r.d?.educandos?.[0]));

r = await paiC.rpc("portal_resumo", { p_aluno: ana.id });
ok(!r.erro && r.d.aluno.id === ana.id && r.d.propinas && typeof r.d.propinas.em_divida === "number" && r.d.faltas, "o resumo da Ana traz a turma, as faltas e as propinas", js(r));
r = await paiC.rpc("portal_resumo", { p_aluno: estranho.id });
ok(!!r.erro, "o pai não vê um aluno que não é seu", js(r));
r = await paiC.rpc("portal_propinas", { p_aluno: ana.id });
ok(!r.erro && Array.isArray(r.d.cobrancas) && r.d.cobrancas.length > 0 && r.d.cobrancas.every((c) => !("motivo" in c) && !("id" in c)), "o pai vê as propinas da Ana (sem os dados internos)", js(r));
r = await paiC.rpc("portal_faltas", { p_aluno: ana.id });
ok(!r.erro && Array.isArray(r.d.lista), "o pai vê as faltas da Ana", js(r));
r = await paiC.rpc("portal_boletim", { p_aluno: ana.id });
ok(!r.erro && Array.isArray(r.d.anos), "o pai pede o boletim (só o guardado no fecho do trimestre)", js(r));

// --- não entra no BOSS nem na gestão da escola
r = await paiC.rpc("alunos");
ok(!!r.erro, "o pai não lê a lista de alunos da escola", js(r));
r = await paiC.rpc("conta", { p_aluno: ana.id });
ok(!!r.erro, "o pai não usa as funções da secretaria", js(r));
r = await paiC.rpc("eu");
ok(!r.erro && r.d?.activo === false && r.d?.company_id === null && r.d?.papel === null, "para a gestão, o pai não tem empresa nem papel", js(r));
r = await fetch(`${URL}/rest/v1/profiles?select=id&id=eq.${paiC.id}`, { headers: { apikey: CHAVE, Authorization: `Bearer ${paiS.token}` } });
ok(r.ok ? (await r.json()).length === 0 : true, "o pai não tem ficha no BOSS (public.profiles)");
r = await secretaria.rpc("portal_eu");
ok(!!r.erro && /não é do portal/.test(r.erro), "a conta da secretaria não abre o portal", js(r));

// --- a senha: a primeira entrada muda-a
const nova = `Nova-${corrida}-senha`;
r = await paiC.senha(nova);
ok(!r.erro, "o pai escolhe a sua senha", js(r));
r = await paiC.rpc("portal_senha_mudada");
r = await paiC.rpc("portal_eu");
ok(r.d?.deve_mudar_senha === false, "depois de a mudar, o portal deixa de a pedir", js(r));
ok(!(await token(`${telPai}@encarregado.interno.local`, pai.senha)) && !!(await token(`${telPai}@encarregado.interno.local`, nova)), "a senha provisória deixa de servir; a nova serve");

// repor a senha (esqueceu-se)
r = await secretaria.portal({ accao: "repor", tipo: "encarregado", aluno: beto.id });
const reposta = r.d?.senha;
ok(!r.erro && !!reposta && reposta !== pai.senha && r.d.acessos?.encarregado?.conta?.deve_mudar_senha === true, "a secretaria repõe a senha: sai uma provisória nova e o portal volta a pedir a mudança", js(r));
ok(!(await token(`${telPai}@encarregado.interno.local`, nova)) && !!(paiS = await token(`${telPai}@encarregado.interno.local`, reposta)), "a senha antiga deixa de servir; a reposta serve");

// --- cortar e reabrir
r = await secretaria.rpc("portal_cortar", { p_tipo: "encarregado", p_aluno: ana.id });
ok(!r.erro && r.d.encarregado.conta.activo === false, "a secretaria corta o acesso do encarregado da Ana e do Beto", js(r));
r = await cliente(paiS).rpc("portal_eu");
const depois = (r.d?.educandos ?? []).map((e) => e.nome);
ok(!r.erro && depois.length === 1 && /^Duda/.test(depois[0]), "o pai continua a ver só a Duda (o outro encarregado com o mesmo telefone)", js(r));
r = await cliente(paiS).rpc("portal_resumo", { p_aluno: ana.id });
ok(!!r.erro, "e já não abre a Ana", js(r));
r = await secretaria.rpc("portal_reabrir", { p_tipo: "encarregado", p_aluno: ana.id });
ok(!r.erro && r.d.encarregado.conta.activo === true, "a secretaria reabre o acesso, sem mudar a senha", js(r));

// --- o aluno da 7.ª classe
r = await secretaria.portal({ accao: "dar", tipo: "aluno", aluno: caio.id });
const caioA = r.d;
ok(!r.erro && /^[a-z][a-z0-9]{1,7}\.\d+$/.test(caioA?.login ?? "") && !!caioA.senha, "o Caio (7.ª classe) recebe conta: sigla da escola e número de processo", js(r));
const caioS = await token(`${caioA.login}@aluno.interno.local`, caioA.senha);
ok(!!caioS, "o Caio entra com sigla.processo e a senha provisória");
const caioC = cliente(caioS);
r = await caioC.rpc("portal_eu");
ok(!r.erro && r.d.tipo === "aluno" && r.d.educandos.length === 1 && r.d.educandos[0].id === caio.id, "o Caio só se vê a si", js(r));
r = await caioC.rpc("portal_resumo", { p_aluno: caio.id });
ok(!r.erro && r.d.propinas === null, "o resumo do Caio não traz dinheiro", js(r));
r = await caioC.rpc("portal_propinas", { p_aluno: caio.id });
ok(!!r.erro, "o Caio não vê as propinas", js(r));
r = await caioC.rpc("portal_resumo", { p_aluno: ana.id });
ok(!!r.erro, "o Caio não vê outros alunos", js(r));
r = await secretaria.rpc("portal_cortar", { p_tipo: "aluno", p_aluno: caio.id });
r = await caioC.rpc("portal_eu");
ok(!!r.erro && /cortado/.test(r.erro), "com o acesso cortado, a conta do Caio não abre nada", js(r));
r = await secretaria.portal({ accao: "dar", tipo: "encarregado", aluno: caio.id });
const senhaMae = r.d?.senha;
ok(!r.erro && r.d.login === telMae && !!senhaMae, "a mãe do Caio recebe a sua conta", js(r));

// --- avisos da escola
const paiC2 = cliente(paiS);
r = await secretaria.rpc("aviso_publicar", { p: { para: "encarregados", titulo: `Reunião geral ${corrida}`, texto: "Sábado às 9h, no pátio." } });
const avGeral = r.d;
ok(!r.erro && avGeral?.autor?.includes("Secretaria"), "a secretaria publica um aviso para os encarregados da escola inteira", js(r));
r = await dona.rpc("aviso_publicar", { p: { turma_id: t1a.id, para: "alunos", titulo: `Só alunos ${corrida}`, texto: "Tragam o caderno." } });
ok(!r.erro, "a direcção publica um aviso só para os alunos da turma", js(r));
r = await dona.rpc("aviso_publicar", { p: { turma_id: t7.id, para: "todos", titulo: `Visita de estudo ${corrida}`, texto: "Na sexta-feira." } });
ok(!r.erro, "a direcção publica um aviso para todos os da turma da 7.ª", js(r));
r = await prof1.rpc("aviso_publicar", { p: { turma_id: t7.id, para: "todos", titulo: "x", texto: "y" } });
ok(!!r.erro, "o professor não escreve para uma turma que não é sua", js(r));
r = await prof1.rpc("aviso_publicar", { p: { para: "todos", titulo: "x", texto: "y" } });
ok(!!r.erro, "o professor não escreve para a escola inteira", js(r));
r = await paiC2.rpc("portal_avisos", { p_aluno: ana.id });
const titulos = (r.d ?? []).map((v) => v.titulo);
ok(!r.erro && titulos.includes(`Reunião geral ${corrida}`) && !titulos.includes(`Só alunos ${corrida}`) && !titulos.includes(`Visita de estudo ${corrida}`) && !("autor_id" in (r.d?.[0] ?? {})),
  "o pai vê o aviso geral e não os dos alunos nem os de outra turma", js(titulos));
r = await secretaria.rpc("portal_reabrir", { p_tipo: "aluno", p_aluno: caio.id });
r = await caioC.rpc("portal_avisos", { p_aluno: caio.id });
const tCaio = (r.d ?? []).map((v) => v.titulo);
ok(!r.erro && tCaio.includes(`Visita de estudo ${corrida}`) && !tCaio.includes(`Reunião geral ${corrida}`), "o Caio vê o aviso da sua turma para todos e não o dos encarregados", js(tCaio));
r = await prof1.rpc("aviso_apagar", { p_aviso: avGeral.id });
ok(!!r.erro, "o professor não retira avisos de outros", js(r));
r = await secretaria.rpc("aviso_apagar", { p_aviso: avGeral.id });
r = await paiC2.rpc("portal_avisos", { p_aluno: ana.id });
ok(!(r.d ?? []).some((v) => v.id === avGeral.id), "o aviso retirado sai do portal", js(r));

// --- fórum da turma
r = await paiC2.rpc("forum", { p_turma: t1a.id, p_espaco: "encarregados" });
ok(!r.erro && r.d.eu.tipo === "encarregado" && r.d.eu.moderador === false && /de Ana\)$/.test(r.d.eu.nome), "o pai entra no fórum dos encarregados da turma, com o nome e o educando", js(r));
r = await paiC2.rpc("forum", { p_turma: t1a.id, p_espaco: "alunos" });
ok(!!r.erro, "o pai não entra no espaço dos alunos", js(r));
r = await paiC2.rpc("forum", { p_turma: t7.id, p_espaco: "encarregados" });
ok(!!r.erro, "o pai não entra no fórum de uma turma onde não tem educandos", js(r));
r = await caioC.rpc("forum", { p_turma: t7.id, p_espaco: "encarregados" });
ok(!!r.erro, "o Caio não entra no espaço dos encarregados", js(r));
r = await caioC.rpc("forum", { p_turma: t7.id, p_espaco: "alunos" });
ok(!r.erro && r.d.eu.tipo === "aluno", "o Caio entra no espaço dos alunos da sua turma", js(r));
r = await prof1.rpc("forum", { p_turma: t7.id, p_espaco: "alunos" });
ok(!!r.erro, "um professor de outra turma não entra", js(r));

r = await paiC2.rpc("forum_escrever", { p: { turma_id: t1a.id, espaco: "encarregados", titulo: `Boleia ${corrida}`, texto: "Alguém do Talatona para combinar boleias?" } });
const top = r.d;
ok(!r.erro && top?.meu === true && top.autor_tipo === "encarregado", "o pai abre uma conversa", js(r));
r = await secretaria.rpc("forum_escrever", { p: { topico_id: top.id, texto: "Bom dia. A escola tem a lista de transportes na secretaria." } });
ok(!r.erro && r.d.mensagens.length === 1 && r.d.eu.moderador === true && r.d.mensagens[0].autor.includes("Secretaria"), "a secretaria responde (e modera)", js(r));
r = await secretaria.portal({ accao: "dar", tipo: "encarregado", aluno: estranho.id });
const outro = cliente(await token(`${tel("45")}@encarregado.interno.local`, r.d.senha));
r = await outro.rpc("forum_topico", { p_topico: top.id });
ok(!r.erro && r.d.respostas === 1, "outro encarregado da turma lê a conversa", js(r));
r = await outro.rpc("forum_ocultar", { p_tipo: "topico", p_id: top.id });
ok(!!r.erro, "outro encarregado não retira a mensagem do pai", js(r));
r = await secretaria.rpc("forum_fechar", { p_topico: top.id });
r = await outro.rpc("forum_escrever", { p: { topico_id: top.id, texto: "Eu também!" } });
ok(!!r.erro && /fechada/.test(r.erro), "com a conversa fechada, os encarregados já não respondem", js(r));
r = await paiC2.rpc("forum_ocultar", { p_tipo: "topico", p_id: top.id });
ok(!r.erro, "o pai retira a sua conversa", js(r));
r = await outro.rpc("forum", { p_turma: t1a.id, p_espaco: "encarregados" });
ok(!r.erro && !r.d.topicos.some((x) => x.id === top.id), "a conversa retirada sai da lista dos encarregados", js(r));
r = await secretaria.rpc("forum", { p_turma: t1a.id, p_espaco: "encarregados" });
ok(!r.erro && r.d.topicos.some((x) => x.id === top.id && x.oculto), "a secretaria ainda a vê, marcada como retirada", js(r));
r = await paiC2.rpc("forum_escrever", { p: { turma_id: t1a.id, espaco: "encarregados", titulo: "ab", texto: "x" } });
ok(!!r.erro, "o título precisa de 3 letras", js(r));

// --- o boletim guardado: aparece no fecho do trimestre e sai na reabertura
r = await dona.rpc("anos");
const tri3 = r.d?.find((a) => a.nome === "2026/2027")?.trimestres?.find((t) => t.numero === 3);
r = await dona.rpc("trimestre_fechar", { p_trimestre: tri3?.id, p_mesmo_assim: true });
ok(!r.erro && r.d.fechado, "a direcção fecha o 3.º trimestre (para a prova)", js(r));
r = await cliente(paiS).rpc("portal_boletim", { p_aluno: ana.id });
const bol = r.d?.boletim;
ok(!r.erro && bol?.aluno?.nome === ana.nome && bol.trimestres.length >= 1 && bol.trimestres.some((t) => t.numero === 3)
   && Array.isArray(bol.disciplinas) && bol.disciplinas.every((d) => d.notas.every((n) => !("continua" in n) && !("prova" in n))),
  "o pai vê o boletim guardado da Ana, só com a classificação dos trimestres fechados", js(r));
r = await dona.rpc("trimestre_reabrir", { p_trimestre: tri3.id, p_motivo: "Prova do portal" });
r = await cliente(paiS).rpc("portal_boletim", { p_aluno: ana.id });
ok(!r.erro && !(r.d.boletim?.trimestres ?? []).some((t) => t.numero === 3), "reaberto o trimestre, o boletim deixa de o mostrar", js(r));

// --- limite de pedidos
const mae = cliente(await token(`${telMae}@encarregado.interno.local`, senhaMae));
let recusado = null;
for (let i = 0; i < 130 && !recusado; i++) { const x = await mae.rpc("portal_eu"); if (x.erro && /Demasiados/.test(x.erro)) recusado = x; }
ok(!!recusado, "acima de 120 pedidos num minuto, o portal pede para esperar", js(recusado));

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
