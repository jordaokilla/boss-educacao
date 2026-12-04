"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { data, hora } from "@/lib/formato";
import type { AvisoEscola, EspacoForum, Eu, ParaAviso, Turma } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { ConversaForum, ListaForum } from "@/components/Forum";
import { Erro, ErroDeCarga, Escolha, useAccao, useCarga } from "@/components/comum";

const PARA: { v: ParaAviso; nome: string }[] = [
  { v: "encarregados", nome: "Encarregados" },
  { v: "alunos", nome: "Alunos" },
  { v: "todos", nome: "Todos" },
];
const PARA_NOME: Record<ParaAviso, string> = { encarregados: "Encarregados", alunos: "Alunos", todos: "Encarregados e alunos" };

/** As turmas de quem está a ver: a escola toda para a direcção e a secretaria; as suas para o professor. */
function minhasTurmas(eu: Eu, turmas: Turma[]): Turma[] {
  const activas = turmas.filter((t) => t.activo);
  if (eu.papel !== "professor") return activas;
  return activas.filter((t) => t.director_id === eu.user_id || t.professores.some((p) => p.professor_id === eu.user_id));
}

function Avisos({ eu, turmas }: { eu: Eu; turmas: Turma[] }) {
  const { dados: avisos, erro, recarregar, setDados } = useCarga(() => api.avisos(), []);
  const professor = eu.papel === "professor";
  const [novo, setNovo] = useState(false);
  const [turma, setTurma] = useState<string>(professor ? (turmas[0]?.id ?? "") : "");
  const [para, setPara] = useState<ParaAviso>("encarregados");
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const accao = useAccao();
  if (erro && !avisos) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!avisos) return <Carregar />;

  const retirar = async (v: AvisoEscola) => {
    if (!confirm(`Retirar o aviso «${v.titulo}»? Deixa de aparecer no portal.`)) return;
    const r = await accao.fazer(async () => { await api.avisoApagar(v.id); return true; });
    if (r) setDados(avisos.filter((x) => x.id !== v.id));
  };
  const podeRetirar = (v: AvisoEscola) => !professor || v.autor_id === eu.user_id;

  return (
    <div className="space-y-3">
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={professor && turmas.length === 0} onClick={() => { setNovo(true); accao.setErro(null); }}>
          <Plus size={15} aria-hidden />Novo aviso
        </button>
      </div>
      <Erro texto={novo ? null : accao.erro} />
      {avisos.length === 0 ? (
        <div className="card p-5 text-center text-[15px] text-muted">Ainda não há avisos neste ano lectivo.</div>
      ) : (
        <ul className="space-y-2">
          {avisos.map((v) => (
            <li key={v.id} className="card space-y-1.5 p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 text-[15px] font-semibold">{v.titulo}</h2>
                {podeRetirar(v) && (
                  <button type="button" className="shrink-0 text-muted hover:text-danger" aria-label={`Retirar o aviso ${v.titulo}`} disabled={accao.ocupado} onClick={() => retirar(v)}>
                    <Trash2 size={16} aria-hidden />
                  </button>
                )}
              </div>
              <p className="flex flex-wrap gap-1.5 text-sm">
                <span className="pill bg-divider text-ink">{v.turma ? v.turma.nome : "Escola inteira"}</span>
                <span className="pill bg-accent-soft text-accent-text">{PARA_NOME[v.para]}</span>
              </p>
              <p className="text-[15px] whitespace-pre-wrap">{v.texto}</p>
              <p className="text-sm text-muted">{v.autor} · {data(v.data)} às {hora(v.data)}</p>
            </li>
          ))}
        </ul>
      )}

      <Folha aberta={novo} titulo="Novo aviso" onFechar={() => setNovo(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const v = await accao.fazer(() => api.avisoPublicar({ turma_id: turma || null, para, titulo, texto }));
            if (v) {
              setDados([v, ...avisos]);
              setNovo(false);
              setTitulo("");
              setTexto("");
            }
          }}
        >
          <div>
            <label className="field-label" htmlFor="a-turma">Turma</label>
            <select id="a-turma" className="field" value={turma} onChange={(e) => setTurma(e.target.value)} required={professor}>
              {!professor && <option value="">Escola inteira</option>}
              {turmas.map((t) => <option key={t.id} value={t.id}>{t.designacao}</option>)}
            </select>
          </div>
          <div>
            <span className="field-label">Para quem</span>
            <Escolha nome="Para quem" valor={para} opcoes={PARA} onMudar={setPara} />
          </div>
          <div>
            <label className="field-label" htmlFor="a-titulo">Título</label>
            <input id="a-titulo" className="field" maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
          </div>
          <div>
            <label className="field-label" htmlFor="a-texto">Texto</label>
            <textarea id="a-texto" className="field min-h-32" maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} required />
          </div>
          <p className="text-xs text-muted">O aviso aparece no portal de quem tem acesso. A escola não envia mensagens a quem não a contactou primeiro.</p>
          <Erro texto={accao.erro} />
          <button type="submit" className="btn btn-primary w-full" disabled={accao.ocupado}>{accao.ocupado ? "A publicar…" : "Publicar o aviso"}</button>
        </form>
      </Folha>
    </div>
  );
}

