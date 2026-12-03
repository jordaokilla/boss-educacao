// Provas da base do BOSS Educação (módulo, equipa, ano lectivo, classes, disciplinas, turmas, alunos e matrículas),
// feitas pela API como a aplicação.
// Uso: URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas_base.mjs
// Corre contra a base de testes depois de 02_dados_escola.sql. Pode repetir-se. Nunca contra a base do BOSS.
const URL = process.env.URL, CHAVE = process.env.CHAVE, SENHA = process.env.SENHA;
if (!URL || !CHAVE || !SENHA) { console.error("Faltam URL, CHAVE ou SENHA."); process.exit(2); }

let passou = 0, falhou = 0;
const ok = (cond, nome, extra = "") => { cond ? passou++ : falhou++; console.log(`${cond ? "✓" : "✗"} ${nome}${cond ? "" : "  → " + extra}`); };
const js = (x) => JSON.stringify(x).slice(0, 300);

async function entrar(email) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  return { token: j.access_token, id: j.user.id };
}
function cliente(sessao) {
  const token = sessao?.token;
  const h = { apikey: CHAVE, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const ler = async (r) => { const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; } return r.ok ? { d } : { erro: d?.message ?? String(t), estado: r.status }; };
  return {
    id: sessao?.id,
    rpc: async (fn, args = {}) => ler(await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...h, "Content-Profile": "educacao" }, body: JSON.stringify(args) })),
    ver: async (tabela, q = "select=*") => ler(await fetch(`${URL}/rest/v1/${tabela}?${q}`, { headers: { ...h, "Accept-Profile": "educacao" } })),
  };
}

const dona = cliente(await entrar("dona@escola.teste"));
const secretaria = cliente(await entrar("secretaria@escola.teste"));
const prof1 = cliente(await entrar("prof1@escola.teste"));
const prof2 = cliente(await entrar("prof2@escola.teste"));
const semacesso = cliente(await entrar("semacesso@escola.teste"));
const donoHotel = cliente(await entrar("dono@hotel.teste"));
const publico = cliente(null);
const corrida = String(Date.now()).slice(-6);
let r;

// --- de fora não se entra
ok(!!(await publico.rpc("eu")).erro, "sem login, a escola não responde");
for (const [fn, args] of [["_exige", { p_papeis: ["direccao"] }], ["_casa", {}], ["_papel", {}], ["_so_activo", { p_emp: "c8fce3d7-4be4-4cd1-ae92-7044711f619d" }], ["_numerar", { p_turma: "c8fce3d7-4be4-4cd1-ae92-7044711f619d" }]]) {
  ok(!!(await publico.rpc(fn, args)).erro && !!(await dona.rpc(fn, args)).erro, `as funções internas não se chamam de fora (${fn})`);
}

// --- ligar o módulo
ok(!!(await secretaria.rpc("activar")).erro, "quem não é dono nem gestor não liga a escola");
r = await dona.rpc("activar", { p_nome: "Colégio Kilamba", p_tipo: "colegio" });
ok(!r.erro && r.d?.activo === true && r.d?.papel === "direccao", "a dona liga a escola e é direcção", js(r));
r = await dona.rpc("activar");
ok(!r.erro && r.d?.escola?.nome === "Colégio Kilamba", "ligar de novo não duplica nem muda o nome", js(r));
ok(!!(await dona.rpc("activar", { p_tipo: "universidade" })).erro, "tipo de escola inválido é recusado");
r = await semacesso.rpc("eu");
ok(!r.erro && r.d?.papel === null, "quem não tem papel entra mas não tem papel", js(r));
ok(!!(await semacesso.rpc("turmas")).erro, "quem não tem papel não vê as turmas");
r = await donoHotel.rpc("eu");
ok(!r.erro && r.d?.activo === false, "outra empresa não vê esta escola", js(r));

// --- as tabelas não se tocam directamente
for (const t of ["definicoes", "equipa", "anos", "classes", "disciplinas", "turmas", "alunos", "encarregados", "matriculas"]) {
  r = await dona.ver(t);
  ok(!!r.erro || (r.d ?? []).length === 0, `a tabela ${t} não se lê directamente`, js(r));
}

// --- definições
r = await dona.rpc("definicoes_guardar", { p: { dia_limite: 10, multa_percent: 10, peso_continua: 40 } });
ok(!r.erro && r.d?.escola?.dia_limite === 10 && Number(r.d?.escola?.multa_percent) === 10, "a direcção guarda o dia limite e a multa", js(r));
ok(!!(await dona.rpc("definicoes_guardar", { p: { dia_limite: 31 } })).erro, "o dia limite vai até 28");
ok(!!(await dona.rpc("definicoes_guardar", { p: { peso_continua: 120 } })).erro, "o peso da avaliação contínua vai até 100");

