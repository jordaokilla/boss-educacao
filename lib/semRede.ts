"use client";
/**
 * A escola sem internet: liga a peça comum (lib/sem-rede) às funções do esquema `educacao`.
 *
 *  - Âmbito: as cópias e a fila são da pessoa e da escola (estabelecimento). Outra conta no mesmo aparelho nunca as vê,
 *    e saem todas ao sair da conta.
 *  - Só se guarda o necessário para a chamada e as notas: as turmas, os trimestres, a lista de alunos de cada turma
 *    (número, nome e sexo), a chamada e a pauta. Nunca contactos, encarregados, dinheiro, nem as notas das faltas
 *    (motivos como «atestado médico»): a base mantém-nas ao receber a chamada.
 *  - O professor recebe as cópias das suas turmas logo ao entrar com internet. A direcção e a secretaria guardam só o
 *    que abrirem.
 *  - Acções que se fazem sem internet: guardar a chamada e lançar notas. Tudo o resto (propinas, matrículas, fecho,
 *    portal, avisos) precisa de ligação.
 */
import { api, eFalhaDeRede } from "./api";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { hojeEmLuanda } from "./formato";
import { apagarCopias, definirAmbito, guardarCopia, lerCopia } from "./sem-rede/copias";
import { apagarFila, definirFalhaDeRede, definirSessaoTerminada, fazer, filaActual, mudouAmbito, porEnviar, registarEnviador, type Accao, type RespostaEnvio } from "./sem-rede/fila";
import { definirSonda, estaLigado, marcarLigado, marcarSemRede } from "./sem-rede/ligacao";
import { lerComCopia } from "./sem-rede/react";
import { trimestresDoAno } from "./trimestres";
import type { AnoLectivo, Chamada, Eu, Marca, Pauta, RespostaSemRede, Turma } from "./tipos";

// ------------------------------------------------------------------ aparelho e âmbito

const CHAVE_APARELHO = "boss-educacao-aparelho";
const CHAVE_EU = "boss-educacao-eu";

/** O número deste aparelho (fica no navegador; vai com cada envio, para se saber de onde veio). */
export function aparelhoId(): string {
  try {
    let id = localStorage.getItem(CHAVE_APARELHO);
    if (!id) {
      id = typeof crypto.randomUUID === "function" ? crypto.randomUUID()
        : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));
      localStorage.setItem(CHAVE_APARELHO, id);
    }
    return id;
  } catch {
    return "00000000-0000-4000-8000-000000000000";
  }
}

/** A última ficha da pessoa (para abrir a aplicação sem internet). Só a de quem está com a sessão aberta. */
export function guardarEu(eu: Eu) {
  try { localStorage.setItem(CHAVE_EU, JSON.stringify({ eu, em: Date.now() })); } catch { /* sem armazenamento */ }
}

export function euGuardado(userId: string): Eu | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_EU) ?? "null") as { eu: Eu; em: number } | null;
    if (!v || v.eu.user_id !== userId || Date.now() - v.em > 3 * 24 * 60 * 60 * 1000) return null;
    return v.eu;
  } catch {
    return null;
  }
}

const ambitoDe = (eu: Eu) => `educacao:${eu.user_id}:${eu.escola?.id ?? eu.company_id ?? "-"}`;

let preparado: string | null = null;

/** Chamado quando a sessão fica pronta: âmbito, sonda, e as cópias de que o professor vai precisar. */
export function prepararSemRede(eu: Eu) {
  // Só quem tem papel na escola (a ficha de quem ainda não foi posto na equipa não abre nada sem internet).
  if (!eu.activo || !eu.papel) return;
  guardarEu(eu);
  const ambito = ambitoDe(eu);
  definirFalhaDeRede(eFalhaDeRede);
  definirSessaoTerminada((e) => /sessão terminou|JWT|token/i.test(String((e as Error)?.message ?? e)));
  definirSonda(async () => {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 5000);
    try {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_KEY }, cache: "no-store", signal: c.signal });
      return r.status < 500;
    } finally {
      clearTimeout(t);
    }
  });
  if (preparado !== ambito) {
    preparado = ambito;
    definirAmbito(ambito);
    void mudouAmbito();
  }
  void aquecer(eu);
}

