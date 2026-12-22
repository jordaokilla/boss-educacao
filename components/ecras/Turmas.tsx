"use client";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { api } from "@/lib/api";
import { TURNO } from "@/lib/formato";
import type { Eu } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { AvisoCopia, ErroDeCarga, useCarga } from "@/components/comum";
import { CHAVES } from "@/lib/semRede";

/** As turmas do ano lectivo. O professor vê só as suas, com as disciplinas que dá. */
function Turmas({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar, copiaEm } = useCarga(() => api.turmas(), [], CHAVES.turmas);
  const professor = eu.papel === "professor";
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  const activas = dados.filter((t) => t.activo);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="h-title">{professor ? "As minhas turmas" : "Turmas"}</h1>
        {eu.ano && <p className="text-sm text-muted">Ano lectivo {eu.ano.nome}</p>}
      </div>
      <AvisoCopia em={copiaEm} />
      {activas.length === 0 ? (
        <div className="card p-5 text-center text-[15px] text-muted">
          {professor
            ? "Ainda não tem turmas. A direcção põe-no numa turma em Gestão › Turmas, na disciplina que dá."
            : eu.papel === "direccao"
              ? "Ainda não há turmas neste ano lectivo. Crie-as em Gestão › Turmas."
              : "Ainda não há turmas neste ano lectivo."}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {activas.map((t) => {
            const minhas = t.professores.filter((p) => p.professor_id === eu.user_id).map((p) => p.disciplina);
            const director = t.director_id === eu.user_id;
            return (
              <li key={t.id} className="card flex flex-col gap-3 p-4">
                <Link href={`/turma?t=${t.id}`} className="block">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-display text-lg font-bold">{t.designacao}</span>
                    <span className="text-sm text-muted tabular-nums">{t.alunos}/{t.capacidade}</span>
                  </span>
                  <span className="block text-sm text-muted">
                    {TURNO[t.turno]}{t.sala && ` · sala ${t.sala.replace(/^sala\s*/i, "")}`}{t.director && ` · director(a): ${t.director}`}
                  </span>
                  {professor && (
                    <span className="mt-1 block text-sm">
                      {director && <strong>Director(a) de turma. </strong>}
                      {minhas.length > 0 && minhas.join(", ")}
                    </span>
                  )}
                </Link>
                <div className="flex gap-2">
                  <Link href={`/chamada?t=${t.id}`} className="btn btn-primary btn-sm flex-1"><ClipboardCheck size={15} aria-hidden />Chamada</Link>
                  <Link href={`/turma?t=${t.id}&aba=notas`} className="btn btn-ghost btn-sm flex-1">Notas</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function PaginaTurmas() {
  return <Moldura papeis={["direccao", "secretaria", "professor"]}>{(eu) => <Turmas eu={eu} />}</Moldura>;
}