// --- equipa
r = await dona.rpc("equipa_definir", { p_user: secretaria.id, p_papel: "secretaria" });
ok(!r.erro, "a direcção põe a secretaria", js(r));
ok(!(await dona.rpc("equipa_definir", { p_user: prof1.id, p_papel: "professor" })).erro, "a direcção põe o professor 1");
ok(!(await dona.rpc("equipa_definir", { p_user: prof2.id, p_papel: "professor" })).erro, "a direcção põe a professora 2");
ok(!!(await dona.rpc("equipa_definir", { p_user: dona.id, p_papel: "professor" })).erro, "a dona é sempre direcção");
ok(!!(await dona.rpc("equipa_definir", { p_user: donoHotel.id, p_papel: "professor" })).erro, "não se dá papel a quem é de outra empresa");
ok(!!(await secretaria.rpc("equipa_definir", { p_user: prof1.id, p_papel: "direccao" })).erro, "a secretaria não mexe na equipa");
r = await secretaria.rpc("equipa_lista");
ok(!r.erro && r.d.some((p) => p.user_id === prof1.id && p.papel === "professor"), "a secretaria vê a equipa", js(r));
ok(!!(await prof1.rpc("equipa_lista")).erro, "o professor não vê a equipa");
r = await secretaria.rpc("professores");
ok(!r.erro && r.d.length === 2, "a lista dos professores tem os dois", js(r));
r = await prof1.rpc("eu");
ok(!r.erro && r.d?.papel === "professor" && r.d?.escola?.dia_limite === null && r.d?.escola?.multa_percent === null, "o professor não vê as regras do dinheiro", js(r));

// --- ano lectivo
const trimestres = [
  { numero: 1, inicio: "2026-09-01", fim: "2026-12-11" },
  { numero: 2, inicio: "2027-01-04", fim: "2027-04-02" },
  { numero: 3, inicio: "2027-04-12", fim: "2027-07-16" }];
ok(!!(await dona.rpc("ano_guardar", { p: { nome: "2026-2027", inicio: "2026-09-01", fim: "2027-07-31" } })).erro, "o ano escreve-se 2026/2027");
ok(!!(await dona.rpc("ano_guardar", { p: { nome: "2025/2026", inicio: "2026-09-01", fim: "2026-08-01" } })).erro, "o fim do ano tem de ser depois do início");
ok(!!(await dona.rpc("ano_guardar", { p: { nome: "2025/2026", inicio: "2025-09-01", fim: "2026-07-31", trimestres: [{ numero: 1, inicio: "2025-08-01", fim: "2025-12-01" }] } })).erro, "os trimestres ficam dentro do ano");
ok(!!(await secretaria.rpc("ano_guardar", { p: { nome: "2030/2031", inicio: "2030-09-01", fim: "2031-07-31" } })).erro, "a secretaria não cria anos lectivos");
r = await dona.rpc("anos");
let ano = r.d?.find((a) => a.nome === "2026/2027");
r = await dona.rpc("ano_guardar", { p: { id: ano?.id, nome: "2026/2027", inicio: "2026-09-01", fim: "2027-07-31", actual: true, trimestres } });
ano = r.d?.find((a) => a.nome === "2026/2027");
ok(!r.erro && ano?.actual === true && ano?.trimestres?.length === 3, "a direcção cria o ano 2026/2027 com três trimestres", js(r));
r = await prof1.rpc("eu");
ok(r.d?.ano?.nome === "2026/2027", "o ano em curso aparece em «eu»", js(r));

// --- disciplinas e classes
const nomesDisc = ["Língua Portuguesa", "Matemática", "Estudo do Meio", "Educação Física"];
r = await dona.rpc("disciplinas");
for (const n of nomesDisc) if (!r.d?.some((d) => d.nome === n)) await dona.rpc("disciplina_guardar", { p: { nome: n, sigla: n.split(" ").map((x) => x[0]).join("").toUpperCase() } });
r = await dona.rpc("disciplinas");
const disc = Object.fromEntries((r.d ?? []).map((d) => [d.nome, d.id]));
ok(nomesDisc.every((n) => disc[n]), "a direcção cria as disciplinas", js(r));
ok(!!(await dona.rpc("disciplina_guardar", { p: { nome: "matemática" } })).erro, "não há duas disciplinas com o mesmo nome");
ok(!!(await secretaria.rpc("disciplina_guardar", { p: { nome: "Música" } })).erro, "a secretaria não cria disciplinas");

