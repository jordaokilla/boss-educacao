"use client";
import Link from "next/link";
import { AlertTriangle, GraduationCap, Receipt, Users, Wallet } from "lucide-react";
import { SEM_LIGACAO, api } from "@/lib/api";
import type { Eu } from "@/lib/tipos";
import { FacturasDoAparelho } from "@/components/SemInternet";
import { data, kz, plural } from "@/lib/formato";
import { Carregar, Moldura } from "@/components/Moldura";
import { ErroDeCarga, useCarga } from "@/components/comum";

function Numero({ icone, valor, nome, nota, href }: { icone: React.ReactNode; valor: string | number; nome: string; nota?: string; href?: string }) {
  const corpo = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted">{icone}{nome}</span>
      <span className="mt-1 block font-display text-2xl font-bold tabular-nums">{valor}</span>
      {nota && <span className="mt-0.5 block text-xs text-muted">{nota}</span>}
    </>
  );
  return href ? <Link href={href} className="card block p-4 hover:border-muted">{corpo}</Link> : <div className="card p-4">{corpo}</div>;
}

/** O dia da secretaria: o dinheiro recebido, as propinas do mês, quem está em dívida e a ocupação das turmas. */
function Hoje({ eu }: { eu: Eu }) {
  const { dados: p, erro, recarregar } = useCarga(() => api.painel(), []);
  const largura = eu.escola?.largura_talao ?? 80;
  if (erro === SEM_LIGACAO && !p) {
    return (
      <div className="space-y-4">
        <h1 className="h-title">Hoje</h1>
        <div className="card p-5">
          <p className="text-[15px] font-semibold">Sem internet</p>
          <p className="mt-1 text-sm text-muted">O resumo do dia precisa de internet. As propinas recebem-se na mesma em «Alunos»: a Factura-Recibo sai neste aparelho e segue para a AGT quando a ligação voltar.</p>
          <Link href="/alunos" className="btn btn-primary btn-sm mt-3"><Receipt size={15} aria-hidden />Receber sem internet</Link>
        </div>
        <FacturasDoAparelho eu={eu} largura={largura} />
      </div>
    );
  }
  if (erro && !p) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!p) return <Carregar />;
  const pm = p.propinas_do_mes;
  const pagas = pm.total > 0 ? Math.round((pm.pagas / pm.total) * 100) : 0;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h-title">Hoje</h1>
          {p.ano && <p className="text-sm text-muted">Ano lectivo {p.ano}</p>}
        </div>
        <div className="flex gap-2">
          <Link href="/alunos" className="btn btn-primary btn-sm"><Receipt size={15} aria-hidden />Receber</Link>
          <Link href="/fecho" className="btn btn-ghost btn-sm">{p.fecho ? "Dia fechado" : "Fechar o dia"}</Link>
        </div>
      </div>

      <FacturasDoAparelho eu={eu} largura={largura} />

      {!p.ano && (
        <div className="card border-accent bg-accent-soft p-4 text-accent-text">
          <p className="font-semibold">Ainda não há um ano lectivo actual.</p>
          <p className="mt-1 text-sm">A direcção cria-o em Gestão › Ano lectivo, com as datas dos três trimestres.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Numero icone={<Wallet size={15} aria-hidden />} nome="Recebido hoje" valor={kz(p.dinheiro.recebido)} nota={plural(p.dinheiro.pagamentos, "pagamento", "pagamentos")} href="/fecho" />
        <Numero icone={<Users size={15} aria-hidden />} nome="Alunos matriculados" valor={p.alunos} href="/alunos" />
        <Numero
          icone={<AlertTriangle size={15} aria-hidden />}
          nome="Em dívida"
          valor={p.em_divida.alunos}
          nota={p.em_divida.alunos > 0 ? kz(p.em_divida.valor) : "Ninguém"}
          href="/dividas"
        />
        <Numero icone={<GraduationCap size={15} aria-hidden />} nome={`Propinas de ${p.mes_nome.split(" ")[0].toLowerCase()}`} valor={`${pagas}%`} nota={`${pm.pagas} de ${pm.total} pagas`} />
      </div>

      {pm.por_pagar > 0 && (
        <section className="card p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Propinas de {p.mes_nome}</h2>
            <span className="text-sm text-muted">vence a {data(pm.vencimento)}</span>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-divider" role="progressbar" aria-valuenow={pagas} aria-valuemin={0} aria-valuemax={100} aria-label="Propinas pagas">
            <div className="h-full rounded-full bg-success" style={{ width: `${pagas}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {plural(pm.por_pagar, "propina por pagar", "propinas por pagar")} · {kz(pm.valor_por_pagar)}
          </p>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold">Turmas</h2>
        {p.turmas.length === 0 ? (
          <p className="text-sm text-muted">Ainda não há turmas neste ano lectivo.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {p.turmas.map((t) => {
              const cheia = t.alunos >= t.capacidade;
              return (
                <li key={t.id}>
                  <Link href={`/turma?t=${t.id}`} className="card flex items-center justify-between gap-3 p-3.5 hover:border-muted">
                    <span className="truncate text-[15px] font-semibold">{t.designacao}</span>
                    <span className={`shrink-0 text-sm tabular-nums ${cheia ? "font-semibold text-danger" : "text-muted"}`}>
                      {t.alunos}/{t.capacidade}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export function PaginaHoje() {
  return <Moldura papeis={["direccao", "secretaria"]}>{(eu) => <Hoje eu={eu} />}</Moldura>;
}
