"use client";
import { useState } from "react";
import { KeyRound, Printer, UserCheck, UserX } from "lucide-react";
import { api } from "@/lib/api";
import { data, telemovel, telemovelBonito } from "@/lib/formato";
import { imprimirFicha } from "@/lib/imprimirFicha";
import type { AcessoDado, Aluno, ContaPortal, TipoPortal } from "@/lib/tipos";
import { Carregar } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { Erro, ErroDeCarga, useAccao, useCarga } from "@/components/comum";

function Estado({ conta }: { conta: ContaPortal }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
      {conta.activo
        ? <span className="pill bg-success-soft text-success">Activo</span>
        : <span className="pill bg-danger-soft text-danger">Acesso cortado</span>}
      <span>
        {conta.deve_mudar_senha ? "à espera da primeira entrada (senha provisória)"
          : conta.ultima_entrada ? `entrou pela última vez a ${data(conta.ultima_entrada, true)}` : "ainda não entrou"}
      </span>
    </p>
  );
}

/**
 * O acesso ao portal na ficha do aluno: o encarregado (entra com o telefone) e, a partir da 7.ª classe, o próprio
 * aluno (sigla.processo). Dar o acesso ou repor a senha mostra a ficha de acesso com a senha provisória, para imprimir
 * e entregar em mão: a senha não fica guardada. A escola não envia a senha por mensagem.
 */
