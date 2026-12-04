"use client";
import { useState } from "react";
import { ArrowLeft, EyeOff, Lock, LockOpen, MessageSquare, Plus, RotateCcw, Send } from "lucide-react";
import { api } from "@/lib/api";
import { data, hora, plural } from "@/lib/formato";
import type { AutorForum, Conversa, EspacoForum } from "@/lib/tipos";
import { Carregar } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { Erro, ErroDeCarga, useAccao, useCarga } from "@/components/comum";

const quando = (iso: string) => `${data(iso)} às ${hora(iso)}`;

const COR_AUTOR: Record<AutorForum, string> = {
  escola: "bg-accent-soft text-accent-text",
  encarregado: "bg-divider text-ink",
  aluno: "bg-divider text-ink",
};

function Autor({ nome, tipo }: { nome: string; tipo: AutorForum }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {tipo === "escola" && <span className={`pill ${COR_AUTOR.escola}`}>Escola</span>}
      <span className="truncate text-sm font-semibold">{nome}</span>
    </span>
  );
}

/**
 * As conversas de um espaço do fórum de uma turma (encarregados ou alunos) e o botão para abrir uma nova.
 * Serve a escola e o portal: a base decide quem entra e com que nome.
 */
export function ListaForum({ turma, espaco, onAbrir, explicacao }: {
  turma: string;
  espaco: EspacoForum;
  onAbrir: (topico: string) => void;
  explicacao?: string;
}) {
  const { dados: f, erro, recarregar } = useCarga(() => api.forum(turma, espaco), [turma, espaco]);
  const [nova, setNova] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const accao = useAccao();
  if (erro && !f) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!f) return <Carregar />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{explicacao ?? `Fórum dos ${espaco} da ${f.turma.nome}.`}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setNova(true); accao.setErro(null); }}>
          <Plus size={15} aria-hidden />Nova conversa
        </button>
      </div>
      {f.topicos.length === 0 ? (
        <div className="card p-5 text-center text-[15px] text-muted">Ainda não há conversas. Pode abrir a primeira.</div>
      ) : (
        <ul className="space-y-2">
          {f.topicos.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onAbrir(t.id)} className={`card block w-full p-3.5 text-left ${t.oculto ? "opacity-60" : ""}`}>
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 text-[15px] font-semibold">{t.titulo}</span>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-muted"><MessageSquare size={14} aria-hidden />{t.respostas}</span>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                  <Autor nome={t.autor} tipo={t.autor_tipo} />
                  <span>· {quando(t.ultima)}</span>
                  {t.fechado && <span className="pill bg-divider text-muted">Fechada</span>}
                  {t.oculto && <span className="pill bg-danger-soft text-danger">Retirada</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Folha aberta={nova} titulo="Nova conversa" onFechar={() => setNova(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const c = await accao.fazer(() => api.forumNovo(turma, espaco, titulo, texto));
            if (c) {
              setNova(false);
              setTitulo("");
              setTexto("");
              await recarregar();
              onAbrir(c.id);
            }
          }}
        >
          <p className="text-sm text-muted">Escreve como <strong className="text-ink">{f.eu.nome}</strong>. Todos os {espaco} da turma e a escola vão ler.</p>
          <div>
            <label className="field-label" htmlFor="f-titulo">Assunto</label>
            <input id="f-titulo" className="field" maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} required minLength={3} />
          </div>
          <div>
            <label className="field-label" htmlFor="f-texto">Mensagem</label>
            <textarea id="f-texto" className="field min-h-32" maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} required />
          </div>
          <p className="text-xs text-muted">Não escreva números de telefone, moradas nem outros dados pessoais. A escola pode retirar mensagens que não respeitem as regras.</p>
          <Erro texto={accao.erro} />
          <button type="submit" className="btn btn-primary w-full" disabled={accao.ocupado}>{accao.ocupado ? "A publicar…" : "Publicar"}</button>
        </form>
      </Folha>
    </div>
  );
}