/** Ao sair da conta: as cópias e a fila desta pessoa saem do aparelho. */
export async function limparSemRede() {
  // Primeiro tira o âmbito (uma leitura que ainda esteja a chegar já não guarda nada), depois apaga.
  const ambito = preparado;
  definirAmbito(null);
  preparado = null;
  if (ambito) {
    await apagarCopias(ambito);
    await apagarFila(ambito);
  }
  try { localStorage.removeItem(CHAVE_EU); } catch { /* nada */ }
}

/** Quantas acções estão por enviar (para avisar antes de sair da conta). */
export function quantasPorEnviar(): number {
  return porEnviar().length;
}

// ------------------------------------------------------------------ leituras com cópia

export const CHAVES = {
  turmas: "turmas",
  anos: "anos",
  alunos: (turma: string) => `alunos:${turma}`,
  chamada: (turma: string, dia: string, disciplina: string | null) => `chamada:${turma}:${dia}:${disciplina ?? "-"}`,
  /** Os alunos activos da turma (número e nome), para abrir a chamada de um dia que não ficou guardado. */
  baseChamada: (turma: string) => `chamada-base:${turma}`,
  pauta: (turma: string, disciplina: string, trimestre: string | null) => `pauta:${turma}:${disciplina}:${trimestre ?? "-"}`,
};

export function comCopia<T>(chave: string, ler: () => Promise<T>) {
  return lerComCopia(chave, ler, eFalhaDeRede);
}

type ComCopia<T> = { dados: T; copiaEm: number | null };

/** A chamada guarda-se sem as notas das faltas: o motivo de uma justificação não fica no aparelho. */
const semNotas = (c: Chamada): Chamada => ({ ...c, alunos: c.alunos.map((a) => ({ ...a, nota: null })) });

/**
 * A chamada de uma turma num dia. Sem internet: a cópia desse dia; se não houver, uma chamada por fazer montada com os
 * alunos da última chamada guardada da turma e os trimestres guardados (a chamada de hoje abre mesmo que a internet
 * tenha caído antes de se abrir a aplicação).
 */
export async function lerChamada(turma: string, dia: string, disciplina: string | null): Promise<ComCopia<Chamada>> {
  const chave = CHAVES.chamada(turma, dia, disciplina);
  try {
    const c = semNotas(await api.chamada(turma, dia, disciplina));
    marcarLigado();
    void guardarCopia(chave, c);
    void guardarCopia(CHAVES.baseChamada(turma), { turma: c.turma, alunos: c.alunos.map((a) => ({ matricula_id: a.matricula_id, numero: a.numero, nome: a.nome })) });
    return { dados: c, copiaEm: null };
  } catch (erro) {
    if (!eFalhaDeRede(erro)) throw erro;
    marcarSemRede();
    const copia = await lerCopia<Chamada>(chave);
    if (copia) return { dados: copia.dados, copiaEm: copia.em };
    const base = await lerCopia<{ turma: string; alunos: { matricula_id: string; numero: number | null; nome: string }[] }>(CHAVES.baseChamada(turma));
    if (!base) throw erro;
    const anos = await lerCopia<AnoLectivo[]>(CHAVES.anos);
    const turmas = await lerCopia<Turma[]>(CHAVES.turmas);
    const tri = trimestresDoAno(anos?.dados ?? null).find((t) => t.inicio <= dia && dia <= t.fim) ?? null;
    const nomeDisciplina = disciplina ? turmas?.dados.find((t) => t.id === turma)?.professores.find((p) => p.disciplina_id === disciplina)?.disciplina ?? null : null;
    return {
      dados: {
        turma: base.dados.turma, turma_id: turma, dia, disciplina: nomeDisciplina,
        trimestre: tri ? { id: tri.id, numero: tri.numero, fechado: tri.fechado } : null,
        feita: false, feita_por: null, feita_em: null,
        alunos: base.dados.alunos.map((a) => ({ ...a, estado: "presente" as Marca, nota: null })),
      },
      copiaEm: base.em,
    };
  }
}

