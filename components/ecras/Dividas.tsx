"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Phone } from "lucide-react";
import { api } from "@/lib/api";
import { data, kz, plural } from "@/lib/formato";
import { Carregar, Moldura } from "@/components/Moldura";
import { ErroDeCarga, useCarga } from "@/components/comum";

/**
 * Quem tem propinas em atraso, do maior valor para o menor. Liga-se ao encarregado pelo telefone:
 * a escola não envia mensagens a quem não a contactou primeiro.
 */
function Dividas() {
  const [turma, setTurma] = useState("");
  const turmas = useCarga(() => api.turmas(), []);
  const { dados, erro, recarregar } = useCarga(() => api.dividas(turma || null), [turma]);
  const total = (dados ?? []).reduce((s, d) => s + d.valor, 0);
  return (
    <div className="space-y-4">
      <div>
        <Link href="/hoje" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />Hoje</Link>
        <h1 className="h-title mt-1">Em dívida</h1>
      </div>
      <select className="field" aria-label="Turma" value={turma} onChange={(e) => setTurma(e.target.value)}>
        <option value="">Todas as turmas</option>
        {turmas.dados?.filter((t) => t.activo).map((t) => <option key={t.id} value={t.id}>{t.designacao}</option>)}
      </select>
      {erro && !dados ? (
        <ErroDeCarga erro={erro} onTentar={recarregar} />
      ) : !dados ? (
        <Carregar />
      ) : dados.length === 0 ? (
        <div className="card p-5 text-center text-[15px] text-muted">Ninguém com propinas em atraso.</div>
      ) : (
        <>
          <p className="text-sm text-muted">{plural(dados.length, "aluno", "alunos")} · {kz(total)} em atraso (sem multas)</p>
          <ul className="space-y-2">
            {dados.map((d) => (
              <li key={d.aluno_id} className="card flex items-center gap-3 p-3.5">
                <Link href={`/aluno?a=${d.aluno_id}`} className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{d.nome}</span>
                  <span className="block truncate text-sm text-muted">
                    {d.turma ?? "Sem turma"} · {d.meses > 0 ? plural(d.meses, "mês", "meses") : "matrícula"} desde {data(d.desde)}
                    {d.encarregado && ` · ${d.encarregado}`}
                  </span>
                </Link>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold text-danger tabular-nums">{kz(d.valor)}</span>
                  {d.telefone && (
                    <a href={`tel:${d.telefone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 text-sm font-semibold underline" aria-label={`Ligar a ${d.encarregado ?? "encarregado"}`}>
                      <Phone size={13} aria-hidden />Ligar
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function PaginaDividas() {
  return <Moldura papeis={["direccao", "secretaria"]}>{() => <Dividas />}</Moldura>;
}
