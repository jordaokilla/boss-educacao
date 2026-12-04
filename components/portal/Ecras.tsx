"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Download, Megaphone, Phone, Printer } from "lucide-react";
import { portal } from "@/lib/api";
import { SUPABASE_URL } from "@/lib/config";
import { TURNO, data, diaSemana, kz, mesNome, nota, plural } from "@/lib/formato";
import type { AvisoEscola, Educando, PortalEu, TotalFaltas } from "@/lib/tipos";
import { Carregar } from "@/components/Moldura";
import { Classificacao, ErroDeCarga, EstadoCobrancaPill, MarcaPill, useCarga } from "@/components/comum";
import { ConversaForum, ListaForum } from "@/components/Forum";
import { MolduraPortal, ligacao } from "./MolduraPortal";

const telLink = (t: string) => `tel:${t.replace(/[^\d+]/g, "")}`;

function Cabeca({ titulo, educando, children }: { titulo: string; educando: Educando; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="h-title">{titulo}</h1>
        <p className="text-sm text-muted">
          {educando.nome}
          {educando.turma ? ` · ${educando.turma.nome} · ${educando.turma.ano}` : " · sem matrícula activa"}
        </p>
      </div>
      {children}
    </div>
  );
}

function Totais({ t }: { t: TotalFaltas }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="card p-3 text-center"><p className="text-xs text-muted">Faltas</p><p className="font-display text-xl font-bold tabular-nums">{t.faltas}</p></div>
      <div className="card p-3 text-center"><p className="text-xs text-muted">Justificadas</p><p className="font-display text-xl font-bold tabular-nums">{t.justificadas}</p></div>
      <div className="card p-3 text-center"><p className="text-xs text-muted">Atrasos</p><p className="font-display text-xl font-bold tabular-nums">{t.atrasos}</p></div>
    </div>
  );
}