/** A pauta de uma disciplina. A do trimestre de hoje fica guardada também com o número do trimestre. */
export async function lerPauta(turma: string, disciplina: string, trimestre: string | null): Promise<ComCopia<Pauta>> {
  const r = await comCopia(CHAVES.pauta(turma, disciplina, trimestre), () => api.pauta(turma, disciplina, trimestre));
  if (r.copiaEm === null && !trimestre) void guardarCopia(CHAVES.pauta(turma, disciplina, r.dados.trimestre.id), r.dados);
  return r;
}

let ultimoAquecer = 0;

/**
 * Com ligação, o professor fica com as cópias das suas turmas: a lista de alunos, a chamada de hoje de cada disciplina
 * que dá e a pauta do trimestre (no máximo de 5 em 5 minutos). A direcção e a secretaria só as turmas e os trimestres.
 */
async function aquecer(eu: Eu) {
  if (!estaLigado() || Date.now() - ultimoAquecer < 5 * 60 * 1000) return;
  ultimoAquecer = Date.now();
  try {
    await comCopia(CHAVES.anos, () => api.anos());
    const { dados: turmas } = await comCopia(CHAVES.turmas, () => api.turmas());
    if (eu.papel !== "professor") return;
    const hoje = hojeEmLuanda();
    for (const t of turmas.filter((x) => x.activo)) {
      const director = t.director_id === eu.user_id;
      const minhas = t.professores.filter((p) => director || p.professor_id === eu.user_id).map((p) => p.disciplina_id);
      try {
        await comCopia(CHAVES.alunos(t.id), () => api.alunosDaTurma(t.id));
        for (const d of director ? [null, ...minhas] : minhas) await lerChamada(t.id, hoje, d);
        for (const d of t.professores.filter((p) => p.professor_id === eu.user_id)) await lerPauta(t.id, d.disciplina_id, null);
      } catch {
        /* fica a cópia anterior */
      }
    }
  } catch {
    /* fica a cópia anterior */
  }
}

// ------------------------------------------------------------------ enviadores

const ESTADO_FILA: Record<RespostaSemRede["estado"], RespostaEnvio["estado"]> = {
  feito: "feito",
  ultrapassado: "aviso",
  recusado: "recusado",
};

const resposta = (r: RespostaSemRede): RespostaEnvio => ({ estado: ESTADO_FILA[r.estado], mensagem: r.mensagem, resultado: r });

export type Marcado = { matricula_id: string; estado: Exclude<Marca, "presente">; nota?: string | null };
export interface ArgsChamada { turma: string; dia: string; disciplina: string | null; marcados: Marcado[] }
export type NotaLancada = { matricula_id: string; continua: number | null; prova: number | null };
export interface ArgsNotas { turma: string; disciplina: string; trimestre: string; notas: NotaLancada[] }

registarEnviador("chamada", async (a) => {
  const x = a as Accao<ArgsChamada>;
  return resposta(await api.chamadaSemRede(x.id, x.args.turma, x.args.dia, x.args.disciplina, x.args.marcados, x.feita_em, aparelhoId()));
});
registarEnviador("notas", async (a) => {
  const x = a as Accao<ArgsNotas>;
  return resposta(await api.notasSemRede(x.id, x.args.turma, x.args.disciplina, x.args.trimestre, x.args.notas, x.feita_em, aparelhoId()));
});

const diaCurto = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Guarda a chamada (com ou sem internet). `chamada`: a chamada nova quando a base respondeu logo. */
export async function guardarChamada(args: ArgsChamada, nomes: { turma: string; disciplina: string | null }) {
  const r = await fazer<ArgsChamada>("chamada", args, `Chamada da ${nomes.turma}${nomes.disciplina ? ` (${nomes.disciplina})` : ""}, ${diaCurto(args.dia)}`);
  const c = (r.resposta?.resultado as { chamada?: Chamada | null } | undefined)?.chamada ?? null;
  if (c) void guardarCopia(CHAVES.chamada(args.turma, args.dia, args.disciplina), semNotas(c));
  return { ...r, chamada: c ? semNotas(c) : null };
}