/** Uma conversa com as respostas. Os moderadores (direcção, secretaria, director de turma) retiram e fecham. */
export function ConversaForum({ topico, onVoltar }: { topico: string; onVoltar: () => void }) {
  const { dados: c, erro, recarregar, setDados } = useCarga(() => api.forumTopico(topico), [topico]);
  const [texto, setTexto] = useState("");
  const accao = useAccao();
  if (erro && !c) return <ErroDeCarga erro={erro} onTentar={onVoltar} />;
  if (!c) return <Carregar />;
  const mod = c.eu.moderador;
  const fazer = async (f: () => Promise<Conversa | { ok: true }>) => {
    const r = await accao.fazer(f);
    if (r && "mensagens" in r) setDados(r);
    else if (r) onVoltar();
  };
  const podeResponder = !c.oculto && (!c.fechado || mod);

  return (
    <div className="space-y-4">
      <button type="button" onClick={onVoltar} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />Conversas</button>
      <article className={`card space-y-2 p-4 ${c.oculto ? "opacity-70" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          {c.fechado && <span className="pill bg-divider text-muted">Fechada</span>}
          {c.oculto && <span className="pill bg-danger-soft text-danger">Retirada</span>}
        </div>
        <h1 className="h-title">{c.titulo}</h1>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted"><Autor nome={c.autor} tipo={c.autor_tipo} /><span>· {quando(c.data)}</span></p>
        <p className="text-[15px] whitespace-pre-wrap">{c.texto}</p>
        {(mod || c.meu) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {!c.oculto && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado}
                onClick={() => confirm("Retirar esta conversa? Deixa de aparecer a todos.") && fazer(() => api.forumOcultar("topico", c.id))}>
                <EyeOff size={15} aria-hidden />Retirar
              </button>
            )}
            {c.oculto && mod && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={async () => { await accao.fazer(() => api.forumOcultar("topico", c.id, false)); await recarregar(); }}>
                <RotateCcw size={15} aria-hidden />Repor
              </button>
            )}
            {mod && !c.oculto && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={() => fazer(() => api.forumFechar(c.id, !c.fechado))}>
                {c.fechado ? <><LockOpen size={15} aria-hidden />Reabrir</> : <><Lock size={15} aria-hidden />Fechar</>}
              </button>
            )}
          </div>
        )}
      </article>

      <section className="space-y-2" aria-label="Respostas">
        <h2 className="text-sm font-semibold text-muted">{c.mensagens.length === 0 ? "Ainda sem respostas" : plural(c.mensagens.length, "resposta", "respostas")}</h2>
        {c.mensagens.map((m) => (
          <div key={m.id} className={`card space-y-1 p-3.5 ${m.oculto ? "opacity-60" : ""}`}>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <Autor nome={m.autor} tipo={m.autor_tipo} /><span>· {quando(m.data)}</span>
              {m.oculto && <span className="pill bg-danger-soft text-danger">Retirada</span>}
            </p>
            <p className="text-[15px] whitespace-pre-wrap">{m.texto}</p>
            {!m.oculto && (mod || m.meu) && (
              <button type="button" className="text-sm font-semibold text-muted underline hover:text-ink" disabled={accao.ocupado}
                onClick={() => confirm("Retirar esta mensagem?") && fazer(() => api.forumOcultar("resposta", m.id))}>
                Retirar
              </button>
            )}
            {m.oculto && mod && (
              <button type="button" className="text-sm font-semibold text-muted underline hover:text-ink" disabled={accao.ocupado}
                onClick={() => fazer(() => api.forumOcultar("resposta", m.id, false))}>
                Repor
              </button>
            )}
          </div>
        ))}
      </section>

      {podeResponder ? (
        <form
          className="card space-y-3 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await accao.fazer(() => api.forumResponder(c.id, texto));
            if (r) {
              setDados(r);
              setTexto("");
            }
          }}
        >
          <label className="field-label" htmlFor="f-resposta">Responder como {c.eu.nome}</label>
          <textarea id="f-resposta" className="field min-h-24" maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} required />
          <Erro texto={accao.erro} />
          <button type="submit" className="btn btn-primary w-full" disabled={accao.ocupado || !texto.trim()}>
            <Send size={15} aria-hidden />{accao.ocupado ? "A enviar…" : "Enviar"}
          </button>
        </form>
      ) : (
        <>
          <Erro texto={accao.erro} />
          <p className="card p-4 text-center text-sm text-muted">{c.oculto ? "Esta conversa foi retirada." : "Esta conversa está fechada pela escola."}</p>
        </>
      )}
    </div>
  );
}