export function AcessoPortal({ aluno }: { aluno: Aluno }) {
  const { dados: a, erro, recarregar, setDados } = useCarga(() => api.portalAcessos(aluno.id), [aluno.id]);
  const accao = useAccao();
  const [ficha, setFicha] = useState<AcessoDado | null>(null);
  if (erro && !a) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!a) return <Carregar />;

  const dar = async (accaoPedida: "dar" | "repor", tipo: TipoPortal) => {
    const r = await accao.fazer(() => api.portalDar(accaoPedida, tipo, aluno.id));
    if (r) {
      setDados(r.acessos);
      setFicha(r);
    }
  };
  const cortar = async (tipo: TipoPortal) => {
    if (!confirm(tipo === "encarregado"
      ? "Cortar o acesso do encarregado a este aluno (e aos irmãos com o mesmo encarregado)?"
      : "Cortar o acesso do aluno ao portal?")) return;
    const r = await accao.fazer(() => api.portalCortar(tipo, aluno.id));
    if (r) setDados(r);
  };
  const reabrir = async (tipo: TipoPortal) => {
    const r = await accao.fazer(() => api.portalReabrir(tipo, aluno.id));
    if (r) setDados(r);
  };

  const e = a.encarregado;
  const telAgora = e?.telefone ? telemovel(e.telefone) : null;
  const telMudou = !!e?.conta && !!telAgora && e.conta.login !== telAgora;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        O portal (edu.boss.ao) mostra as notas dos trimestres fechados, as faltas, os avisos e o fórum da turma. As propinas e os recibos só aparecem na conta do encarregado.
      </p>

      <section className="card space-y-3 p-4">
        <h2 className="font-display text-base font-bold">Encarregado</h2>
        {!e ? (
          <p className="text-[15px] text-muted">O aluno não tem encarregado registado. Registe-o na ficha do aluno, em Matrícula.</p>
        ) : (
          <>
            <p className="text-[15px]"><strong>{e.nome}</strong>{e.telefone && <span className="text-muted"> · {e.telefone}</span>}</p>
            {!e.telefone_valido && (
              <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
                Para ter acesso, o encarregado precisa de um telemóvel angolano válido (9 algarismos, começa por 9). Corrija-o na ficha do aluno, em Matrícula.
              </p>
            )}
            {e.conta ? (
              <>
                <Estado conta={e.conta} />
                <p className="text-sm text-muted">
                  Entra com o telefone <strong className="text-ink">{telemovelBonito(e.conta.login)}</strong>
                  {e.conta.outras_escolas ? ` · tem acesso também noutra${e.conta.outras_escolas > 1 ? "s" : ""} escola${e.conta.outras_escolas > 1 ? "s" : ""}` : ""}.
                </p>
                {telMudou && (
                  <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent-text">O telefone do encarregado mudou. Dê o acesso de novo para ele entrar com o número novo.</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {telMudou && <button type="button" className="btn btn-primary btn-sm" disabled={accao.ocupado} onClick={() => dar("dar", "encarregado")}><UserCheck size={15} aria-hidden />Dar o acesso com o número novo</button>}
                  {e.conta.activo ? (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={() => dar("repor", "encarregado")}><KeyRound size={15} aria-hidden />Senha nova</button>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={() => cortar("encarregado")}><UserX size={15} aria-hidden />Cortar o acesso</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={() => reabrir("encarregado")}><UserCheck size={15} aria-hidden />Reabrir o acesso</button>
                  )}
                </div>
              </>
            ) : (
              <>
                {e.conta_existente && (
                  <p className="text-sm text-muted">Este telefone já tem conta no portal (de outra escola ou de outro educando). O encarregado passa a ver também este aluno, com a senha que já usa.</p>
                )}
                <button type="button" className="btn btn-primary" disabled={accao.ocupado || !e.telefone_valido} onClick={() => dar("dar", "encarregado")}>
                  <UserCheck size={15} aria-hidden />{accao.ocupado ? "A dar o acesso…" : "Dar acesso ao encarregado"}
                </button>
              </>
            )}
          </>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-display text-base font-bold">Conta do aluno</h2>
        {a.aluno.conta ? (
          <>
            <Estado conta={a.aluno.conta} />
            <p className="text-sm text-muted">Entra com o utilizador <strong className="text-ink">{a.aluno.conta.login}</strong>. Não vê as propinas.</p>
            <div className="flex flex-wrap gap-2">
              {a.aluno.conta.activo ? (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={() => dar("repor", "aluno")}><KeyRound size={15} aria-hidden />Senha nova</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado} onClick={() => cortar("aluno")}><UserX size={15} aria-hidden />Cortar o acesso</button>
                </>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" disabled={accao.ocupado || !a.aluno.pode} onClick={() => reabrir("aluno")}><UserCheck size={15} aria-hidden />Reabrir o acesso</button>
              )}
            </div>
          </>
        ) : a.aluno.pode ? (
          <>
            <p className="text-sm text-muted">O aluno pode ter conta própria para ver as notas, as faltas, os avisos e o fórum dos alunos da turma{a.aluno.login ? `. Vai entrar com ${a.aluno.login}` : ""}.</p>
            <button type="button" className="btn btn-ghost" disabled={accao.ocupado} onClick={() => dar("dar", "aluno")}><UserCheck size={15} aria-hidden />Criar a conta do aluno</button>
          </>
        ) : (
          <p className="text-[15px] text-muted">Só os alunos a partir da 7.ª classe, com matrícula activa, podem ter conta própria.</p>
        )}
      </section>

      <Erro texto={accao.erro} />

      <Folha aberta={!!ficha} titulo="Ficha de acesso" onFechar={() => setFicha(null)}>
        {ficha && (
          <div className="space-y-4">
            {ficha.senha ? (
              <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent-text">
                A senha provisória só aparece agora: imprima a ficha ou entregue-a em mão. Não a envie por mensagem.
              </p>
            ) : (
              <p className="rounded-xl bg-success-soft px-3 py-2 text-sm text-success">
                Este telefone já tinha conta no portal. O encarregado entra com a senha que já usa e passa a ver também {aluno.nome.split(" ")[0]}.
              </p>
            )}
            <dl className="space-y-2 text-[15px]">
              <div><dt className="text-xs text-muted uppercase">Nome</dt><dd className="font-semibold">{ficha.nome}</dd></div>
              <div><dt className="text-xs text-muted uppercase">Endereço</dt><dd className="font-mono text-lg font-bold">edu.boss.ao</dd></div>
              <div><dt className="text-xs text-muted uppercase">{ficha.tipo === "encarregado" ? "Telefone" : "Utilizador"}</dt><dd className="font-mono text-lg font-bold">{ficha.tipo === "encarregado" ? telemovelBonito(ficha.login) : ficha.login}</dd></div>
              {ficha.senha && <div><dt className="text-xs text-muted uppercase">Senha provisória</dt><dd className="font-mono text-2xl font-bold tracking-wide">{ficha.senha}</dd></div>}
            </dl>
            <p className="text-sm text-muted">Em edu.boss.ao, toque em «Encarregado ou aluno»{ficha.senha ? " e, na primeira entrada, escolha uma senha só sua" : ""}.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-primary" onClick={() => imprimirFicha(ficha, aluno.nome)}><Printer size={15} aria-hidden />Imprimir</button>
              <button type="button" className="btn btn-ghost" onClick={() => setFicha(null)}>Fechar</button>
            </div>
          </div>
        )}
      </Folha>
    </div>
  );
}
