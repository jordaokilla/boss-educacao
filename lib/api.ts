"use client";
import { supabase } from "./supabase";
import { marcarLigado, marcarSemRede } from "./sem-rede/ligacao";
import { BASE_DE_TESTES } from "./config";
import type {
  AcessoDado, AcessosPortal, AvisoEscola, BoletimPortal, Conversa, EspacoForum, FaltasPortal, Forum, ParaAviso, PortalEu,
  PropinasPortal, ResumoPortal, TipoPortal,
  Aluno, AlunoDaTurma, AnoLectivo, Bolsa, Boletim, Chamada, Classe, Cliente, ContaAluno, Disciplina, Divida, DocIdent,
  EncarregadoEncontrado, EstadoTrimestre, Eu, Faltas, Fecho, FechoGuardado, ParaConferir, Forma, Marca, MembroEquipa, Nivel, Pagamento,
  Painel, Papel, Pauta, PautaTurma, Pessoa, ProdutoBoss, TipoEscola, Turma, Turno, RespostaSemRede,
} from "./tipos";

export const SEM_LIGACAO = "Sem ligação ao servidor. Verifique a internet e tente de novo.";

/** A falha é de rede (sem internet, servidor fora de alcance), e não uma resposta da base. */
export function eFalhaDeRede(err: unknown): boolean {
  const m = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : String(err ?? "");
  return !m || m === SEM_LIGACAO || /fetch|network|Failed to|Load failed/i.test(m);
}

/** Mensagem para a pessoa: a da base (já em português) ou uma genérica quando a falha é de rede. */
export function mensagem(err: unknown): string {
  const m = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  if (!m || /fetch|network|Failed to|Load failed/i.test(m)) return SEM_LIGACAO;
  if (/JWT|token/i.test(m)) return "A sessão terminou. Entre de novo.";
  return m;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  let resposta;
  try {
    resposta = await supabase().schema("educacao").rpc(fn, args);
  } catch (err) {
    marcarSemRede();
    throw new Error(mensagem(err));
  }
  const { data, error } = resposta;
  if (error) {
    const e = new Error(mensagem(error));
    if (eFalhaDeRede(e)) marcarSemRede();
    else marcarLigado();
    throw e;
  }
  marcarLigado();
  return data as T;
}

/** Pede o envio à AGT de uma factura que acabou de chegar ao BOSS (a emitida sem internet). Sem esperar pela resposta. */
export function enviarParaAgt(invoiceId: string | null | undefined): void {
  if (!invoiceId || BASE_DE_TESTES) return;
  supabase().functions.invoke("agt-submit-document", { body: { invoiceId } }).catch((e) => console.error("Envio à AGT", e));
}

/** Módulos da empresa no BOSS (esquema public): mudar de estabelecimento. */
export async function escolherCasa(casa: string | null): Promise<void> {
  const { error } = await supabase().rpc("establishment_select", { _establishment: casa });
  if (error) throw new Error(mensagem(error));
}

export interface DadosAluno {
  id?: string | null;
  nome: string;
  nascimento?: string | null;
  sexo?: "f" | "m" | null;
  documento_tipo?: DocIdent | null;
  documento?: string | null;
  naturalidade?: string | null;
  parentesco?: string | null;
  observacoes?: string | null;
  activo?: boolean;
  /** Um encarregado que já existe ({id}) ou um novo. */
  encarregado?: { id?: string | null; nome?: string; telefone?: string | null; email?: string | null; nif?: string | null; profissao?: string | null; morada?: string | null } | null;
}

/**
 * Todas as leituras e escritas passam por funções do esquema `educacao`, que conferem o papel de quem chama.
 * Nenhuma tabela se lê directamente.
 */
