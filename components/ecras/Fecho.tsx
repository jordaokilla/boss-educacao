"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { FORMA, data, hora, kz } from "@/lib/formato";
import type { Eu, Forma } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { BotaoTalao } from "@/components/BotaoTalao";
import { Erro, ErroDeCarga, useAccao, useCarga } from "@/components/comum";
import { ParaConferirCartao } from "@/components/ParaConferir";

/** Fecho do dia da secretaria: o dinheiro por forma de pagamento, o que se recebeu e as facturas emitidas. */
function Fecho({ eu }: { eu: Eu }) {
  const { dados: f, erro, recarregar, setDados } = useCarga(() => api.fecho(), []);
  const antigos = useCarga(() => (eu.papel === "direccao" ? api.fechos() : Promise.resolve([])), [eu.papel]);
  const [nota, setNota] = useState("");
  const a = useAccao();
  if (erro && !f) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!f) return <Carregar />;
  const largura = eu.escola?.largura_talao ?? 80;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/hoje" className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft size={15} aria-hidden />Hoje</Link>
      <h1 className="h-title">Fecho do dia {data(f.dia, true)}</h1>
      <div className="card divide-y divide-line px-4 py-1">
        {(["numerario", "multicaixa", "transferencia"] as Forma[]).map((k) => (
          <div key={k} className="flex justify-between py-2.5 text-[15px]"><span className="text-muted">{FORMA[k]}</span><span className="tabular-nums">{kz(f.dinheiro[k])}</span></div>
        ))}
        <div className="flex justify-between py-2.5 font-display text-lg font-bold"><span>Recebido</span><span className="tabular-nums">{kz(f.dinheiro.recebido)}</span></div>
        {f.dinheiro.multas > 0 && <div className="flex justify-between py-2.5 text-[15px]"><span className="text-muted">Das quais multas</span><span className="tabular-nums">{kz(f.dinheiro.multas)}</span></div>}
        {f.dinheiro.bolsas_facturadas > 0 && <div className="flex justify-between py-2.5 text-[15px]"><span className="text-muted">Facturado às bolsas (a crédito)</span><span className="tabular-nums">{kz(f.dinheiro.bolsas_facturadas)}</span></div>}
      </div>
      <p className="text-sm text-muted">
        Propinas pagas {f.propinas_pagas} · matrículas pagas {f.matriculas_pagas} · novas matrículas {f.novas_matriculas}
      </p>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold">Facturas do dia</h2>
        {f.pagamentos.length === 0 ? (
          <p className="text-sm text-muted">Ainda não se recebeu nada hoje.</p>
        ) : (
          <ul className="card divide-y divide-line px-4">
            {f.pagamentos.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 py-3 text-[15px]">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{g.numero}{g.aluno && ` · ${g.aluno.nome}`}</span>
                  <span className="block truncate text-sm text-muted">{g.hora} · {g.formas.map((x) => FORMA[x.forma]).join(" + ")}{g.por && ` · ${g.por}`}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums">{kz(g.total)}</span>
                  {g.tipo === "FR" && <BotaoTalao factura={g.id} largura={largura} className="btn btn-ghost btn-sm" texto="Talão" />}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {f.para_conferir && (
        <ParaConferirCartao itens={f.para_conferir} podeConferir={eu.papel === "direccao"} onMudou={(novos) => setDados({ ...f, para_conferir: novos })} />
      )}

      {f.ja_fechado ? (
        <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-semibold text-success">
          Este dia já está fechado{f.por && ` por ${f.por}`}{f.fechado_em && ` às ${hora(f.fechado_em)}`}.{f.nota && ` Nota: ${f.nota}`}
        </p>
      ) : (
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await a.fazer(() => api.fechar(null, nota)); if (r) { setDados({ ...r, para_conferir: r.para_conferir ?? f.para_conferir, ja_fechado: true }); antigos.recarregar(); } }}>
          <p className="text-sm text-muted">Conte o numerário na gaveta: deve bater com o valor acima. Depois de fechar, o dia fica registado com o que se recebeu.</p>
          <textarea className="field" rows={2} maxLength={600} placeholder="Nota do dia (opcional)" aria-label="Nota do dia" value={nota} onChange={(e) => setNota(e.target.value)} />
          <Erro texto={a.erro} />
          <button type="submit" className="btn btn-strong w-full" disabled={a.ocupado}>{a.ocupado ? "A fechar…" : "Fechar o dia"}</button>
        </form>
      )}

      {eu.papel === "direccao" && (antigos.dados?.length ?? 0) > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Dias fechados</h2>
          <ul className="card divide-y divide-line px-4">
            {antigos.dados!.map((d) => (
              <li key={d.dia} className="flex justify-between gap-3 py-3 text-[15px]">
                <span><span className="font-semibold">{data(d.dia, true)}</span> <span className="text-sm text-muted">· {d.por ?? ""} às {hora(d.fechado_em)}</span></span>
                <span className="tabular-nums">{kz(d.recebido)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function PaginaFecho() {
  return <Moldura papeis={["direccao", "secretaria"]}>{(eu) => <Fecho eu={eu} />}</Moldura>;
}