/** Lança as notas (com ou sem internet). `pauta`: a pauta nova quando a base respondeu logo. */
export async function guardarNotas(args: ArgsNotas, nomes: { turma: string; disciplina: string; trimestre: number }) {
  const n = args.notas.length;
  const r = await fazer<ArgsNotas>("notas", args, `Notas de ${nomes.disciplina}, ${nomes.turma}, ${nomes.trimestre}.º trimestre (${n} ${n === 1 ? "aluno" : "alunos"})`);
  const p = (r.resposta?.resultado as { pauta?: Pauta | null } | undefined)?.pauta ?? null;
  if (p) void guardarCopia(CHAVES.pauta(args.turma, args.disciplina, args.trimestre), p);
  return { ...r, pauta: p };
}

// ------------------------------------------------------------------ o que está por enviar, no ecrã

const mesmaChamada = (a: Accao, turma: string, dia: string, disciplina: string | null) => {
  const x = a.args as ArgsChamada;
  return a.tipo === "chamada" && x.turma === turma && x.dia === dia && x.disciplina === disciplina;
};

/** A chamada por enviar deste dia (a última feita), se houver. */
export function chamadaPorEnviar(turma: string, dia: string, disciplina: string | null, fila: Accao[] = filaActual()): Accao<ArgsChamada> | null {
  const l = porEnviar(fila).filter((a) => mesmaChamada(a, turma, dia, disciplina));
  return (l[l.length - 1] as Accao<ArgsChamada> | undefined) ?? null;
}

/**
 * A chamada com a que está por enviar já aplicada (o ecrã mostra o que a pessoa fez). A chamada devolvida pela base
 * traz o nome da disciplina e não o número, por isso o ecrã passa o número que tem na pesquisa (?d=…).
 */
export function comPendentesChamada(c: Chamada, disciplina: string | null, fila: Accao[] = filaActual()): Chamada {
  const a = chamadaPorEnviar(c.turma_id, c.dia, disciplina, fila);
  if (!a) return c;
  const marcas = new Map(a.args.marcados.map((m) => [m.matricula_id, m]));
  return {
    ...c, feita: true, feita_em: a.feita_em,
    alunos: c.alunos.map((x) => ({ ...x, estado: marcas.get(x.matricula_id)?.estado ?? "presente" })),
  };
}

/** As notas por enviar desta pauta (todas as acções, pela ordem em que foram feitas). */
export function notasPorEnviar(turma: string, disciplina: string, trimestre: string, fila: Accao[] = filaActual()): Accao<ArgsNotas>[] {
  return porEnviar(fila).filter((a) => {
    const x = a.args as ArgsNotas;
    return a.tipo === "notas" && x.turma === turma && x.disciplina === disciplina && x.trimestre === trimestre;
  }) as Accao<ArgsNotas>[];
}

/** A média como a base a calcula: contínua e prova com o peso da escola, a uma casa decimal. */
export function mediaDe(c: number | null, p: number | null, peso: number): number | null {
  if (c === null || p === null || Number.isNaN(c) || Number.isNaN(p)) return null;
  return Math.round((c * peso + p * (100 - peso)) / 10) / 10;
}

/** A pauta com as notas por enviar já aplicadas. */
export function comPendentesPauta(p: Pauta, fila: Accao[] = filaActual()): Pauta {
  const pend = notasPorEnviar(p.turma_id, p.disciplina_id, p.trimestre.id, fila);
  if (pend.length === 0) return p;
  const notas = new Map<string, NotaLancada>();
  for (const a of pend) for (const n of a.args.notas) notas.set(n.matricula_id, n);
  return {
    ...p,
    alunos: p.alunos.map((a) => {
      const n = notas.get(a.matricula_id);
      if (!n) return a;
      const media = mediaDe(n.continua, n.prova, p.peso_continua);
      return { ...a, continua: n.continua, prova: n.prova, media, classificacao: media === null ? null : Math.floor(media + 0.5) };
    }),
  };
}
