"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, FileText, Phone, Plus, Receipt, Trash2 } from "lucide-react";
import { SEM_LIGACAO, api } from "@/lib/api";
import { AlunoSemInternet } from "@/components/SemInternet";
import { DOC_IDENT, ESTADO_MATRICULA, FORMA, data, kz, plural, quantidade } from "@/lib/formato";
import type { Aluno as TAluno, Cliente, ContaAluno, Cobranca, Eu, Forma, Pagamento, ProdutoBoss } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { FichaAluno } from "@/components/FichaAluno";
import { BotaoTalao } from "@/components/BotaoTalao";
import { ImprimirOuEnviar } from "@/components/ImprimirOuEnviar";
import { AcessoPortal } from "@/components/AcessoPortal";
import { Erro, ErroDeCarga, Escolha, EstadoCobrancaPill, MarcaPill, useAccao, useCarga } from "@/components/comum";

const FORMAS = (Object.keys(FORMA) as Forma[]).map((f) => ({ v: f, nome: FORMA[f] }));

function Linha({ nome, valor, forte = false }: { nome: string; valor: React.ReactNode; forte?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1.5 ${forte ? "font-display text-lg font-bold" : "text-[15px]"}`}>
      <span className={forte ? "" : "text-muted"}>{nome}</span>
      <span className="text-right tabular-nums">{valor}</span>
    </div>
  );
}

/** Procurar um cliente do BOSS (a empresa da bolsa, ou a quem sai a factura). */
function EscolherCliente({ onEscolher, texto: dica }: { onEscolher: (c: Cliente) => void; texto: string }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Cliente[]>([]);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      if (texto.trim().length < 2) return setLista([]);
      api.clientes(texto).then((l) => vivo && setLista(l)).catch(() => {});
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [texto]);
  return (
    <div className="space-y-1">
      <input className="field" placeholder={dica} aria-label={dica} value={texto} onChange={(e) => setTexto(e.target.value)} />
      {lista.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded-xl border border-line">
          {lista.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-divider" onClick={() => onEscolher(c)}>
                <span className="block font-semibold">{c.nome}</span>
                {c.nif && <span className="text-sm text-muted">NIF {c.nif}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Procurar um artigo do BOSS (uniforme, livro, material) para juntar ao pagamento. */
function EscolherArtigo({ onEscolher }: { onEscolher: (p: ProdutoBoss) => void }) {
  const [texto, setTexto] = useState("");
  const { dados } = useCarga(() => api.produtos(texto.trim() || null), [texto]);
  return (
    <div className="space-y-1">
      <input className="field" placeholder="Procurar artigo (uniforme, livro…)" aria-label="Procurar artigo" value={texto} onChange={(e) => setTexto(e.target.value)} />
      <ul className="max-h-56 overflow-y-auto rounded-xl border border-line">
        {(dados ?? []).map((p) => (
          <li key={p.product_id}>
            <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-divider disabled:opacity-50" disabled={p.sem_motivo} onClick={() => onEscolher(p)}>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.nome}</span>
                {p.sem_motivo && <span className="text-xs text-danger">Sem IVA nem motivo de isenção: corrija no BOSS, em Produtos.</span>}
              </span>
              <span className="shrink-0 tabular-nums">{kz(p.preco)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Receber: escolher os meses (pela ordem), juntar artigos, a forma de pagamento e a quem sai a Factura-Recibo. */
function Receber({ eu, conta, onPago }: { eu: Eu; conta: ContaAluno; onPago: (p: Pagamento) => void }) {
  const direccao = eu.papel === "direccao";
  const abertas = conta.cobrancas.filter((c) => c.estado === "aberta" && !c.bolsa);
  // por omissão: o que já venceu (a matrícula e os meses em atraso) ou, se nada venceu, o próximo mês
  const [escolhidas, setEscolhidas] = useState<Set<string>>(() => {
    const vencidas = abertas.filter((c) => c.atrasada || c.tipo === "matricula");
    return new Set((vencidas.length ? vencidas : abertas.slice(0, 1)).map((c) => c.id));
  });
  const [extras, setExtras] = useState<{ p: ProdutoBoss; q: number }[]>([]);
  const [artigo, setArtigo] = useState(false);
  const [semMulta, setSemMulta] = useState(false);
  const [forma, setForma] = useState<Forma | null>("numerario");
  const [dividir, setDividir] = useState(false);
  const [parte1, setParte1] = useState({ forma: "numerario" as Forma, valor: "" });
  const [forma2, setForma2] = useState<Forma>("multicaixa");
  const [cliente, setCliente] = useState<Cliente | null>(conta.cliente);
  const [mudarCliente, setMudarCliente] = useState(false);
  const [nif, setNif] = useState("");
  const { ocupado, erro, fazer } = useAccao();
  const criarCliente = useAccao();

  // As propinas pagam-se pela ordem: marcar um mês marca os anteriores; desmarcar tira os seguintes.
  const alternar = (c: Cobranca) => {
    const s = new Set(escolhidas);
    const propinas = abertas.filter((x) => x.tipo === "propina");
    if (s.has(c.id)) {
      s.delete(c.id);
      if (c.tipo === "propina") propinas.filter((x) => x.mes! > c.mes!).forEach((x) => s.delete(x.id));
    } else {
      s.add(c.id);
      if (c.tipo === "propina") propinas.filter((x) => x.mes! < c.mes!).forEach((x) => s.add(x.id));
    }
    setEscolhidas(s);
  };
  const lista = abertas.filter((c) => escolhidas.has(c.id));
  const multa = semMulta ? 0 : lista.reduce((s, c) => s + c.multa, 0);
  const artigos = extras.reduce((s, e) => s + Math.round(e.p.preco * e.q * 100) / 100, 0);
  const total = Math.round((lista.reduce((s, c) => s + c.valor, 0) + multa + artigos) * 100) / 100;
  const v1 = Number(parte1.valor.replace(",", "."));
  const v2 = Math.round((total - v1) * 100) / 100;
  const partesOk = !dividir || (v1 > 0 && v2 > 0);

  return (
    <div className="space-y-5">
      {abertas.length > 0 ? (
        <fieldset className="min-w-0 space-y-2">
          <legend className="field-label">O que vai pagar</legend>
          {abertas.map((c) => (
            <label key={c.id} className="card flex cursor-pointer items-center gap-3 p-3">
              <input type="checkbox" className="h-5 w-5 accent-current" checked={escolhidas.has(c.id)} onChange={() => alternar(c)} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{c.descricao}</span>
                <span className="text-sm text-muted">
                  vence a {data(c.vencimento)}
                  {c.multa > 0 && !semMulta && <span className="font-semibold text-danger"> · multa {kz(c.multa)}</span>}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{kz(c.valor)}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-sm text-muted">Não há propinas por pagar. Pode vender artigos.</p>
      )}

      <div className="space-y-2">
        {extras.map((e, i) => (
          <div key={e.p.product_id} className="card flex items-center gap-3 p-3">
            <span className="min-w-0 flex-1 truncate font-semibold">{e.p.nome}</span>
            <input
              className="field w-16 text-center"
              type="number"
              min={1}
              max={1000}
              aria-label={`Quantidade de ${e.p.nome}`}
              value={e.q}
              onChange={(ev) => setExtras(extras.map((x, j) => (j === i ? { ...x, q: Math.max(1, Number(ev.target.value) || 1) } : x)))}
            />
            <span className="w-24 shrink-0 text-right tabular-nums">{kz(e.p.preco * e.q)}</span>
            <button type="button" className="rounded-lg p-2 text-muted hover:text-danger" aria-label={`Tirar ${e.p.nome}`} onClick={() => setExtras(extras.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {artigo ? (
          <EscolherArtigo
            onEscolher={(p) => {
              setArtigo(false);
              setExtras(extras.some((x) => x.p.product_id === p.product_id) ? extras : [...extras, { p, q: 1 }]);
            }}
          />
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArtigo(true)}><Plus size={15} aria-hidden />Juntar artigo</button>
        )}
      </div>

      {direccao && lista.some((c) => c.multa > 0) && (
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" className="h-5 w-5" checked={semMulta} onChange={(e) => setSemMulta(e.target.checked)} />
          Dispensar a multa
        </label>
      )}

      <div className="rounded-2xl bg-divider px-4 py-2">
        {multa > 0 && <Linha nome="Multa" valor={kz(multa)} />}
        <Linha nome="Total" valor={kz(total)} forte />
      </div>

      <div className="space-y-2">
        <p className="field-label">Como pagou</p>
        {!dividir ? (
          <Escolha nome="Forma de pagamento" valor={forma} onMudar={setForma} opcoes={FORMAS} />
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_8rem] gap-2">
              <select className="field" aria-label="Forma da primeira parte" value={parte1.forma} onChange={(e) => setParte1({ ...parte1, forma: e.target.value as Forma })}>
                {FORMAS.map((f) => <option key={f.v} value={f.v}>{f.nome}</option>)}
              </select>
              <input className="field text-right" inputMode="decimal" aria-label="Valor da primeira parte" placeholder="0" value={parte1.valor} onChange={(e) => setParte1({ ...parte1, valor: e.target.value })} />
            </div>
            <div className="grid grid-cols-[1fr_8rem] gap-2">
              <select className="field" aria-label="Forma do resto" value={forma2} onChange={(e) => setForma2(e.target.value as Forma)}>
                {FORMAS.map((f) => <option key={f.v} value={f.v}>{f.nome}</option>)}
              </select>
              <span className="field flex items-center justify-end tabular-nums text-muted">{v1 > 0 ? kz(v2) : "o resto"}</span>
            </div>
          </div>
        )}
        <button type="button" className="text-sm font-semibold text-muted underline" onClick={() => setDividir(!dividir)}>
          {dividir ? "Pagou de uma só forma" : "Pagou parte em numerário e parte por Multicaixa"}
        </button>
      </div>

      <div className="space-y-2">
        <p className="field-label">Factura-Recibo em nome de</p>
        {!mudarCliente ? (
          <div className="card flex items-center justify-between gap-3 p-3">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{cliente?.nome ?? "Consumidor final"}</span>
              {cliente?.nif && <span className="text-sm text-muted">NIF {cliente.nif}</span>}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMudarCliente(true)}>Mudar</button>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-line p-3">
            {conta.encarregado && !conta.cliente && (
              <div className="space-y-2">
                <p className="text-sm">Factura em nome do encarregado, <strong>{conta.encarregado.nome}</strong>, com o NIF:</p>
                <div className="flex gap-2">
                  <input className="field" aria-label="NIF do encarregado" placeholder="NIF ou n.º do BI" value={nif} onChange={(e) => setNif(e.target.value)} maxLength={14} />
                  <button
                    type="button"
                    className="btn btn-strong shrink-0"
                    disabled={criarCliente.ocupado || nif.trim().length < 9}
                    onClick={async () => {
                      const c = await criarCliente.fazer(() => api.encarregadoCliente(conta.encarregado!.id, nif));
                      if (c) { setCliente(c); setMudarCliente(false); }
                    }}
                  >
                    Usar
                  </button>
                </div>
                <Erro texto={criarCliente.erro} />
              </div>
            )}
            <EscolherCliente texto="Outro cliente do BOSS (nome ou NIF)" onEscolher={(c) => { setCliente(c); setMudarCliente(false); }} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setCliente(null); setMudarCliente(false); }}>Consumidor final</button>
          </div>
        )}
      </div>

      <Erro texto={erro} />
      <button
        type="button"
        className="btn btn-primary w-full"
        disabled={ocupado || total <= 0 || !partesOk || (!dividir && !forma)}
        onClick={async () => {
          const p = await fazer(() =>
            api.pagar({
              aluno: conta.aluno.id,
              cobrancas: lista.map((c) => c.id),
              forma: dividir ? null : forma,
              partes: dividir ? [{ forma: parte1.forma, valor: v1 }, { forma: forma2, valor: v2 }] : null,
              extras: extras.map((e) => ({ product_id: e.p.product_id, quantidade: e.q })),
              cliente: cliente?.id ?? null,
              semMulta,
            }),
          );
          if (p) onPago(p);
        }}
      >
        {ocupado ? "A emitir a factura…" : `Receber ${kz(total)}`}
      </button>
    </div>
  );
}

function Pago({ pagamento, largura, onFechar }: { pagamento: Pagamento; largura: 58 | 80; onFechar: () => void }) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-success-soft p-4 text-success">
        <p className="font-display text-lg font-bold">Recebido {kz(pagamento.total)}</p>
        <p className="text-sm">{pagamento.numero} · {pagamento.cliente}</p>
      </div>
      <ul className="text-[15px]">
        {pagamento.linhas.map((l, i) => (
          <li key={i} className="flex justify-between gap-3 py-1">
            <span>{l.quantidade !== 1 && `${quantidade(l.quantidade)} × `}{l.descricao}</span>
            <span className="tabular-nums">{kz(l.valor)}</span>
          </li>
        ))}
      </ul>
      <ImprimirOuEnviar
        key={pagamento.id}
        esquema="educacao"
        chave={pagamento.id}
        imprimir={(classe) => <BotaoTalao factura={pagamento.id} largura={largura} className={classe} />}
      />
      <button type="button" className="btn btn-ghost w-full" onClick={onFechar}>Fechar</button>
    </div>
  );
}

function Conta({ eu, aluno }: { eu: Eu; aluno: TAluno }) {
  const params = useSearchParams();
  const { dados: c, erro, recarregar, setDados } = useCarga(() => api.conta(aluno.id), [aluno.id]);
  const [receber, setReceber] = useState(params.get("receber") === "1");
  const [pago, setPago] = useState<Pagamento | null>(null);
  const [dispensar, setDispensar] = useState<Cobranca | null>(null);
  const [motivo, setMotivo] = useState("");
  const acc = useAccao();
  if (erro && !c) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!c) return <Carregar />;
  const largura = eu.escola?.largura_talao ?? 80;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div className={`card p-4 ${c.em_atraso > 0 ? "border-danger" : ""}`}>
          <p className="text-sm text-muted">Em atraso</p>
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${c.em_atraso > 0 ? "text-danger" : ""}`}>{kz(c.em_atraso)}</p>
          {c.meses_em_atraso > 0 && <p className="text-xs text-muted">{plural(c.meses_em_atraso, "mês", "meses")}</p>}
        </div>
        <button type="button" className="btn btn-primary h-auto min-h-full flex-col" onClick={() => { setPago(null); setReceber(true); }}>
          <Receipt size={22} aria-hidden />Receber
        </button>
      </div>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold">Propinas e matrícula</h2>
        {c.cobrancas.length === 0 ? (
          <p className="text-sm text-muted">{aluno.matricula ? "A classe desta turma ainda não tem preço de propina (Gestão › Classes)." : "Sem matrícula neste ano lectivo."}</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {c.cobrancas.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold leading-snug">{x.descricao}</span>
                  <span className="block truncate text-sm text-muted">
                    {x.factura ? `${x.factura.numero} · ${data(x.factura.data)}` : x.bolsa ? `Bolsa · ${x.bolsa}` : `vence a ${data(x.vencimento)}`}
                    {x.desconto_percent > 0 && ` · desconto ${x.desconto_percent}%`}
                    {x.multa > 0 && <span className={x.estado === "aberta" ? "text-danger" : ""}> · multa {kz(x.multa)}</span>}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums">{kz(x.valor)}</span>
                  {eu.papel === "direccao" && x.estado === "aberta" ? (
                    <button type="button" onClick={() => { setMotivo(""); acc.setErro(null); setDispensar(x); }} aria-label={`Dispensar ${x.descricao}`}>
                      <EstadoCobrancaPill estado={x.estado} atrasada={x.atrasada} />
                    </button>
                  ) : (
                    <EstadoCobrancaPill estado={x.estado} atrasada={x.atrasada} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {c.pagamentos.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Pagamentos</h2>
          <ul className="space-y-2">
            {c.pagamentos.map((g) => (
              <li key={g.id} className="card flex items-center justify-between gap-3 p-3.5">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{g.numero}</span>
                  <span className="block truncate text-sm text-muted">{data(g.data, true)} às {g.hora} · {g.linhas.map((l) => l.descricao).join(", ")}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums">{kz(g.total)}</span>
                  {g.tipo === "FR" && <BotaoTalao factura={g.id} largura={largura} className="btn btn-ghost btn-sm" texto="Talão" />}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Folha aberta={receber} titulo={pago ? "Pagamento recebido" : `Receber · ${aluno.nome}`} onFechar={() => setReceber(false)}>
        {pago ? (
          <Pago pagamento={pago} largura={largura} onFechar={() => setReceber(false)} />
        ) : (
          <Receber eu={eu} conta={c} onPago={(p) => { setPago(p); recarregar(); }} />
        )}
      </Folha>

      <Folha aberta={!!dispensar} titulo="Dispensar a cobrança" onFechar={() => setDispensar(null)}>
        {dispensar && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await acc.fazer(() => api.cobrancaDispensar(dispensar.id, motivo));
              if (r) { setDados(r); setDispensar(null); }
            }}
          >
            <p className="text-[15px]">
              <strong>{dispensar.descricao}</strong> ({kz(dispensar.valor)}) deixa de se cobrar. Fica registado o motivo e quem dispensou.
            </p>
            <div>
              <label className="field-label" htmlFor="d-mot">Motivo</label>
              <input id="d-mot" className="field" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={300} placeholder="Cortesia da direcção" />
            </div>
            <Erro texto={acc.erro} />
            <button type="submit" className="btn btn-strong w-full" disabled={acc.ocupado || motivo.trim().length < 3}>Dispensar</button>
          </form>
        )}
      </Folha>
    </div>
  );
}

function Faltas({ eu, aluno }: { eu: Eu; aluno: TAluno }) {
  const { dados: f, erro, recarregar, setDados } = useCarga(() => api.faltas(aluno.id), [aluno.id]);
  const [justificar, setJustificar] = useState<{ chamada: string; matricula: string; dia: string } | null>(null);
  const [motivo, setMotivo] = useState("");
  const acc = useAccao();
  if (erro && !f) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!f) return <Carregar />;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="card p-3 text-center"><p className="text-xs text-muted">Faltas</p><p className="font-display text-xl font-bold">{f.total.faltas}</p></div>
        <div className="card p-3 text-center"><p className="text-xs text-muted">Justificadas</p><p className="font-display text-xl font-bold">{f.total.justificadas}</p></div>
        <div className="card p-3 text-center"><p className="text-xs text-muted">Atrasos</p><p className="font-display text-xl font-bold">{f.total.atrasos}</p></div>
      </div>
      {f.lista.length === 0 ? (
        <p className="text-sm text-muted">Sem faltas nem atrasos neste ano lectivo.</p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {f.lista.map((x) => (
            <li key={`${x.chamada_id}`} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block font-semibold">{data(x.dia, true)}{x.disciplina && ` · ${x.disciplina}`}</span>
                <span className="block truncate text-sm text-muted">{x.trimestre}.º trimestre{x.nota && ` · ${x.nota}`}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <MarcaPill marca={x.estado} />
                {x.estado === "falta" && !x.fechado && eu.papel !== "professor" && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMotivo(""); acc.setErro(null); setJustificar({ chamada: x.chamada_id, matricula: x.matricula_id, dia: x.dia }); }}>
                    Justificar
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Folha aberta={!!justificar} titulo="Justificar a falta" onFechar={() => setJustificar(null)}>
        {justificar && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await acc.fazer(() => api.faltaJustificar(justificar.chamada, justificar.matricula, motivo));
              if (r) { setDados(r); setJustificar(null); }
            }}
          >
            <p className="text-[15px]">Falta de {data(justificar.dia, true)}.</p>
            <div>
              <label className="field-label" htmlFor="j-mot">Motivo</label>
              <input id="j-mot" className="field" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} placeholder="Atestado médico" />
            </div>
            <Erro texto={acc.erro} />
            <button type="submit" className="btn btn-primary w-full" disabled={acc.ocupado || motivo.trim().length < 3}>Justificar</button>
          </form>
        )}
      </Folha>
    </div>
  );
}

type Accao = null | "ficha" | "matricular" | "turma" | "desconto" | "bolsa" | "sair";

/** Matrícula e ficha: a turma, o desconto, a bolsa; mudar de turma, anular ou transferir. */
function Matricula({ eu, aluno, onMudou }: { eu: Eu; aluno: TAluno; onMudou: (a: TAluno) => void }) {
  const params = useSearchParams();
  const direccao = eu.papel === "direccao";
  const [accao, setAccao] = useState<Accao>(params.get("matricular") === "1" && !aluno.matricula ? "matricular" : null);
  const turmas = useCarga(() => api.turmas(), []);
  const [turma, setTurma] = useState("");
  const [desconto, setDesconto] = useState("0");
  const [motivo, setMotivo] = useState("");
  const [estado, setEstado] = useState<"anulada" | "transferida">("transferida");
  const acc = useAccao();
  const m = aluno.matricula;
  const abrir = (a: Accao) => {
    acc.setErro(null);
    setTurma("");
    setMotivo(a === "desconto" ? m?.desconto_motivo ?? "" : "");
    setDesconto(String(a === "desconto" ? m?.desconto_percent ?? 0 : 0));
    setAccao(a);
  };
  const feito = (a: TAluno | null) => { if (a) { onMudou(a); setAccao(null); } };
  const livres = (turmas.dados ?? []).filter((t) => t.activo && t.id !== m?.turma_id);

  return (
    <div className="space-y-5">
      <section className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Matrícula {eu.ano?.nome}</h2>
            {m ? (
              <p className="text-[15px]">{m.turma} · n.º {m.numero ?? "—"} · desde {data(m.data, true)}</p>
            ) : (
              <p className="text-[15px] text-muted">Ainda não está matriculado neste ano lectivo.</p>
            )}
          </div>
          {m && <span className="pill bg-success-soft text-success">{ESTADO_MATRICULA[m.estado]}</span>}
        </div>
        {m && (m.desconto_percent > 0 || m.bolsa_client_id) && (
          <p className="mt-2 text-sm text-muted">
            {m.desconto_percent > 0 && `Desconto de ${m.desconto_percent}% na propina${m.desconto_motivo ? ` (${m.desconto_motivo})` : ""}. `}
            {m.bolsa_client_id && "Propinas pagas por bolsa de empresa."}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {!m && <button type="button" className="btn btn-primary btn-sm" onClick={() => abrir("matricular")} disabled={!eu.ano}>Matricular</button>}
          {m && <button type="button" className="btn btn-ghost btn-sm" onClick={() => abrir("turma")}>Mudar de turma</button>}
          {m && direccao && <button type="button" className="btn btn-ghost btn-sm" onClick={() => abrir("desconto")}>Desconto</button>}
          {m && direccao && <button type="button" className="btn btn-ghost btn-sm" onClick={() => abrir("bolsa")}>{m.bolsa_client_id ? "Bolsa" : "Pôr numa bolsa"}</button>}
          {m && direccao && <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => abrir("sair")}>Anular ou transferir</button>}
        </div>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Ficha</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => abrir("ficha")}>Editar</button>
        </div>
        <dl className="mt-2 grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-2">
          <div><dt className="text-sm text-muted">Nascimento</dt><dd>{aluno.nascimento ? `${data(aluno.nascimento, true)} (${aluno.idade} anos)` : "—"}</dd></div>
          <div><dt className="text-sm text-muted">Documento</dt><dd>{aluno.documento_tipo ? `${DOC_IDENT[aluno.documento_tipo]} ${aluno.documento ?? ""}` : "—"}</dd></div>
          <div><dt className="text-sm text-muted">Naturalidade</dt><dd>{aluno.naturalidade ?? "—"}</dd></div>
          <div>
            <dt className="text-sm text-muted">Encarregado{aluno.parentesco && ` (${aluno.parentesco.toLowerCase()})`}</dt>
            <dd>
              {aluno.encarregado?.nome ?? "—"}
              {aluno.encarregado?.telefone && (
                <a href={`tel:${aluno.encarregado.telefone.replace(/\s/g, "")}`} className="ml-2 inline-flex items-center gap-1 font-semibold underline">
                  <Phone size={13} aria-hidden />{aluno.encarregado.telefone}
                </a>
              )}
            </dd>
          </div>
          {aluno.observacoes && <div className="sm:col-span-2"><dt className="text-sm text-muted">Observações</dt><dd>{aluno.observacoes}</dd></div>}
        </dl>
        {aluno.irmaos && aluno.irmaos.length > 0 && (
          <p className="mt-3 text-sm text-muted">
            Irmãos na escola: {aluno.irmaos.map((b, i) => (
              <span key={b.id}>{i > 0 && ", "}<Link className="font-semibold text-ink underline" href={`/aluno?a=${b.id}`}>{b.nome}</Link></span>
            ))}
          </p>
        )}
      </section>

      {aluno.historico && aluno.historico.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Percurso na escola</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {aluno.historico.map((h, i) => (
              <li key={i} className="flex justify-between gap-3 px-4 py-2.5 text-[15px]">
                <span>{h.ano} · {h.turma}</span>
                <span className="text-muted">{ESTADO_MATRICULA[h.estado]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Folha aberta={accao === "ficha"} titulo="Ficha do aluno" onFechar={() => setAccao(null)}>
        <FichaAluno aluno={aluno} onGuardado={(a) => feito({ ...aluno, ...a })} />
      </Folha>

      <Folha aberta={accao === "matricular" || accao === "turma"} titulo={accao === "turma" ? "Mudar de turma" : `Matricular em ${eu.ano?.nome ?? ""}`} onFechar={() => setAccao(null)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (accao === "turma" && m) feito(await acc.fazer(() => api.matriculaTurma(m.id, turma)));
            else feito(await acc.fazer(() => api.matricular(aluno.id, turma, Number(desconto) || 0, motivo || null)));
          }}
        >
          <fieldset className="min-w-0 space-y-2">
            <legend className="field-label">Turma</legend>
            {turmas.dados === null ? (
              <Carregar />
            ) : livres.length === 0 ? (
              <p className="text-sm text-muted">Não há turmas{eu.papel === "direccao" ? ". Crie-as em Gestão › Turmas." : ". Peça à direcção para as criar."}</p>
            ) : (
              livres.map((t) => {
                const cheia = t.alunos >= t.capacidade;
                return (
                  <label key={t.id} className={`card flex items-center gap-3 p-3 ${cheia ? "opacity-50" : "cursor-pointer"}`}>
                    <input type="radio" name="turma" className="h-5 w-5" value={t.id} disabled={cheia} checked={turma === t.id} onChange={() => setTurma(t.id)} />
                    <span className="flex-1 font-semibold">{t.designacao}</span>
                    <span className="text-sm text-muted tabular-nums">{cheia ? "cheia" : `${t.alunos}/${t.capacidade}`}</span>
                  </label>
                );
              })
            )}
          </fieldset>
          {accao === "matricular" && direccao && (
            <div className="grid grid-cols-[6rem_1fr] gap-2">
              <div>
                <label className="field-label" htmlFor="m-desc">Desconto %</label>
                <input id="m-desc" className="field" type="number" min={0} max={100} value={desconto} onChange={(e) => setDesconto(e.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="m-mot">Motivo</label>
                <input id="m-mot" className="field" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Irmãos na escola" maxLength={120} />
              </div>
            </div>
          )}
          {accao === "matricular" && <p className="hint">A taxa de matrícula e as propinas do ano ficam na conta do aluno, prontas a receber.</p>}
          <Erro texto={acc.erro} />
          <button type="submit" className="btn btn-primary w-full" disabled={acc.ocupado || !turma}>{accao === "turma" ? "Mudar de turma" : "Matricular"}</button>
        </form>
      </Folha>

      <Folha aberta={accao === "desconto"} titulo="Desconto na propina" onFechar={() => setAccao(null)}>
        {m && (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); feito(await acc.fazer(() => api.matriculaDesconto(m.id, Number(desconto) || 0, motivo))); }}>
            <div className="grid grid-cols-[6rem_1fr] gap-2">
              <div>
                <label className="field-label" htmlFor="d-pc">Desconto %</label>
                <input id="d-pc" className="field" type="number" min={0} max={100} value={desconto} onChange={(e) => setDesconto(e.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="d-mt">Motivo</label>
                <input id="d-mt" className="field" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Filho de funcionário" maxLength={120} />
              </div>
            </div>
            <p className="hint">Vale para as propinas ainda por pagar. As já pagas não mudam.</p>
            <Erro texto={acc.erro} />
            <button type="submit" className="btn btn-primary w-full" disabled={acc.ocupado}>Guardar</button>
          </form>
        )}
      </Folha>

      <Folha aberta={accao === "bolsa"} titulo="Bolsa de empresa" onFechar={() => setAccao(null)}>
        {m && (
          <div className="space-y-4">
            <p className="text-[15px] text-muted">
              Com bolsa, as propinas deixam de se cobrar ao encarregado: facturam-se à empresa, todos os meses, numa Factura a crédito (Gestão › Bolsas).
            </p>
            <EscolherCliente texto="Empresa (cliente do BOSS com NIF)" onEscolher={async (c) => feito(await acc.fazer(() => api.matriculaBolsa(m.id, c.id)))} />
            {m.bolsa_client_id && (
              <button type="button" className="btn btn-ghost w-full" disabled={acc.ocupado} onClick={async () => feito(await acc.fazer(() => api.matriculaBolsa(m.id, null)))}>
                Tirar a bolsa
              </button>
            )}
            <Erro texto={acc.erro} />
          </div>
        )}
      </Folha>

      <Folha aberta={accao === "sair"} titulo="Anular ou transferir" onFechar={() => setAccao(null)}>
        {m && (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); feito(await acc.fazer(() => api.matriculaEstado(m.id, estado, motivo))); }}>
            <Escolha
              nome="O que aconteceu"
              valor={estado}
              onMudar={setEstado}
              opcoes={[{ v: "transferida", nome: "Saiu da escola" }, { v: "anulada", nome: "Foi engano" }]}
            />
            <div>
              <label className="field-label" htmlFor="s-mot">Motivo</label>
              <input id="s-mot" className="field" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={300} placeholder={estado === "transferida" ? "Mudou-se para o Lubango" : "Matriculado na turma errada"} />
            </div>
            <p className="hint">As propinas por pagar dos meses seguintes deixam de se cobrar. O que já foi pago e facturado fica como está.</p>
            <Erro texto={acc.erro} />
            <button type="submit" className="btn btn-strong w-full" disabled={acc.ocupado || motivo.trim().length < 3}>Confirmar</button>
          </form>
        )}
      </Folha>
    </div>
  );
}

const ABAS = [
  { v: "conta", nome: "Conta" },
  { v: "matricula", nome: "Matrícula e ficha" },
  { v: "faltas", nome: "Faltas" },
  { v: "portal", nome: "Portal" },
] as const;
type Aba = (typeof ABAS)[number]["v"];

function Aluno({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("a") ?? "";
  const { dados: a, erro, recarregar, setDados } = useCarga(() => api.aluno(id), [id]);
  const inicial = (params.get("aba") as Aba | null) ?? (params.get("matricular") === "1" ? "matricula" : "conta");
  const [aba, setAba] = useState<Aba>(inicial);
  const mudarAba = (v: Aba) => {
    setAba(v);
    router.replace(`/aluno?a=${id}&aba=${v}`, { scroll: false });
  };
  const titulo = useMemo(() => a?.nome ?? "", [a]);
  useEffect(() => { if (titulo) document.title = `${titulo} · BOSS Educação`; }, [titulo]);
  if (!id) return <ErroDeCarga erro="Aluno não indicado." onTentar={() => router.push("/alunos")} />;
  if (erro === SEM_LIGACAO && !a && (eu.papel === "direccao" || eu.papel === "secretaria")) return <AlunoSemInternet eu={eu} aluno={id} />;
  if (erro && !a) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!a) return <Carregar />;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/alunos" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />Alunos</Link>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="h-title">{a.nome}</h1>
            <p className="text-sm text-muted">Processo n.º {a.processo}{a.matricula && ` · ${a.matricula.turma}`}{!a.activo && " · inactivo"}</p>
          </div>
          {a.matricula && (
            <Link href={`/boletim?a=${a.id}`} className="btn btn-ghost btn-sm"><FileText size={15} aria-hidden />Boletim</Link>
          )}
        </div>
      </div>
      <nav aria-label="Secções do aluno" className="flex gap-1.5 overflow-x-auto">
        {ABAS.map((x) => (
          <button key={x.v} type="button" aria-current={aba === x.v ? "page" : undefined} className={`tab ${aba === x.v ? "tab-on" : ""}`} onClick={() => mudarAba(x.v)}>
            {x.nome}
          </button>
        ))}
      </nav>
      {aba === "conta" && <Conta eu={eu} aluno={a} />}
      {aba === "matricula" && <Matricula eu={eu} aluno={a} onMudou={(n) => setDados({ ...a, ...n })} />}
      {aba === "faltas" && <Faltas eu={eu} aluno={a} />}
      {aba === "portal" && <AcessoPortal aluno={a} />}
    </div>
  );
}

export function PaginaAluno() {
  return <Moldura papeis={["direccao", "secretaria"]}>{(eu) => <Aluno eu={eu} />}</Moldura>;
}