function ForumDaEscola({ turmas }: { turmas: Turma[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const turma = params.get("t") && turmas.some((t) => t.id === params.get("t")) ? params.get("t")! : (turmas[0]?.id ?? "");
  const espaco: EspacoForum = params.get("s") === "alunos" ? "alunos" : "encarregados";
  const conversa = params.get("c");
  const ir = (t: string, s: EspacoForum, c?: string | null) =>
    router.replace(`/avisos?v=forum&t=${t}&s=${s}${c ? `&c=${c}` : ""}`, { scroll: false });

  if (turmas.length === 0) {
    return <div className="card p-5 text-center text-[15px] text-muted">Ainda não há turmas. O fórum é de cada turma.</div>;
  }
  if (conversa) return <ConversaForum topico={conversa} onVoltar={() => ir(turma, espaco)} />;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-end">
        <div>
          <label className="field-label" htmlFor="f-turma">Turma</label>
          <select id="f-turma" className="field" value={turma} onChange={(e) => ir(e.target.value, espaco)}>
            {turmas.map((t) => <option key={t.id} value={t.id}>{t.designacao}</option>)}
          </select>
        </div>
        <Escolha nome="Espaço do fórum" valor={espaco} opcoes={[{ v: "encarregados", nome: "Encarregados" }, { v: "alunos", nome: "Alunos" }]} onMudar={(s) => ir(turma, s)} />
      </div>
      <ListaForum key={`${turma}-${espaco}`} turma={turma} espaco={espaco} onAbrir={(c) => ir(turma, espaco, c)}
        explicacao="A escola responde e modera (a direcção, a secretaria e o director de turma podem retirar mensagens e fechar conversas)." />
    </div>
  );
}

function Comunicacao({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const vista = params.get("v") === "forum" ? "forum" : "avisos";
  const { dados, erro, recarregar } = useCarga(() => api.turmas(), []);
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  const turmas = minhasTurmas(eu, dados);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="h-title">Avisos e fórum</h1>
        <p className="text-sm text-muted">O que a escola publica no portal dos encarregados e dos alunos (edu.boss.ao).</p>
      </div>
      <nav aria-label="Secções" className="flex gap-1.5 overflow-x-auto">
        {([["avisos", "Avisos"], ["forum", "Fórum das turmas"]] as const).map(([v, nome]) => (
          <button key={v} type="button" aria-current={vista === v ? "page" : undefined} className={`tab ${vista === v ? "tab-on" : ""}`}
            onClick={() => router.replace(v === "forum" ? "/avisos?v=forum" : "/avisos", { scroll: false })}>
            {nome}
          </button>
        ))}
      </nav>
      {vista === "avisos" ? <Avisos eu={eu} turmas={turmas} /> : <ForumDaEscola turmas={turmas} />}
    </div>
  );
}

export function PaginaComunicacao() {
  return <Moldura papeis={["direccao", "secretaria", "professor"]}>{(eu) => <Comunicacao eu={eu} />}</Moldura>;
}
