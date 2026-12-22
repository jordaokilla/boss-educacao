"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { mensagem } from "@/lib/api";
import { ESTADO_COBRANCA, MARCA, data, hojeEmLuanda, hora } from "@/lib/formato";
import { comCopia } from "@/lib/semRede";
import type { EstadoCobranca, Marca } from "@/lib/tipos";

/** Faixa de erro de uma acção. */
export function Erro({ texto }: { texto: string | null | undefined }) {
  return texto ? <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="alert">{texto}</p> : null;
}

export function ErroDeCarga({ erro, onTentar }: { erro: string; onTentar: () => void }) {
  return (
    <div className="card p-5" role="alert">
      <p className="text-[15px]">{erro}</p>
      <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={onTentar}>Tentar de novo</button>
    </div>
  );
}

const COR_COBRANCA: Record<EstadoCobranca, string> = {
  aberta: "bg-divider text-ink",
  paga: "bg-success-soft text-success",
  facturada: "bg-accent-soft text-accent-text",
  anulada: "bg-divider text-muted",
};

export function EstadoCobrancaPill({ estado, atrasada }: { estado: EstadoCobranca; atrasada?: boolean }) {
  if (estado === "aberta" && atrasada) return <span className="pill bg-danger-soft text-danger">Em atraso</span>;
  return <span className={`pill ${COR_COBRANCA[estado]}`}>{ESTADO_COBRANCA[estado]}</span>;
}

const COR_MARCA: Record<Marca, string> = {
  presente: "bg-success-soft text-success",
  falta: "bg-danger-soft text-danger",
  atraso: "bg-accent-soft text-accent-text",
  justificada: "bg-divider text-ink",
};

export function MarcaPill({ marca }: { marca: Marca }) {
  return <span className={`pill ${COR_MARCA[marca]}`}>{MARCA[marca]}</span>;
}

/** Classificação de 0 a 20: a negativa (abaixo de 10) a vermelho. */
export function Classificacao({ valor }: { valor: number | null | undefined }) {
  if (valor === null || valor === undefined) return <span className="text-muted">—</span>;
  return <span className={`font-semibold tabular-nums ${valor < 10 ? "text-danger" : ""}`}>{valor}</span>;
}

/** Carrega dados de uma função e volta a carregar quando `deps` mudam, quando se pede e quando o ecrã volta a aparecer. */
export function useCarga<T>(carregar: () => Promise<T>, deps: unknown[], chave?: string | null) {
  return useCargaComCopia<T>(async () => (chave ? comCopia(chave, carregar) : { dados: await carregar(), copiaEm: null }), [deps, chave ?? null]);
}

/**
 * Como `useCarga`, para leituras que, sem internet, podem vir da cópia guardada no aparelho (`copiaEm` diz de quando é;
 * nulo quando veio do servidor).
 */
export function useCargaComCopia<T>(carregar: () => Promise<{ dados: T; copiaEm: number | null }>, deps: unknown[]) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiaEm, setCopiaEm] = useState<number | null>(null);
  const funcao = useRef(carregar);
  useEffect(() => {
    funcao.current = carregar;
  });
  const chave = JSON.stringify(deps);
  const recarregar = useCallback(async () => {
    try {
      const r = await funcao.current();
      setDados(r.dados);
      setCopiaEm(r.copiaEm);
      setErro(null);
    } catch (err) {
      setErro(mensagem(err));
    }
    // `chave` muda quando os dados a pedir mudam (o dia, o aluno, a turma): volta a carregar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  useEffect(() => {
    const t = setTimeout(recarregar, 0);
    const aoVoltar = () => document.visibilityState === "visible" && recarregar();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [recarregar]);
  return { dados, erro, recarregar, setDados, copiaEm };
}

/** «Sem internet · cópia das 10:42»: por cima dos dados que vieram do aparelho. */
export function AvisoCopia({ em }: { em: number | null | undefined }) {
  if (!em) return null;
  const iso = new Date(em).toISOString();
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date(em));
  const quando = dia === hojeEmLuanda() ? `das ${hora(iso)}` : `de ${data(dia)}, às ${hora(iso)}`;
  return (
    <p className="rounded-xl border border-line bg-divider px-3.5 py-2 text-sm text-muted print:hidden" role="status">
      Sem internet · a mostrar a cópia {quando}, guardada neste aparelho.
    </p>
  );
}

/** Botão de acção que mostra «a fazer…» e o erro por baixo. */
export function useAccao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fazer = useCallback(async <T,>(f: () => Promise<T>): Promise<T | null> => {
    setOcupado(true);
    setErro(null);
    try {
      return await f();
    } catch (err) {
      setErro(mensagem(err));
      return null;
    } finally {
      setOcupado(false);
    }
  }, []);
  return { ocupado, erro, setErro, fazer };
}

/** Escolha entre opções em botões (forma de pagamento, papel, estado). */
export function Escolha<T extends string>({ valor, opcoes, onMudar, nome }: { valor: T | null; opcoes: { v: T; nome: string }[]; onMudar: (v: T) => void; nome: string }) {
  return (
    <div role="radiogroup" aria-label={nome} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(opcoes.length, 3)}, minmax(0, 1fr))` }}>
      {opcoes.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={valor === o.v}
          onClick={() => onMudar(o.v)}
          className={`flex min-h-12 items-center justify-center rounded-xl border px-2 text-center text-sm font-semibold ${valor === o.v ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"}`}
        >
          {o.nome}
        </button>
      ))}
    </div>
  );
}