r = await dona.rpc("classes");
let c1 = r.d?.find((c) => c.nome === "1.ª classe");
r = await dona.rpc("classe_guardar", { p: { id: c1?.id, nome: "1.ª classe", nivel: "primario", ordem: 1, disciplinas: nomesDisc.map((n) => disc[n]) } });
c1 = r.d?.find((c) => c.nome === "1.ª classe");
ok(!r.erro && c1?.disciplinas?.length === 4, "a 1.ª classe tem as quatro disciplinas", js(r));
let c7 = r.d?.find((c) => c.nome === "7.ª classe");
r = await dona.rpc("classe_guardar", { p: { id: c7?.id, nome: "7.ª classe", nivel: "primeiro_ciclo", ordem: 7, disciplinas: [disc["Língua Portuguesa"], disc["Matemática"]] } });
c7 = r.d?.find((c) => c.nome === "7.ª classe");
ok(!r.erro && c7?.disciplinas?.length === 2, "a 7.ª classe tem duas disciplinas", js(r));
ok(!!(await dona.rpc("classe_guardar", { p: { nome: "8.ª classe", nivel: "universidade" } })).erro, "nível inválido é recusado");
r = await prof1.rpc("classes");
ok(!r.erro && r.d.every((c) => c.propina_product_id === null), "o professor vê as classes sem os produtos do dinheiro", js(r));

// --- turmas
r = await dona.rpc("turmas");
const achar = (lista, classe, nome) => lista?.find((t) => t.classe_id === classe && t.nome === nome);
if (!achar(r.d, c1.id, "A")) await dona.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "a", turno: "manha", sala: "Sala 1", capacidade: 30, director_id: prof1.id } });
if (!achar(r.d, c1.id, "B")) await dona.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "B", turno: "tarde", sala: "Sala 1", capacidade: 30, director_id: prof2.id } });
r = await dona.rpc("turmas");
const t1a = achar(r.d, c1.id, "A"), t1b = achar(r.d, c1.id, "B");
ok(!!t1a && !!t1b && t1a.designacao === "1.ª A", "a direcção cria as turmas 1.ª A e 1.ª B (o nome fica em maiúsculas)", js(r));
ok(!!(await dona.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "A" } })).erro, "não há duas turmas A da 1.ª classe no mesmo ano");
ok(!!(await dona.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "C", director_id: semacesso.id } })).erro, "o director de turma tem de estar na equipa");
ok(!!(await dona.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "D", turno: "madrugada" } })).erro, "turno inválido é recusado");
ok(!!(await secretaria.rpc("turma_guardar", { p: { classe_id: c1.id, nome: "E" } })).erro, "a secretaria não cria turmas");
const cheia = `X${corrida}`;
r = await dona.rpc("turma_guardar", { p: { classe_id: c7.id, nome: cheia, capacidade: 1 } });
const tCheia = achar(r.d, c7.id, cheia);
ok(!r.erro && !!tCheia, "a direcção cria uma turma de um só lugar", js(r));

r = await dona.rpc("turma_professor", { p_turma: t1a.id, p_disciplina: disc["Língua Portuguesa"], p_professor: prof1.id });
ok(!r.erro && r.d.professores.find((p) => p.disciplina_id === disc["Língua Portuguesa"])?.professor_id === prof1.id, "o professor 1 dá Português na 1.ª A", js(r));
await dona.rpc("turma_professor", { p_turma: t1a.id, p_disciplina: disc["Matemática"], p_professor: prof1.id });
await dona.rpc("turma_professor", { p_turma: t1b.id, p_disciplina: disc["Matemática"], p_professor: prof2.id });
ok(!!(await dona.rpc("turma_professor", { p_turma: t1a.id, p_disciplina: disc["Educação Física"], p_professor: semacesso.id })).erro, "só um professor da equipa dá aulas");
ok(!!(await dona.rpc("turma_professor", { p_turma: tCheia.id, p_disciplina: disc["Estudo do Meio"], p_professor: prof1.id })).erro, "não se dá uma disciplina que não é da classe");

r = await prof1.rpc("turmas");
ok(!r.erro && r.d.some((t) => t.id === t1a.id) && !r.d.some((t) => t.id === t1b.id), "o professor 1 só vê a 1.ª A", js(r));
r = await prof2.rpc("turmas");
ok(!r.erro && r.d.some((t) => t.id === t1b.id) && !r.d.some((t) => t.id === t1a.id), "a professora 2 só vê a 1.ª B", js(r));

