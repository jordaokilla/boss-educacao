"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ClipboardCheck, Printer } from "lucide-react";
import { api } from "@/lib/api";
import { TURNO } from "@/lib/formato";
import { trimestreDeHoje, trimestresDoAno } from "@/lib/trimestres";
import type { Eu, Turma as TTurma } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { AvisoCopia, Classificacao, ErroDeCarga, useCarga } from "@/components/comum";
import { CHAVES } from "@/lib/semRede";

function Alunos({ eu, turma }: { eu: Eu; turma: TTurma }) {
  const professor = eu.papel === "professor";
  const { dados, erro, recarregar, copiaEm } = useCarga(
    async () => (professor ? api.alunosDaTurma(turma.id) : (await api.alunos(null, turma.id)).map((a) => ({ id: a.id, processo: a.processo, nome: a.nome, numero: a.matricula?.numero ?? null, sexo: a.sexo }))),
    [turma.id, professor],
    CHAVES.alunos(turma.id),
  );
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  if (dados.length === 0) return <p className="text-sm text-muted">Ainda não há alunos matriculados nesta turma.</p>;
  const lista = [...dados].sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999));
  return (
    <>
    <AvisoCopia em={copiaEm} />
    <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
      {lista.map((a) => {
        const corpo = (
          <>
            <span className="w-8 shrink-0 text-right text-sm text-muted tabular-nums">{a.numero ?? "—"}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{a.nome}</span>
            <span className="shrink-0 text-sm text-muted">{a.sexo?.toUpperCase()}</span>
          </>
        );
        return (
          <li key={a.id}>
            {professor ? (
              <div className="flex items-center gap-3 px-4 py-2.5">{corpo}</div>
            ) : (
              <Link href={`/aluno?a=${a.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-divider">{corpo}</Link>
            )}
          </li>
        );
      })}
    </ul>
    </>
  );
}

/** As disciplinas da turma: quem dá cada uma e o caminho para a pauta (lançar ou ver as notas). */
function Disciplinas({ eu, turma }: { eu: Eu; turma: TTurma }) {
  const professor = eu.papel === "professor";
  const director = turma.director_id === eu.user_id;
  if (turma.professores.length === 0) return <p className="text-sm text-muted">A classe desta turma ainda não tem disciplinas (Gestão › Classes).</p>;
  return (
    <ul className="space-y-2">
      {turma.professores.map((p) => {
        const minha = p.professor_id === eu.user_id || eu.papel === "direccao";
        const pode = !professor || minha || director;
        return (
          <li key={p.disciplina_id} className="card flex items-center justify-between gap-3 p-3.5">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{p.disciplina}</span>
              <span className="block truncate text-sm text-muted">{p.professor ?? "Sem professor"}</span>
            </span>
            {pode && (
              <Link href={`/pauta?t=${turma.id}&d=${p.disciplina_id}`} className={`btn btn-sm shrink-0 ${minha ? "btn-primary" : "btn-ghost"}`}>
                {minha ? "Lançar notas" : "Ver notas"}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Pauta da turma num trimestre: todas as disciplinas, as negativas e as faltas (direcção, secretaria e director de turma). */
function PautaDaTurma({ turma }: { turma: TTurma }) {
  const anos = useCarga(() => api.anos(), [], CHAVES.anos);
  const trimestres = trimestresDoAno(anos.dados);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const tri = escolhido ?? trimestreDeHoje(trimestres)?.id ?? null;
  const { dados: p, erro, recarregar } = useCarga(() => (tri ? api.pautaTurma(turma.id, tri) : Promise.resolve(null)), [turma.id, tri]);
  if (anos.erro && !anos.dados) return <ErroDeCarga erro={anos.erro} onTentar={anos.recarregar} />;
  if (!anos.dados) return <Carregar />;
  if (trimestres.length === 0) return <p className="text-sm text-muted">O ano lectivo ainda não tem trimestres (Gestão › Ano lectivo).</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div role="radiogroup" aria-label="Trimestre" className="flex gap-1.5">
          {trimestres.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={tri === t.id} className={`tab ${tri === t.id ? "tab-on" : ""}`} onClick={() => setEscolhido(t.id)}>
              {t.numero}.º trimestre
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}><Printer size={15} aria-hidden />Imprimir</button>
      </div>
      {erro && !p ? (
        <ErroDeCarga erro={erro} onTentar={recarregar} />
      ) : !p ? (
        <Carregar />
      ) : (
        <>
          <div className="hidden print:block">
            <h2 className="font-display text-xl font-bold">Pauta · {p.turma} · {p.trimestre}.º trimestre</h2>
            {p.director && <p className="text-sm">Director(a) de turma: {p.director}</p>}
          </div>
          {!p.fechado && <p className="text-sm text-muted print:hidden">Trimestre por fechar: as notas ainda podem mudar.</p>}
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-3 py-2 font-semibold">N.º</th>
                  <th className="px-3 py-2 font-semibold">Aluno</th>
                  {p.disciplinas.map((d) => (
                    <th key={d.id} className="px-2 py-2 text-center font-semibold" title={`${d.nome} · ${d.lancadas} notas lançadas`}>{d.sigla ?? d.nome}</th>
                  ))}
                  <th className="px-2 py-2 text-center font-semibold" title="Negativas">Neg.</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Faltas (justificadas)">Faltas</th>
                </tr>
              </thead>
              <tbody>
                {p.alunos.map((a) => (
                  <tr key={a.matricula_id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 text-muted tabular-nums">{a.numero ?? "—"}</td>
                    <td className="px-3 py-2 font-semibold whitespace-nowrap">{a.nome}</td>
                    {p.disciplinas.map((d) => <td key={d.id} className="px-2 py-2 text-center"><Classificacao valor={a.notas[d.id]} /></td>)}
                    <td className={`px-2 py-2 text-center tabular-nums ${a.negativas > 0 ? "font-semibold text-danger" : "text-muted"}`}>{a.negativas}</td>
                    <td className="px-2 py-2 text-center tabular-nums text-muted">{a.faltas.faltas + a.faltas.justificadas}{a.faltas.justificadas > 0 && ` (${a.faltas.justificadas})`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">Classificação de 0 a 20, arredondada. Abaixo de 10 é negativa.</p>
        </>
      )}
    </div>
  );
}

const ABAS = [
  { v: "alunos", nome: "Alunos" },
  { v: "notas", nome: "Notas" },
  { v: "pauta", nome: "Pauta" },
] as const;
type Aba = (typeof ABAS)[number]["v"];

function Turma({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("t") ?? "";
  const { dados, erro, recarregar } = useCarga(() => api.turmas(), [], CHAVES.turmas);
  const [aba, setAba] = useState<Aba>((params.get("aba") as Aba | null) ?? "alunos");
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  const t = dados.find((x) => x.id === id);
  if (!t) return <ErroDeCarga erro="Turma não encontrada (ou não é uma das suas)." onTentar={() => router.push("/turmas")} />;
  const vePauta = eu.papel !== "professor" || t.director_id === eu.user_id;
  const abas = ABAS.filter((a) => a.v !== "pauta" || vePauta);
  const mudar = (v: Aba) => { setAba(v); router.replace(`/turma?t=${id}&aba=${v}`, { scroll: false }); };

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <Link href="/turmas" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />Turmas</Link>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="h-title">{t.designacao}</h1>
            <p className="text-sm text-muted">
              {t.alunos}/{t.capacidade} alunos · {TURNO[t.turno]}{t.sala && ` · sala ${t.sala.replace(/^sala\s*/i, "")}`}{t.director && ` · director(a): ${t.director}`}
            </p>
          </div>
          <Link href={`/chamada?t=${t.id}`} className="btn btn-primary btn-sm"><ClipboardCheck size={15} aria-hidden />Chamada</Link>
        </div>
      </div>
      <nav aria-label="Secções da turma" className="flex gap-1.5 overflow-x-auto print:hidden">
        {abas.map((x) => (
          <button key={x.v} type="button" aria-current={aba === x.v ? "page" : undefined} className={`tab ${aba === x.v ? "tab-on" : ""}`} onClick={() => mudar(x.v)}>
            {x.nome}
          </button>
        ))}
      </nav>
      {aba === "alunos" && <Alunos eu={eu} turma={t} />}
      {aba === "notas" && <Disciplinas eu={eu} turma={t} />}
      {aba === "pauta" && vePauta && <PautaDaTurma turma={t} />}
    </div>
  );
}

export function PaginaTurma() {
  return <Moldura papeis={["direccao", "secretaria", "professor"]}>{(eu) => <Turma eu={eu} />}</Moldura>;
}
