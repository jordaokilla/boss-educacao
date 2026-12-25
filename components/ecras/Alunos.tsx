"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { SEM_LIGACAO, api } from "@/lib/api";
import type { Eu } from "@/lib/tipos";
import { AlunosSemInternet } from "@/components/SemInternet";
import { Carregar, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { FichaAluno } from "@/components/FichaAluno";
import { ErroDeCarga, useCarga } from "@/components/comum";

/** A lista dos alunos: procurar por nome, processo, documento ou encarregado; filtrar pela turma. */
function Alunos({ eu }: { eu: Eu }) {
  const router = useRouter();
  const params = useSearchParams();
  const [texto, setTexto] = useState(params.get("q") ?? "");
  const [procura, setProcura] = useState(texto);
  const [turma, setTurma] = useState(params.get("turma") ?? "");
  const [novo, setNovo] = useState(params.get("novo") === "1");
  useEffect(() => {
    const t = setTimeout(() => setProcura(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]);
  const turmas = useCarga(() => api.turmas(), []);
  const { dados, erro, recarregar } = useCarga(() => api.alunos(procura || null, turma || null), [procura, turma]);

  // Sem internet: só a cópia das propinas por pagar, para receber com a Factura-Recibo emitida neste aparelho.
  if (erro === SEM_LIGACAO && !dados) {
    return (
      <div className="space-y-4">
        <h1 className="h-title">Alunos</h1>
        <AlunosSemInternet eu={eu} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-title">Alunos</h1>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setNovo(true)}><Plus size={15} aria-hidden />Novo aluno</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_14rem]">
        <label className="relative block">
          <span className="sr-only">Procurar aluno</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
          <input className="field pl-9" type="search" placeholder="Nome, n.º de processo, BI ou encarregado" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <select className="field" aria-label="Turma" value={turma} onChange={(e) => setTurma(e.target.value)}>
          <option value="">Todas as turmas</option>
          {turmas.dados?.filter((t) => t.activo).map((t) => <option key={t.id} value={t.id}>{t.designacao}</option>)}
        </select>
      </div>

      {erro && !dados ? (
        <ErroDeCarga erro={erro} onTentar={recarregar} />
      ) : !dados ? (
        <Carregar />
      ) : dados.length === 0 ? (
        <div className="card p-5 text-center">
          <p className="text-[15px] text-muted">{procura || turma ? "Nenhum aluno encontrado." : "Ainda não há alunos. Comece por criar o primeiro."}</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">{dados.length === 300 ? "Os primeiros 300 alunos: afine a procura." : `${dados.length} ${dados.length === 1 ? "aluno" : "alunos"}`}</p>
          <ul className="space-y-2">
            {dados.map((a) => (
              <li key={a.id}>
                <Link href={`/aluno?a=${a.id}`} className="card flex items-center justify-between gap-3 p-3.5 hover:border-muted">
                  <span className="min-w-0">
                    <span className={`block truncate text-[15px] font-semibold ${a.activo ? "" : "text-muted line-through"}`}>{a.nome}</span>
                    <span className="block truncate text-sm text-muted">
                      Processo {a.processo}
                      {a.encarregado && ` · ${a.encarregado.nome}`}
                    </span>
                  </span>
                  <span className={`shrink-0 text-sm ${a.matricula ? "font-semibold" : "text-muted"}`}>
                    {a.matricula ? a.matricula.turma : "Sem matrícula"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <Folha aberta={novo} titulo="Novo aluno" onFechar={() => setNovo(false)}>
        <FichaAluno aluno={null} onGuardado={(a) => router.push(`/aluno?a=${a.id}&matricular=1`)} />
      </Folha>
    </div>
  );
}

export function PaginaAlunos() {
  return <Moldura papeis={["direccao", "secretaria"]}>{(eu) => <Alunos eu={eu} />}</Moldura>;
}