// --- alunos e encarregados
ok(!!(await secretaria.rpc("aluno_guardar", { p: { nome: "Sem Encarregado" } })).erro, "o aluno novo precisa de encarregado");
ok(!!(await secretaria.rpc("aluno_guardar", { p: { nome: "Sem Contacto", encarregado: { nome: "Alguém" } } })).erro, "o encarregado novo precisa de telefone ou email");
ok(!!(await secretaria.rpc("aluno_guardar", { p: { nome: "Do Futuro", nascimento: "2099-01-01", encarregado: { nome: "X", telefone: "923" } } })).erro, "nascimento no futuro é recusado");
const tel = `9230${corrida}`;
r = await secretaria.rpc("aluno_guardar", { p: { nome: `Zacarias Bento ${corrida}`, nascimento: "2020-03-15", sexo: "m", documento_tipo: "cedula", documento: `C${corrida}`,
  parentesco: "Pai", encarregado: { nome: `Bento Manuel ${corrida}`, telefone: tel, email: `bento${corrida}@exemplo.ao`, profissao: "Engenheiro" } } });
const zac = r.d;
ok(!r.erro && zac?.processo > 0 && zac?.encarregado?.telefone === tel && zac?.idade >= 5, "a secretaria inscreve um aluno com encarregado novo", js(r));
r = await secretaria.rpc("encarregados_procurar", { p_texto: `923 0${corrida.slice(0, 2)} ${corrida.slice(2)}` });
const enc = r.d?.[0];
ok(!r.erro && enc?.id === zac.encarregado.id, "o encarregado encontra-se pelo telefone, com espaços", js(r));
r = await secretaria.rpc("aluno_guardar", { p: { nome: `Ana Bento ${corrida}`, nascimento: "2019-06-01", sexo: "f", parentesco: "Pai", encarregado: { id: enc.id } } });
const ana = r.d;
ok(!r.erro && ana?.processo === zac.processo + 1 && ana?.encarregado?.id === enc.id, "a irmã fica com o mesmo encarregado e o processo seguinte", js(r));
r = await secretaria.rpc("aluno", { p_aluno: zac.id });
ok(!r.erro && r.d.irmaos.some((i) => i.id === ana.id), "a ficha mostra os irmãos", js(r));
ok(!!(await prof1.rpc("aluno", { p_aluno: zac.id })).erro, "o professor não abre a ficha completa do aluno");
ok(!!(await secretaria.rpc("aluno_guardar", { p: { nome: "Sexo Errado", sexo: "x", encarregado: { id: enc.id } } })).erro, "sexo inválido é recusado");

// --- matrículas
r = await secretaria.rpc("matricular", { p_aluno: zac.id, p_turma: t1a.id });
ok(!r.erro && r.d?.matricula?.turma === "1.ª A", "a secretaria matricula o aluno na 1.ª A", js(r));
const matZac = r.d?.matricula?.id;
ok(!!(await secretaria.rpc("matricular", { p_aluno: zac.id, p_turma: t1b.id })).erro, "não se matricula duas vezes no mesmo ano");
ok(!!(await secretaria.rpc("matricular", { p_aluno: ana.id, p_turma: t1a.id, p_desconto: 10, p_desconto_motivo: "Irmão" })).erro, "a secretaria não dá descontos");
r = await dona.rpc("matricular", { p_aluno: ana.id, p_turma: t1a.id, p_desconto: 10, p_desconto_motivo: "Irmão na escola" });
ok(!r.erro && Number(r.d?.matricula?.desconto_percent) === 10, "a direcção matricula a irmã com 10% de desconto", js(r));
const matAna = r.d?.matricula?.id;
r = await secretaria.rpc("alunos", { p_turma: t1a.id });
const lista = (r.d ?? []).filter((a) => a.nome.endsWith(corrida));
const nAna = lista.find((a) => a.id === ana.id)?.matricula?.numero, nZac = lista.find((a) => a.id === zac.id)?.matricula?.numero;
ok(!r.erro && nAna < nZac, "os números da turma seguem a ordem alfabética (Ana antes de Zacarias)", js(lista));