function ListaAvisos({ avisos }: { avisos: AvisoEscola[] }) {
  if (avisos.length === 0) return <div className="card p-5 text-center text-[15px] text-muted">A escola ainda não publicou avisos este ano.</div>;
  return (
    <ul className="space-y-2">
      {avisos.map((v) => (
        <li key={v.id} className="card space-y-1 p-4">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>{data(v.data, true)}</span>
            <span className="pill bg-divider text-ink">{v.turma ? v.turma.nome : "Toda a escola"}</span>
          </p>
          <h3 className="text-[15px] font-semibold">{v.titulo}</h3>
          <p className="text-[15px] whitespace-pre-wrap">{v.texto}</p>
          <p className="text-xs text-muted">{v.autor}</p>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ início

function Inicio({ eu, educando }: { eu: PortalEu; educando: Educando }) {
  const { dados: r, erro, recarregar } = useCarga(() => portal.resumo(educando.id), [educando.id]);
  const avisos = useCarga(() => portal.avisos(educando.id), [educando.id]);
  if (erro && !r) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!r) return <Carregar />;
  const p = r.propinas;
  return (
    <div className="space-y-5">
      <Cabeca titulo={eu.tipo === "aluno" ? `Olá, ${educando.nome.split(" ")[0]}` : educando.nome.split(" ")[0]} educando={educando} />

      {r.turma && (
        <section className="card grid gap-x-6 gap-y-1 p-4 text-[15px] sm:grid-cols-2">
          <p><span className="text-muted">Turma: </span><strong>{r.turma.nome}</strong> · {TURNO[r.turma.turno]}{r.turma.sala && ` · ${r.turma.sala}`}</p>
          {r.turma.numero && <p><span className="text-muted">Número: </span>{r.turma.numero}</p>}
          {r.turma.director && <p><span className="text-muted">Director(a) de turma: </span>{r.turma.director}</p>}
          {r.trimestre && <p><span className="text-muted">Agora: </span>{r.trimestre.numero}.º trimestre, até {data(r.trimestre.fim, true)}</p>}
        </section>
      )}

      {p && (
        <Link href={ligacao("/portal/propinas", educando.id)} className={`card block p-4 ${p.em_divida > 0 ? "border-danger" : ""}`}>
          <p className="text-sm text-muted">Propinas</p>
          {p.bolsa ? (
            <p className="text-[15px] font-semibold">Pagas pela bolsa de {p.bolsa}</p>
          ) : p.em_divida > 0 ? (
            <p className="text-[15px] font-semibold text-danger">{kz(p.em_divida)} em atraso{p.meses_em_divida > 0 && ` (${plural(p.meses_em_divida, "mês", "meses")})`}</p>
          ) : (
            <p className="text-[15px] font-semibold text-success">Em dia</p>
          )}
          {p.proxima && !p.bolsa && <p className="text-sm text-muted">Próxima: {p.proxima.descricao} · {kz(p.proxima.valor)} até {data(p.proxima.vencimento, true)}</p>}
        </Link>
      )}

      {r.faltas && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted">Faltas este ano</h2>
            <Link href={ligacao("/portal/faltas", educando.id)} className="text-sm font-semibold underline">Ver todas</Link>
          </div>
          <Totais t={r.faltas} />
          {r.ultimas_faltas.length > 0 && (
            <ul className="card divide-y divide-line">
              {r.ultimas_faltas.map((f, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[15px]">
                  <span>{diaSemana(f.dia)}{f.disciplina && <span className="text-muted"> · {f.disciplina}</span>}</span>
                  <MarcaPill marca={f.estado} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Link href={ligacao("/portal/notas", educando.id)} className="card block p-4">
        <p className="text-sm text-muted">Notas</p>
        <p className="text-[15px] font-semibold">{r.boletim ? "Ver o boletim" : "O boletim aparece quando a escola fechar o 1.º trimestre"}</p>
      </Link>

      <section className="space-y-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-muted"><Megaphone size={15} aria-hidden />Avisos da escola</h2>
        {avisos.erro && !avisos.dados ? <ErroDeCarga erro={avisos.erro} onTentar={avisos.recarregar} />
          : !avisos.dados ? <Carregar /> : <ListaAvisos avisos={avisos.dados} />}
      </section>

      {educando.escola.telefone && (
        <a href={telLink(educando.escola.telefone)} className="btn btn-ghost w-full"><Phone size={15} aria-hidden />Ligar para a escola</a>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ notas

function Notas({ educando }: { educando: Educando }) {
  const [ano, setAno] = useState<string | null>(null);
  const { dados: r, erro, recarregar } = useCarga(() => portal.boletim(educando.id, ano), [educando.id, ano]);
  if (erro && !r) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!r) return <Carregar />;
  const b = r.boletim;
  return (
    <div className="space-y-4">
      <Cabeca titulo="Notas" educando={educando}>
        {b && <button type="button" className="btn btn-ghost btn-sm print:hidden" onClick={() => window.print()}><Printer size={15} aria-hidden />Imprimir</button>}
      </Cabeca>
      {r.anos.length > 1 && (
        <select className="field print:hidden" aria-label="Ano lectivo" value={r.ano_id ?? ""} onChange={(e) => setAno(e.target.value)}>
          {r.anos.map((y) => <option key={y.id} value={y.id}>Ano lectivo {y.nome}</option>)}
        </select>
      )}
      {!b ? (
        <div className="card p-5 text-center text-[15px] text-muted">
          As notas aparecem aqui quando a escola fechar o 1.º trimestre. Até lá, pode perguntar ao director de turma.
        </div>
      ) : (
        <article className="card space-y-4 p-4 print:border-0 print:p-0 print:shadow-none">
          <div>
            <p className="font-display text-lg font-bold">{b.escola}</p>
            <p className="text-sm text-muted">Boletim · ano lectivo {b.ano} · {b.turma} ({TURNO[b.turno]}){b.director && ` · director(a) de turma: ${b.director}`}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="py-2 pr-3 font-semibold">Disciplina</th>
                  {b.trimestres.map((t) => <th key={t.numero} className="px-2 py-2 text-center font-semibold">{t.numero}.º T</th>)}
                  <th className="py-2 pl-2 text-center font-semibold">Média</th>
                </tr>
              </thead>
              <tbody>
                {b.disciplinas.map((d) => (
                  <tr key={d.nome} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3 font-semibold">{d.nome}</td>
                    {b.trimestres.map((t) => (
                      <td key={t.numero} className="px-2 py-2 text-center"><Classificacao valor={d.notas.find((n) => n.trimestre === t.numero)?.classificacao} /></td>
                    ))}
                    <td className="py-2 pl-2 text-center font-bold">{d.media === null ? <span className="text-muted">—</span> : <span className={d.media < 9.5 ? "text-danger" : ""}>{nota(d.media)}</span>}</td>
                  </tr>
                ))}
                <tr className="text-sm text-muted">
                  <td className="py-2 pr-3">Faltas (justificadas)</td>
                  {b.trimestres.map((t) => (
                    <td key={t.numero} className="px-2 py-2 text-center tabular-nums">{t.faltas.faltas + t.faltas.justificadas}{t.faltas.justificadas > 0 && ` (${t.faltas.justificadas})`}</td>
                  ))}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">Classificações de 0 a 20; abaixo de 10, a vermelho. Só aparecem os trimestres já fechados pela escola.</p>
        </article>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ faltas

function Faltas({ educando }: { educando: Educando }) {
  const { dados: f, erro, recarregar } = useCarga(() => portal.faltas(educando.id), [educando.id]);
  if (erro && !f) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!f) return <Carregar />;
  return (
    <div className="space-y-4">
      <Cabeca titulo="Faltas" educando={educando} />
      {f.total && <Totais t={f.total} />}
      {f.lista.length === 0 ? (
        <div className="card p-5 text-center text-[15px] text-muted">Sem faltas nem atrasos este ano.</div>
      ) : (
        <ul className="card divide-y divide-line">
          {f.lista.map((x, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[15px]">
              <span className="min-w-0">
                <span className="block">{diaSemana(x.dia)}</span>
                <span className="block text-sm text-muted">{x.disciplina ?? "Dia todo"} · {x.trimestre}.º trimestre</span>
              </span>
              <MarcaPill marca={x.estado} />
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">Para justificar uma falta, fale com o director de turma ou com a secretaria.</p>
    </div>
  );
}

// ------------------------------------------------------------------ propinas

function Propinas({ educando }: { educando: Educando }) {
  const { dados: p, erro, recarregar } = useCarga(() => portal.propinas(educando.id), [educando.id]);
  if (erro && !p) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!p) return <Carregar />;
  return (
    <div className="space-y-5">
      <Cabeca titulo="Propinas" educando={educando} />
      {p.bolsa ? (
        <p className="card p-4 text-[15px]">As propinas de {educando.nome.split(" ")[0]} são pagas pela bolsa de <strong>{p.bolsa}</strong>.</p>
      ) : p.em_divida > 0 ? (
        <div className="card border-danger p-4">
          <p className="text-[15px] font-semibold text-danger">{kz(p.em_divida)} em atraso</p>
          <p className="text-sm text-muted">Pague na secretaria da escola{p.escola.multa_percent > 0 && `. Depois do dia ${p.escola.dia_limite} de cada mês há uma multa de ${nota(p.escola.multa_percent)}%`}.</p>
        </div>
      ) : (
        <p className="card p-4 text-[15px] font-semibold text-success">Tudo em dia.</p>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted">Este ano</h2>
        <ul className="card divide-y divide-line">
          {p.cobrancas.map((c, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{c.tipo === "propina" && c.mes ? mesNome(c.mes) : c.descricao}</span>
                <span className="block text-sm text-muted">
                  {c.estado === "aberta" ? `até ${data(c.vencimento, true)}` : c.recibo ? `recibo ${c.recibo}` : c.bolsa ? `bolsa de ${c.bolsa}` : ""}
                  {c.multa > 0 && c.estado === "aberta" && ` · multa ${kz(c.multa)}`}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-semibold tabular-nums">{kz(c.valor)}</span>
                <EstadoCobrancaPill estado={c.estado} atrasada={c.atrasada} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      {p.recibos.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted">Recibos</h2>
          <ul className="space-y-2">
            {p.recibos.map((g, i) => (
              <li key={i} className="card flex items-center justify-between gap-3 p-3.5">
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">{g.numero ?? "Recibo"} · {kz(g.total)}</span>
                  <span className="block truncate text-sm text-muted">{data(g.data, true)} · {g.linhas.join(", ")}</span>
                </span>
                {g.invoice_id && g.token ? (
                  <a className="btn btn-ghost btn-sm shrink-0" href={`${SUPABASE_URL}/functions/v1/invoice-download?id=${g.invoice_id}&token=${g.token}`} target="_blank" rel="noopener noreferrer">
                    <Download size={15} aria-hidden />PDF
                  </a>
                ) : (
                  <span className="shrink-0 text-xs text-muted">sem PDF</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.escola.telefone && (
        <a href={telLink(p.escola.telefone)} className="btn btn-ghost w-full"><Phone size={15} aria-hidden />Ligar para a secretaria</a>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ fórum

function ForumDoPortal({ eu, educando }: { eu: PortalEu; educando: Educando }) {
  const params = useSearchParams();
  const router = useRouter();
  const conversa = params.get("c");
  const abrir = (id: string | null) => router.push(id ? `/portal/forum?e=${educando.id}&c=${id}` : ligacao("/portal/forum", educando.id), { scroll: true });
  if (!educando.turma) {
    return <div className="card p-5 text-center text-[15px] text-muted">{educando.nome.split(" ")[0]} não tem matrícula activa: o fórum é da turma.</div>;
  }
  if (conversa) return <ConversaForum topico={conversa} onVoltar={() => abrir(null)} />;
  const espaco = eu.tipo === "aluno" ? "alunos" : "encarregados";
  return (
    <div className="space-y-4">
      <Cabeca titulo="Fórum da turma" educando={educando} />
      <ListaForum
        turma={educando.turma.id}
        espaco={espaco}
        onAbrir={abrir}
        explicacao={eu.tipo === "aluno"
          ? `Os alunos da ${educando.turma.nome} e os professores.`
          : `Os encarregados da ${educando.turma.nome} e a escola. Só aparece o nome, nunca o telefone.`}
      />
    </div>
  );
}

// ------------------------------------------------------------------ páginas

export function PaginaPortal() {
  return <MolduraPortal>{(eu, e) => <Inicio key={e.id} eu={eu} educando={e} />}</MolduraPortal>;
}
export function PaginaPortalNotas() {
  return <MolduraPortal>{(_, e) => <Notas key={e.id} educando={e} />}</MolduraPortal>;
}
export function PaginaPortalFaltas() {
  return <MolduraPortal>{(_, e) => <Faltas key={e.id} educando={e} />}</MolduraPortal>;
}
export function PaginaPortalPropinas() {
  return (
    <MolduraPortal>
      {(eu, e) => eu.tipo === "encarregado"
        ? <Propinas key={e.id} educando={e} />
        : <div className="card p-5 text-center text-[15px] text-muted">As propinas aparecem na conta do encarregado.</div>}
    </MolduraPortal>
  );
}
export function PaginaPortalForum() {
  return <MolduraPortal>{(eu, e) => <ForumDoPortal key={e.id} eu={eu} educando={e} />}</MolduraPortal>;
}
