"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { api } from "@/lib/api";
import { TURNO, data, nota } from "@/lib/formato";
import type { Eu } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { Classificacao, ErroDeCarga, useCarga } from "@/components/comum";

/** O boletim de notas do aluno no ano: as classificações de cada trimestre, a média anual e as faltas. Pronto a imprimir. */
function Boletim({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const aluno = params.get("a") ?? "";
  const { dados: b, erro, recarregar } = useCarga(() => api.boletim(aluno), [aluno]);
  if (!aluno) return <ErroDeCarga erro="Aluno não indicado." onTentar={() => router.back()} />;
  if (erro && !b) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!b) return <Carregar />;
  const provisorias = b.disciplinas.some((d) => d.notas.some((n) => n.provisoria && n.classificacao !== null));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {eu.papel === "professor" ? (
          <button type="button" onClick={() => router.back()} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />Voltar</button>
        ) : (
          <Link href={`/aluno?a=${aluno}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />{b.aluno.nome}</Link>
        )}
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}><Printer size={15} aria-hidden />Imprimir</button>
      </div>

      <article className="card space-y-5 p-5 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-display text-xl font-bold">{b.escola}</p>
            {b.empresa.nome !== b.escola && <p className="text-sm text-muted">{b.empresa.nome}</p>}
            <p className="text-sm text-muted">{[b.empresa.nif && `NIF ${b.empresa.nif}`, b.empresa.morada].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="sm:text-right">
            <p className="font-display text-lg font-bold">Boletim de notas</p>
            <p className="text-sm text-muted">Ano lectivo {b.ano}</p>
          </div>
        </header>

        <dl className="grid gap-x-6 gap-y-1 text-[15px] sm:grid-cols-2">
          <div><dt className="inline text-muted">Aluno: </dt><dd className="inline font-semibold">{b.aluno.nome}</dd></div>
          <div><dt className="inline text-muted">Processo: </dt><dd className="inline">{b.aluno.processo}{b.aluno.numero && ` · n.º ${b.aluno.numero}`}</dd></div>
          <div><dt className="inline text-muted">Turma: </dt><dd className="inline">{b.turma} · {TURNO[b.turno]}</dd></div>
          {b.aluno.nascimento && <div><dt className="inline text-muted">Nascimento: </dt><dd className="inline">{data(b.aluno.nascimento, true)}</dd></div>}
          {b.director && <div><dt className="inline text-muted">Director(a) de turma: </dt><dd className="inline">{b.director}</dd></div>}
          {b.encarregado && <div><dt className="inline text-muted">Encarregado: </dt><dd className="inline">{b.encarregado}</dd></div>}
        </dl>

        <div className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="border-b border-line text-left text-sm text-muted">
                <th className="py-2 pr-3 font-semibold">Disciplina</th>
                {b.trimestres.map((t) => <th key={t.id} className="px-2 py-2 text-center font-semibold">{t.numero}.º T</th>)}
                <th className="py-2 pl-2 text-center font-semibold">Média anual</th>
              </tr>
            </thead>
            <tbody>
              {b.disciplinas.map((d) => (
                <tr key={d.nome} className="border-b border-line last:border-0">
                  <td className="py-2 pr-3 font-semibold">{d.nome}</td>
                  {b.trimestres.map((t) => {
                    const n = d.notas.find((x) => x.trimestre === t.numero);
                    return (
                      <td key={t.id} className="px-2 py-2 text-center" title={n?.media !== null && n?.media !== undefined ? `contínua ${nota(n.continua)} · prova ${nota(n.prova)} · média ${nota(n.media)}` : undefined}>
                        <Classificacao valor={n?.classificacao} />
                        {n?.provisoria && n.classificacao !== null && <sup className="text-muted">*</sup>}
                      </td>
                    );
                  })}
                  <td className="py-2 pl-2 text-center font-bold"><Classificacao valor={d.media_anual === null ? null : Math.floor(d.media_anual + 0.5)} /></td>
                </tr>
              ))}
              <tr className="text-sm text-muted">
                <td className="py-2 pr-3">Faltas (justificadas)</td>
                {b.trimestres.map((t) => (
                  <td key={t.id} className="px-2 py-2 text-center tabular-nums">{t.faltas.faltas + t.faltas.justificadas}{t.faltas.justificadas > 0 && ` (${t.faltas.justificadas})`}</td>
                ))}
                <td className="py-2 pl-2 text-center tabular-nums">{b.faltas.faltas + b.faltas.justificadas}{b.faltas.justificadas > 0 && ` (${b.faltas.justificadas})`}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer className="space-y-1 text-xs text-muted">
          <p>Classificações de 0 a 20. Média do trimestre: contínua {b.peso_continua}% e prova {100 - b.peso_continua}%.</p>
          {provisorias && <p>* Trimestre ainda por fechar: a classificação pode mudar.</p>}
          <div className="hidden grid-cols-2 gap-10 pt-14 print:grid">
            <p className="border-t border-ink pt-1 text-center">O(A) Director(a) de turma</p>
            <p className="border-t border-ink pt-1 text-center">O(A) Encarregado(a) de educação</p>
          </div>
        </footer>
      </article>
    </div>
  );
}

export function PaginaBoletim() {
  return <Moldura papeis={["direccao", "secretaria", "professor"]}>{(eu) => <Boletim eu={eu} />}</Moldura>;
}