// turma cheia
r = await secretaria.rpc("aluno_guardar", { p: { nome: `Carlos Cheio ${corrida}`, encarregado: { id: enc.id } } });
const carlos = r.d;
ok(!(await secretaria.rpc("matricular", { p_aluno: carlos.id, p_turma: tCheia.id })).erro, "o primeiro aluno entra na turma de um lugar");
r = await secretaria.rpc("aluno_guardar", { p: { nome: `Daniel Fora ${corrida}`, encarregado: { id: enc.id } } });
const daniel = r.d;
r = await secretaria.rpc("matricular", { p_aluno: daniel.id, p_turma: tCheia.id });
ok(!!r.erro && /cheia/.test(r.erro), "a turma cheia recusa o segundo aluno", js(r));
ok(!!(await dona.rpc("turma_guardar", { p: { id: tCheia.id, classe_id: c1.id, nome: cheia } })).erro, "a turma com alunos não muda de classe");

// professores
r = await prof1.rpc("alunos", { p_turma: t1a.id });
const vistoProf = r.d?.find((a) => a.id === zac.id);
ok(!r.erro && !!vistoProf && vistoProf.encarregado === undefined && vistoProf.numero > 0, "o professor vê os alunos da sua turma, sem contactos", js(r));
ok(!!(await prof1.rpc("alunos", { p_turma: t1b.id })).erro, "o professor não vê os alunos de outra turma");
ok(!!(await prof1.rpc("alunos", {})).erro, "o professor não pesquisa a escola toda");
ok(!!(await prof1.rpc("matricular", { p_aluno: daniel.id, p_turma: t1a.id })).erro, "o professor não matricula");

// pesquisa
r = await secretaria.rpc("alunos", { p_texto: String(zac.processo) });
ok(!r.erro && r.d.some((a) => a.id === zac.id && a.processo === zac.processo), "o aluno encontra-se pelo número de processo", js(r));
r = await secretaria.rpc("alunos", { p_texto: `Bento Manuel ${corrida}` });
ok(!r.erro && r.d.length >= 4, "os alunos encontram-se pelo nome do encarregado", js(r));

// mudar de turma, desconto, transferir
r = await secretaria.rpc("matricula_turma", { p_matricula: matZac, p_turma: t1b.id });
ok(!r.erro && r.d?.matricula?.turma === "1.ª B", "a secretaria muda o aluno para a 1.ª B", js(r));
ok(!!(await secretaria.rpc("matricula_turma", { p_matricula: matZac, p_turma: t1b.id })).erro, "não se muda para a mesma turma");
r = await prof2.rpc("alunos", { p_turma: t1b.id });
ok(!r.erro && r.d.some((a) => a.id === zac.id), "a professora 2 passa a vê-lo", js(r));
ok(!!(await secretaria.rpc("matricula_desconto", { p_matricula: matAna, p_desconto: 50, p_motivo: "Funcionária" })).erro, "a secretaria não muda descontos");
ok(!!(await dona.rpc("matricula_desconto", { p_matricula: matAna, p_desconto: 50, p_motivo: "" })).erro, "o desconto precisa de motivo");
r = await dona.rpc("matricula_desconto", { p_matricula: matAna, p_desconto: 50, p_motivo: "Filha de funcionária" });
ok(!r.erro && Number(r.d?.matricula?.desconto_percent) === 50, "a direcção muda o desconto", js(r));
ok(!!(await secretaria.rpc("matricula_estado", { p_matricula: matZac, p_estado: "transferida", p_motivo: "Mudou de cidade" })).erro, "a secretaria não transfere");
ok(!!(await dona.rpc("matricula_estado", { p_matricula: matZac, p_estado: "concluida", p_motivo: "Fim" })).erro, "estado inválido é recusado");
r = await dona.rpc("matricula_estado", { p_matricula: matZac, p_estado: "transferida", p_motivo: "Mudou para o Huambo" });
ok(!r.erro && r.d?.matricula === null && r.d?.historico?.[0]?.estado === "transferida", "a direcção transfere o aluno; fica no histórico", js(r));
r = await secretaria.rpc("matricular", { p_aluno: zac.id, p_turma: t1a.id });
ok(!r.erro && r.d?.matricula?.turma === "1.ª A", "depois de transferido pode voltar a matricular-se", js(r));
r = await secretaria.rpc("aluno_guardar", { p: { id: zac.id, nome: `Zacarias Bento ${corrida}`, sexo: "m", observacoes: "Alergia a amendoim" } });
ok(!r.erro && r.d?.observacoes === "Alergia a amendoim" && r.d?.encarregado?.id === enc.id, "a secretaria actualiza a ficha sem perder o encarregado", js(r));

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