export const api = {
  // --- a escola
  eu: () => rpc<Eu | null>("eu"),
  activar: (nome: string, tipo: TipoEscola) => rpc<Eu>("activar", { p_nome: nome, p_tipo: tipo }),
  demoRepor: () => rpc<Eu>("demo_repor"),
  definicoesGuardar: (p: Partial<{ nome: string; tipo: TipoEscola; largura_talao: 58 | 80; dia_limite: number; multa_percent: number; peso_continua: number }>) =>
    rpc<Eu>("definicoes_guardar", { p }),

  // --- equipa
  equipa: () => rpc<MembroEquipa[]>("equipa_lista"),
  equipaDefinir: (user: string, papel: Papel | null) => rpc<MembroEquipa[]>("equipa_definir", { p_user: user, p_papel: papel }),
  professores: () => rpc<Pessoa[]>("professores"),

  // --- ano, classes, disciplinas, turmas
  anos: () => rpc<AnoLectivo[]>("anos"),
  anoGuardar: (p: { id?: string | null; nome: string; inicio: string; fim: string; actual: boolean; trimestres: { numero: number; inicio: string; fim: string }[] }) =>
    rpc<AnoLectivo[]>("ano_guardar", { p }),
  classes: () => rpc<Classe[]>("classes"),
  classeGuardar: (p: { id?: string | null; nome: string; nivel: Nivel; ordem?: number; activo?: boolean; disciplinas: string[] }) => rpc<Classe[]>("classe_guardar", { p }),
  classePrecos: (classe: string, propina: string | null, matricula: string | null) =>
    rpc<Classe[]>("classe_precos", { p_classe: classe, p_propina: propina, p_matricula: matricula }),
  disciplinas: () => rpc<Disciplina[]>("disciplinas"),
  disciplinaGuardar: (p: { id?: string | null; nome: string; sigla?: string | null; ordem?: number; activo?: boolean }) => rpc<Disciplina[]>("disciplina_guardar", { p }),
  turmas: (ano?: string | null) => rpc<Turma[]>("turmas", { p_ano: ano ?? null }),
  turmaGuardar: (p: { id?: string | null; ano_id?: string | null; classe_id: string; nome: string; turno: Turno; sala?: string | null; capacidade: number; director_id?: string | null; activo?: boolean }) =>
    rpc<Turma[]>("turma_guardar", { p }),
  turmaProfessor: (turma: string, disciplina: string, professor: string | null) =>
    rpc<Turma>("turma_professor", { p_turma: turma, p_disciplina: disciplina, p_professor: professor }),

  // --- alunos e matrículas
  alunos: (texto?: string | null, turma?: string | null) => rpc<Aluno[]>("alunos", { p_texto: texto ?? null, p_turma: turma ?? null }),
  alunosDaTurma: (turma: string) => rpc<AlunoDaTurma[]>("alunos", { p_turma: turma }),
  aluno: (id: string) => rpc<Aluno>("aluno", { p_aluno: id }),
  alunoGuardar: (p: DadosAluno) => rpc<Aluno>("aluno_guardar", { p }),
  encarregados: (texto: string) => rpc<EncarregadoEncontrado[]>("encarregados_procurar", { p_texto: texto }),
  matricular: (aluno: string, turma: string, desconto = 0, motivo?: string | null) =>
    rpc<Aluno>("matricular", { p_aluno: aluno, p_turma: turma, p_desconto: desconto, p_desconto_motivo: motivo ?? null }),
  matriculaTurma: (matricula: string, turma: string) => rpc<Aluno>("matricula_turma", { p_matricula: matricula, p_turma: turma }),
  matriculaEstado: (matricula: string, estado: "anulada" | "transferida", motivo: string) =>
    rpc<Aluno>("matricula_estado", { p_matricula: matricula, p_estado: estado, p_motivo: motivo }),
  matriculaDesconto: (matricula: string, desconto: number, motivo: string) =>
    rpc<Aluno>("matricula_desconto", { p_matricula: matricula, p_desconto: desconto, p_motivo: motivo }),
  matriculaBolsa: (matricula: string, cliente: string | null) => rpc<Aluno>("matricula_bolsa", { p_matricula: matricula, p_cliente: cliente }),

  // --- dinheiro
  produtos: (texto?: string | null) => rpc<ProdutoBoss[]>("produtos", { p_texto: texto ?? null }),
  clientes: (texto: string) => rpc<Cliente[]>("clientes", { p_texto: texto }),
  encarregadoCliente: (encarregado: string, nif: string) => rpc<Cliente>("encarregado_cliente", { p_encarregado: encarregado, p_nif: nif }),
  conta: (aluno: string) => rpc<ContaAluno>("conta", { p_aluno: aluno }),
  pagar: (p: { aluno: string; cobrancas: string[]; forma?: Forma | null; partes?: { forma: Forma; valor: number }[] | null; extras?: { product_id: string; quantidade: number }[]; cliente?: string | null; semMulta?: boolean }) =>
    rpc<Pagamento>("pagar", {
      p_aluno: p.aluno, p_cobrancas: p.cobrancas, p_forma: p.forma ?? null, p_partes: p.partes ?? null,
      p_extras: p.extras?.length ? p.extras : null, p_cliente: p.cliente ?? null, p_sem_multa: p.semMulta ?? false,
    }),
  cobrancaDispensar: (cobranca: string, motivo: string) => rpc<ContaAluno>("cobranca_dispensar", { p_cobranca: cobranca, p_motivo: motivo }),
  bolsas: () => rpc<Bolsa[]>("bolsas"),
  bolsaFacturar: (cliente: string) => rpc<Pagamento>("bolsa_facturar", { p_cliente: cliente }),
  dividas: (turma?: string | null) => rpc<Divida[]>("dividas", { p_turma: turma ?? null }),
  painel: (dia?: string | null) => rpc<Painel>("painel", { p_dia: dia ?? null }),
  pagamentosDoDia: (dia?: string | null) => rpc<Pagamento[]>("pagamentos_do_dia", { p_dia: dia ?? null }),
  fecho: (dia?: string | null) => rpc<Fecho>("fecho", { p_dia: dia ?? null }),
  fechar: (dia?: string | null, nota?: string | null) => rpc<Fecho>("fechar", { p_dia: dia ?? null, p_nota: nota ?? null }),
  fechos: () => rpc<FechoGuardado[]>("fechos"),
  conferido: (id: string) => rpc<ParaConferir[]>("conferido", { p_id: id }),

  // --- presenças e notas
  chamada: (turma: string, dia?: string | null, disciplina?: string | null) => rpc<Chamada>("chamada", { p_turma: turma, p_dia: dia ?? null, p_disciplina: disciplina ?? null }),
  chamadaGuardar: (turma: string, dia: string, disciplina: string | null, marcados: { matricula_id: string; estado: Exclude<Marca, "presente">; nota?: string | null }[]) =>
    rpc<Chamada>("chamada_guardar", { p_turma: turma, p_dia: dia, p_disciplina: disciplina, p_marcados: marcados }),
  faltas: (aluno: string) => rpc<Faltas>("faltas", { p_aluno: aluno }),
  faltaJustificar: (chamada: string, matricula: string, motivo: string) => rpc<Faltas>("falta_justificar", { p_chamada: chamada, p_matricula: matricula, p_motivo: motivo }),
  pauta: (turma: string, disciplina: string, trimestre?: string | null) => rpc<Pauta>("pauta", { p_turma: turma, p_disciplina: disciplina, p_trimestre: trimestre ?? null }),
  notasGuardar: (turma: string, disciplina: string, trimestre: string, notas: { matricula_id: string; continua: number | null; prova: number | null }[]) =>
    rpc<Pauta>("notas_guardar", { p_turma: turma, p_disciplina: disciplina, p_trimestre: trimestre, p_notas: notas }),
  pautaTurma: (turma: string, trimestre: string) => rpc<PautaTurma>("pauta_turma", { p_turma: turma, p_trimestre: trimestre }),
  trimestreEstado: (trimestre: string) => rpc<EstadoTrimestre>("trimestre_estado", { p_trimestre: trimestre }),
  trimestreFechar: (trimestre: string, mesmoAssim = false) => rpc<EstadoTrimestre>("trimestre_fechar", { p_trimestre: trimestre, p_mesmo_assim: mesmoAssim }),
  trimestreReabrir: (trimestre: string, motivo: string) => rpc<EstadoTrimestre>("trimestre_reabrir", { p_trimestre: trimestre, p_motivo: motivo }),
  boletim: (aluno: string, ano?: string | null) => rpc<Boletim>("boletim", { p_aluno: aluno, p_ano: ano ?? null }),

  // --- sem internet: a chamada e as notas passam sempre por aqui (com ou sem ligação). Cada envio leva o número único
  //     dado no aparelho e a hora em que foi feito; repetir o envio não guarda duas vezes.
  chamadaSemRede: (envio: string, turma: string, dia: string, disciplina: string | null, marcados: { matricula_id: string; estado: Exclude<Marca, "presente">; nota?: string | null }[], feitaEm: string, aparelho: string) =>
    rpc<RespostaSemRede & { chamada: Chamada | null }>("chamada_sem_rede", {
      p_envio: envio, p_turma: turma, p_dia: dia, p_disciplina: disciplina, p_marcados: marcados, p_feita_em: feitaEm, p_aparelho: aparelho,
    }),
  notasSemRede: (envio: string, turma: string, disciplina: string, trimestre: string, notas: { matricula_id: string; continua: number | null; prova: number | null }[], feitaEm: string, aparelho: string) =>
    rpc<RespostaSemRede & { pauta: Pauta | null }>("notas_sem_rede", {
      p_envio: envio, p_turma: turma, p_disciplina: disciplina, p_trimestre: trimestre, p_notas: notas, p_feita_em: feitaEm, p_aparelho: aparelho,
    }),

  // --- acesso ao portal (ficha do aluno)
  portalAcessos: (aluno: string) => rpc<AcessosPortal>("portal_acessos", { p_aluno: aluno }),
  /** Dá o acesso ou repõe a senha: a conta nasce na função `educacao-portal` (chave de serviço). */
  portalDar: async (accao: "dar" | "repor", tipo: TipoPortal, aluno: string): Promise<AcessoDado> => {
    const { data, error } = await supabase().functions.invoke("educacao-portal", { body: { accao, tipo, aluno } });
    if (error) {
      let texto = "";
      try {
        const ctx = (error as { context?: Response }).context;
        texto = ctx ? ((await ctx.json()) as { error?: string }).error ?? "" : "";
      } catch {
        // sem corpo legível
      }
      throw new Error(texto || mensagem(error));
    }
    return data as AcessoDado;
  },
  portalCortar: (tipo: TipoPortal, aluno: string) => rpc<AcessosPortal>("portal_cortar", { p_tipo: tipo, p_aluno: aluno }),
  portalReabrir: (tipo: TipoPortal, aluno: string) => rpc<AcessosPortal>("portal_reabrir", { p_tipo: tipo, p_aluno: aluno }),

  // --- avisos e fórum (a escola; o fórum também serve o portal)
  avisos: (turma?: string | null) => rpc<AvisoEscola[]>("avisos", { p_turma: turma ?? null }),
  avisoPublicar: (p: { turma_id: string | null; para: ParaAviso; titulo: string; texto: string }) => rpc<AvisoEscola>("aviso_publicar", { p }),
  avisoApagar: (aviso: string) => rpc<void>("aviso_apagar", { p_aviso: aviso }),
  forum: (turma: string, espaco: EspacoForum) => rpc<Forum>("forum", { p_turma: turma, p_espaco: espaco }),
  forumTopico: (topico: string) => rpc<Conversa>("forum_topico", { p_topico: topico }),
  forumNovo: (turma: string, espaco: EspacoForum, titulo: string, texto: string) =>
    rpc<Conversa>("forum_escrever", { p: { turma_id: turma, espaco, titulo, texto } }),
  forumResponder: (topico: string, texto: string) => rpc<Conversa>("forum_escrever", { p: { topico_id: topico, texto } }),
  forumOcultar: (tipo: "topico" | "resposta", id: string, ocultar = true) =>
    rpc<Conversa | { ok: true }>("forum_ocultar", { p_tipo: tipo, p_id: id, p_ocultar: ocultar }),
  forumFechar: (topico: string, fechado: boolean) => rpc<Conversa>("forum_fechar", { p_topico: topico, p_fechado: fechado }),
};

/** O portal do encarregado e do aluno: só lê o que é dos seus educandos. */
export const portal = {
  eu: () => rpc<PortalEu>("portal_eu"),
  senhaMudada: () => rpc<void>("portal_senha_mudada"),
  resumo: (aluno: string) => rpc<ResumoPortal>("portal_resumo", { p_aluno: aluno }),
  faltas: (aluno: string) => rpc<FaltasPortal>("portal_faltas", { p_aluno: aluno }),
  boletim: (aluno: string, ano?: string | null) => rpc<BoletimPortal>("portal_boletim", { p_aluno: aluno, p_ano: ano ?? null }),
  propinas: (aluno: string) => rpc<PropinasPortal>("portal_propinas", { p_aluno: aluno }),
  avisos: (aluno: string) => rpc<AvisoEscola[]>("portal_avisos", { p_aluno: aluno }),
};
