"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { data, nota } from "@/lib/formato";
import { trimestresDoAno } from "@/lib/trimestres";
import type { Eu, Pauta as TPauta } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { AvisoCopia, Classificacao, Erro, ErroDeCarga, useAccao, useCarga, useCargaComCopia } from "@/components/comum";
import { CHAVES, comPendentesPauta, guardarNotas, lerPauta, mediaDe, notasPorEnviar } from "@/lib/semRede";
import { useFila } from "@/lib/sem-rede/react";

type Campo = "continua" | "prova";

/** «12,5» → 12.5; vazio → null; inválido → NaN. */
function lerNota(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (t === "") return null;
  return /^\d{1,2}(\.\d)?$/.test(t) ? Number(t) : NaN;
}

const media = mediaDe;

/** A pauta de uma disciplina num trimestre: o professor lança a avaliação contínua e a prova (0 a 20). */
function Pauta({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const turma = params.get("t") ?? "";
  const disciplina = params.get("d") ?? "";
  const tri = params.get("tri") || null;
  const anos = useCarga(() => api.anos(), [], CHAVES.anos);
  // Sem internet, a pauta vem da cópia do aparelho; as notas por enviar aparecem já aplicadas.
  const { dados: base, erro, recarregar, setDados, copiaEm } = useCargaComCopia(() => lerPauta(turma, disciplina, tri), [turma, disciplina, tri]);
  const fila = useFila();
  const pendentes = base ? notasPorEnviar(turma, disciplina, base.trimestre.id, fila) : [];
  const ultima = pendentes[pendentes.length - 1]?.id ?? null;
  const p = base ? comPendentesPauta(base, fila) : null;
  const [valores, setValores] = useState<Record<string, Record<Campo, string>>>({});
  const [mudados, setMudados] = useState<Set<string>>(new Set());
  const [guardado, setGuardado] = useState<"servidor" | "aparelho" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const acc = useAccao();
  // Quando chega uma pauta nova (outro trimestre, a que se acabou de guardar, ou a guardada no aparelho), os campos partem dela.
  const [vinda, setVinda] = useState<{ base: TPauta | null; ultima: string | null }>({ base: null, ultima: null });
  // As notas guardadas no aparelho chegaram ao BOSS: volta a ler a pauta do servidor.
  const tinhaPendentes = useRef(pendentes.length > 0);
  useEffect(() => {
    if (tinhaPendentes.current && pendentes.length === 0) {
      setGuardado((g) => (g === "aparelho" ? null : g));
      void recarregar();
    }
    tinhaPendentes.current = pendentes.length > 0;
  }, [pendentes.length, recarregar]);
  if (base && p && (base !== vinda.base || (ultima && ultima !== vinda.ultima))) {
    setVinda({ base, ultima });
    setValores(Object.fromEntries(p.alunos.map((a) => [a.matricula_id, { continua: a.continua === null ? "" : nota(a.continua), prova: a.prova === null ? "" : nota(a.prova) }])));
    setMudados(new Set());
  }

  if (!turma || !disciplina) return <ErroDeCarga erro="Escolha a turma e a disciplina." onTentar={() => router.push("/turmas")} />;
  if (erro && !p) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!p) return <Carregar />;
  const trimestres = trimestresDoAno(anos.dados);
  const editavel = p.pode_lancar && !p.trimestre.fechado;
  const invalidos = [...mudados].filter((m) => Number.isNaN(lerNota(valores[m]?.continua ?? "")) || Number.isNaN(lerNota(valores[m]?.prova ?? "")));
  const mudar = (m: string, campo: Campo, v: string) => {
    setValores({ ...valores, [m]: { ...valores[m], [campo]: v } });
    setMudados(new Set(mudados).add(m));
    setGuardado(null);
    setAviso(null);
  };

  return (
    <div className="space-y-4 pb-24">
      <div>
        <Link href={`/turma?t=${turma}&aba=notas`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />{p.turma}</Link>
        <h1 className="h-title mt-1">{p.disciplina}</h1>
        <p className="text-sm text-muted">
          {p.professor ?? "Sem professor"} · contínua {p.peso_continua}% e prova {100 - p.peso_continua}%
        </p>
      </div>
      <AvisoCopia em={copiaEm} />
      {trimestres.length > 0 && (
        <div role="radiogroup" aria-label="Trimestre" className="flex gap-1.5">
          {trimestres.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={p.trimestre.id === t.id}
              className={`tab ${p.trimestre.id === t.id ? "tab-on" : ""}`}
              onClick={() => router.replace(`/pauta?t=${turma}&d=${disciplina}&tri=${t.id}`, { scroll: false })}
            >
              {t.numero}.º{t.fechado && " · fechado"}
            </button>
          ))}
        </div>
      )}
      <p className="text-sm text-muted">
        {p.trimestre.numero}.º trimestre, de {data(p.trimestre.inicio)} a {data(p.trimestre.fim)}.
        {p.trimestre.fechado ? " Fechado: as notas já não mudam." : !p.pode_lancar ? " Só vê: as notas lança-as quem dá a disciplina." : " Escreva de 0 a 20, com uma casa decimal no máximo (12,5)."}
      </p>

      {p.alunos.length === 0 ? (
        <p className="text-sm text-muted">Ainda não há alunos matriculados nesta turma.</p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          <li className="hidden grid-cols-[2rem_1fr_5.5rem_5.5rem_3.5rem_3rem] items-center gap-2 px-3 py-2 text-sm font-semibold text-muted sm:grid">
            <span>N.º</span><span>Aluno</span><span className="text-center">Contínua</span><span className="text-center">Prova</span><span className="text-center">Média</span><span className="text-center">Nota</span>
          </li>
          {p.alunos.map((a) => {
            const v = valores[a.matricula_id] ?? { continua: "", prova: "" };
            const c = lerNota(v.continua);
            const pr = lerNota(v.prova);
            const m = mudados.has(a.matricula_id) ? media(c, pr, p.peso_continua) : a.media;
            const cl = m === null ? null : Math.floor(m + 0.5);
            return (
              <li key={a.matricula_id} className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-2 gap-y-2 px-3 py-2.5 sm:grid-cols-[2rem_1fr_5.5rem_5.5rem_3.5rem_3rem]">
                <span className="text-sm text-muted tabular-nums">{a.numero ?? "—"}</span>
                <span className="min-w-0 font-semibold sm:col-auto">{a.nome}</span>
                <span className="text-center text-lg sm:hidden"><Classificacao valor={cl} /></span>
                <span className="col-span-3 grid grid-cols-[1fr_1fr_3.5rem] items-end gap-2 pl-10 sm:contents sm:pl-0">
                  {(["continua", "prova"] as Campo[]).map((campo) => {
                    const x = campo === "continua" ? c : pr;
                    const rotulo = campo === "continua" ? "Contínua" : "Prova";
                    return (
                      <label key={campo} className="block text-center">
                        <span className="mb-0.5 block text-xs text-muted sm:sr-only">{rotulo}</span>
                        {editavel ? (
                          <input
                            className={`field w-full text-center tabular-nums ${Number.isNaN(x) || (x !== null && x > 20) ? "border-danger" : ""}`}
                            inputMode="decimal"
                            aria-label={`${rotulo} de ${a.nome}`}
                            value={v[campo]}
                            onChange={(e) => mudar(a.matricula_id, campo, e.target.value)}
                          />
                        ) : (
                          <span className="block py-2 tabular-nums">{nota(x)}</span>
                        )}
                      </label>
                    );
                  })}
                  <span className="block text-center">
                    <span className="mb-0.5 block text-xs text-muted sm:sr-only">Média</span>
                    <span className="block py-2 text-sm text-muted tabular-nums">{nota(m)}</span>
                  </span>
                  <span className="hidden text-center text-lg sm:block"><Classificacao valor={cl} /></span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {editavel && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface print:hidden">
          <div className="container-x flex items-center gap-3 py-3">
            <p className="min-w-0 flex-1 text-sm">
              {invalidos.length > 0 ? (
                <span className="font-semibold text-danger">Há notas que não são de 0 a 20 com uma casa decimal.</span>
              ) : aviso ? (
                <span className="font-semibold text-accent-text">{aviso}</span>
              ) : guardado === "aparelho" ? (
                <span className="font-semibold text-accent-text">Guardadas neste aparelho. Seguem para o BOSS quando a ligação voltar.</span>
              ) : guardado === "servidor" ? (
                <span className="font-semibold text-success">Notas guardadas.</span>
              ) : pendentes.length > 0 && mudados.size === 0 ? (
                <span className="font-semibold text-accent-text">Há notas guardadas neste aparelho, por enviar.</span>
              ) : mudados.size > 0 ? (
                `${mudados.size} ${mudados.size === 1 ? "aluno alterado" : "alunos alterados"}`
              ) : (
                "Sem alterações"
              )}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={acc.ocupado || mudados.size === 0 || invalidos.length > 0}
              onClick={async () => {
                const notas = [...mudados].map((m) => ({ matricula_id: m, continua: lerNota(valores[m].continua), prova: lerNota(valores[m].prova) }));
                const r = await acc.fazer(() => guardarNotas({ turma, disciplina, trimestre: p.trimestre.id, notas }, { turma: p.turma, disciplina: p.disciplina, trimestre: p.trimestre.numero }));
                if (!r) return;
                if (!r.resposta) return setGuardado("aparelho");
                if (r.resposta.estado === "recusado") return acc.setErro(r.resposta.mensagem ?? "As notas não ficaram guardadas.");
                if (r.pauta) setDados(r.pauta);
                setGuardado("servidor");
                setAviso(r.resposta.estado === "aviso" ? r.resposta.mensagem ?? null : null);
              }}
            >
              {acc.ocupado ? "A guardar…" : "Guardar as notas"}
            </button>
          </div>
          {acc.erro && <div className="container-x pb-3"><Erro texto={acc.erro} /></div>}
        </div>
      )}
      {!editavel && eu.papel === "direccao" && !p.trimestre.fechado && (
        <p className="text-sm text-muted">Para lançar notas desta disciplina, ponha-se como professor dela em Gestão › Turmas.</p>
      )}
    </div>
  );
}

export function PaginaPauta() {
  return <Moldura papeis={["direccao", "secretaria", "professor"]}>{(eu) => <Pauta eu={eu} />}</Moldura>;
}
