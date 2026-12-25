"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CloudOff, Plus, Printer, Search, Trash2 } from "lucide-react";
import {
  MENCAO, alunosSemInternet, contaSemInternet, dadosDoTalaoSemInternet, emitirSemInternet, ouvirContingencia,
  ouvirProntidao, percebi, procurarClientesGuardados, prontidao,
  type AlunoPorReceber, type ClienteDaFactura, type ContaSemInternet, type Prontidao, type RegistoFactura,
} from "@/lib/contingencia";
import {
  alternarCobranca, hojeLuanda, linhasDaFactura, multaComIva, problemaDoNif, problemaDoNome, soNif, totaisDe,
  type ArtigoDaCopia, type CobrancaPorPagar,
} from "@/lib/contingenciaContas";
import { imprimirDadosDoTalao } from "@/lib/imprimirTalao";
import { mensagem } from "@/lib/api";
import { FORMA, data, hora, kz, plural, quantidade } from "@/lib/formato";
import type { Cliente, Eu, Forma } from "@/lib/tipos";
import { Carregar } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { AvisoCopia, Erro, Escolha } from "@/components/comum";

const FORMAS = (Object.keys(FORMA) as Forma[]).map((f) => ({ v: f, nome: FORMA[f] }));

/** Este aparelho pode emitir sem internet? Volta a perguntar quando a série ou a lista mudam. */
function useProntidao(eu: Eu): Prontidao | null {
  const [p, setP] = useState<Prontidao | null>(null);
  useEffect(() => {
    let vivo = true;
    const ver = () => void prontidao(eu).then((x) => vivo && setP(x));
    ver();
    const tirar = ouvirProntidao(ver);
    const tirarLista = ouvirContingencia(eu, ver);
    return () => { vivo = false; tirar(); tirarLista(); };
  }, [eu]);
  return p;
}

/** As facturas emitidas sem internet neste aparelho (por enviar, recusadas e as que chegaram há pouco). */
function useFacturasDoAparelho(eu: Eu): RegistoFactura[] {
  const [lista, setLista] = useState<RegistoFactura[]>([]);
  useEffect(() => ouvirContingencia(eu, setLista), [eu]);
  return lista;
}

function BotaoImprimir({ eu, f, largura, className = "btn btn-primary w-full", texto = "Imprimir talão" }: { eu: Eu; f: RegistoFactura; largura: 58 | 80; className?: string; texto?: string }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={ocupado}
        onClick={async () => {
          setOcupado(true);
          setErro(null);
          try {
            await imprimirDadosDoTalao(await dadosDoTalaoSemInternet(eu, f), largura);
          } catch (err) {
            setErro(mensagem(err));
          } finally {
            setOcupado(false);
          }
        }}
      >
        <Printer size={16} aria-hidden />
        {ocupado ? "A preparar o talão…" : texto}
      </button>
      {erro && <p className="mt-2 text-sm font-medium text-danger" role="alert">{erro}</p>}
    </>
  );
}

/** Porque não se pode receber sem internet neste aparelho (ou o aviso dos dias sem ligação). */
function AvisoProntidao({ p }: { p: Prontidao }) {
  if (p.pode && !p.avisar) return null;
  return (
    <p className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${p.pode ? "bg-accent-soft text-accent-text" : "bg-danger-soft text-danger"}`} role="status">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{p.pode ? p.avisar : p.motivo}</span>
    </p>
  );
}

function SemCopia({ texto }: { texto: string }) {
  return (
    <div className="card p-5" role="status">
      <p className="flex items-center gap-2 text-[15px] font-semibold"><CloudOff size={18} aria-hidden /> Sem internet</p>
      <p className="mt-1 text-sm text-muted">{texto}</p>
    </div>
  );
}

const ESTADO_FACTURA: Record<RegistoFactura["estado"], string> = { por_enviar: "Por enviar", feito: "Chegou ao BOSS", aviso: "Chegou, com aviso", recusado: "Recusada" };

/** As facturas emitidas sem internet neste aparelho: o que falta enviar, as recusas e os avisos. */
export function FacturasDoAparelho({ eu, largura }: { eu: Eu; largura: 58 | 80 }) {
  const lista = useFacturasDoAparelho(eu);
  if (lista.length === 0) return null;
  const porEnviar = lista.filter((f) => f.estado === "por_enviar");
  return (
    <section className="card p-4" aria-labelledby="ct-facturas">
      <h2 id="ct-facturas" className="font-display text-lg font-bold">Facturas emitidas sem internet neste aparelho</h2>
      {porEnviar.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {porEnviar.length === 1 ? "1 ainda não chegou" : `${porEnviar.length} ainda não chegaram`} ao BOSS. Seguem sozinhas quando a ligação voltar, com a sessão de alguém da direcção ou da secretaria aberta neste aparelho.
        </p>
      )}
      <ul className="mt-2 divide-y divide-line">
        {[...lista].reverse().map((f) => (
          <li key={f.chave} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold break-words">
                <span className="font-normal text-muted">{hora(f.feita_em)} ·</span> {f.full_number}
                {f.dados && <span className="font-normal text-muted"> · {f.dados.aluno.nome}</span>}
              </p>
              <p className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className={`pill ${f.estado === "recusado" ? "bg-danger-soft text-danger" : f.estado === "aviso" ? "bg-accent-soft text-accent-text" : f.estado === "feito" ? "bg-success-soft text-success" : "bg-divider text-ink"}`}>{ESTADO_FACTURA[f.estado]}</span>
              </p>
              {f.mensagem && <p className={`mt-1 text-sm break-words ${f.estado === "recusado" ? "font-semibold text-danger" : ""}`}>{f.mensagem}</p>}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
              <span className="font-display text-lg font-bold whitespace-nowrap tabular-nums">{kz(f.total)}</span>
              {f.dados && <div className="shrink-0"><BotaoImprimir eu={eu} f={f} largura={largura} className="btn btn-ghost btn-sm" texto="Talão" /></div>}
              {(f.estado === "feito" || f.estado === "aviso") && <button type="button" className="btn btn-ghost btn-sm" onClick={() => void percebi(f)}>Percebi</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ a lista de alunos sem internet

/** «Alunos» sem ligação: procurar na cópia deste aparelho e receber com a Factura-Recibo emitida aqui. */
export function AlunosSemInternet({ eu }: { eu: Eu }) {
  const largura = eu.escola?.largura_talao ?? 80;
  const p = useProntidao(eu);
  const lista = useFacturasDoAparelho(eu);
  const [r, setR] = useState<{ alunos: AlunoPorReceber[]; em: number } | null | undefined>(undefined);
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void alunosSemInternet(eu).then((x) => vivo && setR(x));
    return () => { vivo = false; };
  }, [eu, lista]);

  if (r === undefined || p === null) return <Carregar />;
  if (r === null) {
    return (
      <div className="space-y-4">
        <FacturasDoAparelho eu={eu} largura={largura} />
        <SemCopia texto="Este aparelho não tem a lista das propinas por pagar. Ela fica guardada quando se abre a aplicação com internet (vale 3 dias)." />
      </div>
    );
  }
  const t = texto.trim().toLowerCase();
  const vistos = r.alunos.filter((a) => !t || a.aluno.nome.toLowerCase().includes(t) || String(a.aluno.processo) === t || (a.aluno.turma ?? "").toLowerCase().includes(t));
  return (
    <div className="space-y-4">
      <AvisoCopia em={r.em} />
      <AvisoProntidao p={p} />
      <FacturasDoAparelho eu={eu} largura={largura} />
      {p.pode && <p className="text-sm text-muted">{p.semAgt ? "Sem internet, a Factura-Recibo sai neste aparelho e segue para o BOSS quando a ligação voltar." : "Sem internet, a Factura-Recibo sai neste aparelho com a menção de contingência e segue para o BOSS e para a AGT quando a ligação voltar."}</p>}
      <label className="relative block">
        <span className="sr-only">Procurar aluno</span>
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
        <input className="field pl-9" type="search" placeholder="Nome, n.º de processo ou turma" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {vistos.length === 0 ? (
        <p className="card p-5 text-center text-[15px] text-muted">{t ? "Nenhum aluno com propinas por pagar com esse nome na cópia deste aparelho." : "Não há propinas por pagar na cópia deste aparelho."}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{plural(vistos.length, "aluno com propinas por pagar", "alunos com propinas por pagar")}</p>
          <ul className="space-y-2">
            {vistos.slice(0, 200).map((a) => (
              <li key={a.aluno.id}>
                <button type="button" className="card flex w-full items-center justify-between gap-3 p-3.5 text-left hover:border-muted" onClick={() => setAberto(a.aluno.id)}>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{a.aluno.nome}</span>
                    <span className="block truncate text-sm text-muted">Processo {a.aluno.processo}{a.aluno.turma && ` · ${a.aluno.turma}`}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {a.emAtraso > 0
                      ? <span className="block text-sm font-semibold text-danger tabular-nums">{kz(a.emAtraso)} em atraso</span>
                      : <span className="block text-sm text-muted">Em dia</span>}
                    <span className="block text-sm font-semibold">Receber</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <ReceberNaFolha eu={eu} aluno={aberto} nome={r.alunos.find((a) => a.aluno.id === aberto)?.aluno.nome ?? ""} onFechar={() => setAberto(null)} />
    </div>
  );
}

/** A conta de um aluno aberta sem internet (a ficha do aluno não abre sem ligação): só o que se recebe. */
export function AlunoSemInternet({ eu, aluno }: { eu: Eu; aluno: string }) {
  const [conta, setConta] = useState<ContaSemInternet | null | undefined>(undefined);
  const [aberta, setAberta] = useState(false);
  const lista = useFacturasDoAparelho(eu);
  useEffect(() => {
    let vivo = true;
    void contaSemInternet(eu, aluno).then((x) => vivo && setConta(x));
    return () => { vivo = false; };
  }, [eu, aluno, lista]);
  if (conta === undefined) return <Carregar />;
  if (eu.papel !== "direccao" && eu.papel !== "secretaria") return <SemCopia texto="A ficha do aluno precisa de internet." />;
  if (conta === null) {
    return (
      <div className="space-y-3">
        <SemCopia texto="A ficha do aluno precisa de internet, e este aluno não tem propinas por pagar na cópia deste aparelho." />
        <Link href="/alunos" className="btn btn-ghost w-full">Ver os alunos guardados neste aparelho</Link>
      </div>
    );
  }
  const dia = hojeLuanda();
  const emAtraso = conta.cobrancas.filter((c) => c.vencimento < dia).reduce((s, c) => s + c.valor, 0);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="h-title">{conta.aluno.nome}</h1>
        <p className="text-sm text-muted">Processo {conta.aluno.processo}{conta.aluno.turma && ` · ${conta.aluno.turma}`}</p>
      </div>
      <AvisoCopia em={conta.em} />
      <div className="grid grid-cols-2 gap-3">
        <div className={`card p-4 ${emAtraso > 0 ? "border-danger" : ""}`}>
          <p className="text-sm text-muted">Em atraso</p>
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${emAtraso > 0 ? "text-danger" : ""}`}>{kz(emAtraso)}</p>
        </div>
        <button type="button" className="btn btn-primary h-auto min-h-full flex-col" onClick={() => setAberta(true)}>Receber</button>
      </div>
      <p className="text-sm text-muted">Sem internet só se recebe: a matrícula, as faltas, as notas e o portal esperam pela ligação.</p>
      <ReceberNaFolha eu={eu} aluno={aberta ? aluno : null} nome={conta.aluno.nome} onFechar={() => setAberta(false)} />
    </div>
  );
}

function ReceberNaFolha({ eu, aluno, nome, onFechar }: { eu: Eu; aluno: string | null; nome: string; onFechar: () => void }) {
  return (
    <Folha aberta={!!aluno} titulo={`Receber · ${nome}`} onFechar={onFechar}>
      {aluno && <ReceberDoAluno key={aluno} eu={eu} aluno={aluno} onFechar={onFechar} />}
    </Folha>
  );
}

function ReceberDoAluno({ eu, aluno, onFechar }: { eu: Eu; aluno: string; onFechar: () => void }) {
  const [conta, setConta] = useState<ContaSemInternet | null | undefined>(undefined);
  const [feita, setFeita] = useState<RegistoFactura | null>(null);
  useEffect(() => {
    let vivo = true;
    void contaSemInternet(eu, aluno).then((x) => vivo && setConta(x));
    return () => { vivo = false; };
  }, [eu, aluno]);
  if (feita) return <EmitidaSemInternet eu={eu} feita={feita} largura={eu.escola?.largura_talao ?? 80} onFechar={onFechar} />;
  if (conta === undefined) return <Carregar />;
  if (conta === null) return <p className="text-sm text-muted">Este aluno já não tem propinas por pagar na cópia deste aparelho.</p>;
  return <ReceberSemInternet eu={eu} conta={conta} onFeito={setFeita} />;
}

// ------------------------------------------------------------------ receber sem internet

/** Receber sem internet: como «Receber» com ligação (meses pela ordem, artigos, multa, formas, cliente), da cópia. */
function ReceberSemInternet({ eu, conta, onFeito }: { eu: Eu; conta: ContaSemInternet; onFeito: (r: RegistoFactura) => void }) {
  const direccao = eu.papel === "direccao";
  const p = useProntidao(eu);
  const dia = hojeLuanda();
  const abertas = conta.cobrancas;
  const [escolhidas, setEscolhidas] = useState<Set<string>>(() => {
    const vencidas = abertas.filter((c) => c.vencimento < dia || c.tipo === "matricula");
    return new Set((vencidas.length ? vencidas : abertas.slice(0, 1)).map((c) => c.id));
  });
  const [extras, setExtras] = useState<{ artigo: ArtigoDaCopia; quantidade: number }[]>([]);
  const [artigo, setArtigo] = useState(false);
  const [procuraArtigo, setProcuraArtigo] = useState("");
  const [semMulta, setSemMulta] = useState(false);
  const [forma, setForma] = useState<Forma | null>("numerario");
  const [dividir, setDividir] = useState(false);
  const [parte1, setParte1] = useState({ forma: "numerario" as Forma, valor: "" });
  const [forma2, setForma2] = useState<Forma>("multicaixa");
  const padrao: ClienteDaFactura | null = conta.aluno.cliente ? { ...conta.aluno.cliente } : conta.consumidor ? { ...conta.consumidor } : null;
  const [cliente, setCliente] = useState<ClienteDaFactura | null>(padrao);
  const [mudarCliente, setMudarCliente] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const trinco = useRef(false);

  const lista = abertas.filter((c) => escolhidas.has(c.id));
  const linhas = linhasDaFactura({ cobrancas: lista, artigos: extras, multaPercent: conta.multaPercent, dia, semMulta, regimeSemIva: conta.regimeSemIva });
  const total = totaisDe(linhas).total;
  const multa = totaisDe(linhas.filter((l) => l.multa_de)).total;
  const v1 = Number(parte1.valor.replace(",", "."));
  const v2 = Math.round((total - v1) * 100) / 100;
  const partesOk = !dividir || (v1 > 0 && v2 > 0);
  const precoArtigo = (a: ArtigoDaCopia) => totaisDe(linhasDaFactura({ cobrancas: [], artigos: [{ artigo: a, quantidade: 1 }], multaPercent: 0, dia, regimeSemIva: conta.regimeSemIva })).total;
  const artigosVistos = conta.produtos.filter((a) => !procuraArtigo.trim() || a.nome.toLowerCase().includes(procuraArtigo.trim().toLowerCase())).slice(0, 60);

  if (p === null) return <Carregar />;

  async function receber() {
    if (trinco.current || !p?.pode) return;
    trinco.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const r = await emitirSemInternet({
        eu, conta, cobrancas: lista, artigos: extras, semMulta, cliente,
        pagamentos: dividir ? [{ forma: parte1.forma, valor: v1 }, { forma: forma2, valor: v2 }] : [{ forma: forma!, valor: total }],
      });
      onFeito(r);
      // O talão sai logo: a factura já está guardada neste aparelho.
      void imprimirDadosDoTalao(await dadosDoTalaoSemInternet(eu, r), eu.escola?.largura_talao ?? 80).catch(() => undefined);
    } catch (err) {
      setErro(mensagem(err));
    } finally {
      trinco.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-5">
      <AvisoProntidao p={p} />
      {abertas.length > 0 && (
        <fieldset className="min-w-0 space-y-2">
          <legend className="field-label">O que vai pagar</legend>
          {abertas.map((c: CobrancaPorPagar) => {
            const m = multaComIva(c, conta.multaPercent, dia);
            return (
              <label key={c.id} className="card flex cursor-pointer items-center gap-3 p-3">
                <input type="checkbox" className="h-5 w-5 accent-current" checked={escolhidas.has(c.id)} onChange={() => setEscolhidas(alternarCobranca(escolhidas, abertas, c))} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{c.descricao}</span>
                  <span className="text-sm text-muted">
                    vence a {data(c.vencimento)}
                    {m > 0 && !semMulta && <span className="font-semibold text-danger"> · multa {kz(m)}</span>}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">{kz(c.valor)}</span>
              </label>
            );
          })}
        </fieldset>
      )}

      <div className="space-y-2">
        {extras.map((e, i) => (
          <div key={e.artigo.id} className="card flex items-center gap-3 p-3">
            <span className="min-w-0 flex-1 truncate font-semibold">{e.artigo.nome}</span>
            <input
              className="field w-16 text-center"
              type="number"
              min={1}
              max={1000}
              aria-label={`Quantidade de ${e.artigo.nome}`}
              value={e.quantidade}
              onChange={(ev) => setExtras(extras.map((x, j) => (j === i ? { ...x, quantidade: Math.max(1, Math.min(1000, Math.floor(Number(ev.target.value)) || 1)) } : x)))}
            />
            <span className="w-24 shrink-0 text-right tabular-nums">{kz(precoArtigo(e.artigo) * e.quantidade)}</span>
            <button type="button" className="rounded-lg p-2 text-muted hover:text-danger" aria-label={`Tirar ${e.artigo.nome}`} onClick={() => setExtras(extras.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {artigo ? (
          <div className="space-y-1">
            <input className="field" placeholder="Procurar artigo (uniforme, livro…)" aria-label="Procurar artigo" value={procuraArtigo} onChange={(e) => setProcuraArtigo(e.target.value)} />
            <ul className="max-h-56 overflow-y-auto rounded-xl border border-line">
              {artigosVistos.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-divider"
                    onClick={() => { setArtigo(false); setExtras(extras.some((x) => x.artigo.id === a.id) ? extras : [...extras, { artigo: a, quantidade: 1 }]); }}
                  >
                    <span className="min-w-0 truncate font-semibold">{a.nome}</span>
                    <span className="shrink-0 tabular-nums">{kz(precoArtigo(a))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArtigo(true)}><Plus size={15} aria-hidden />Juntar artigo</button>
        )}
      </div>

      {direccao && lista.some((c) => multaComIva(c, conta.multaPercent, dia) > 0) && (
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" className="h-5 w-5" checked={semMulta} onChange={(e) => setSemMulta(e.target.checked)} />
          Dispensar a multa
        </label>
      )}

      <div className="rounded-2xl bg-divider px-4 py-2">
        {multa > 0 && <div className="flex justify-between gap-3 py-1.5 text-[15px]"><span className="text-muted">Multa</span><span className="tabular-nums">{kz(multa)}</span></div>}
        <div className="flex justify-between gap-3 py-1.5 font-display text-lg font-bold"><span>Total</span><span className="tabular-nums">{kz(total)}</span></div>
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
              <span className="block truncate font-semibold">{cliente?.nome ?? "Sem cliente"}</span>
              {cliente?.nif && cliente.nif !== "999999999" && <span className="text-sm text-muted">NIF {cliente.nif}</span>}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMudarCliente(true)}>Mudar</button>
          </div>
        ) : (
          <ClienteSemInternet
            encarregado={conta.aluno.cliente ? null : conta.aluno.encarregado}
            consumidor={conta.consumidor}
            onEscolher={(c) => { setCliente(c); setMudarCliente(false); }}
          />
        )}
      </div>

      <Erro texto={erro} />
      <button type="button" className="btn btn-primary w-full" disabled={ocupado || !p.pode || total <= 0 || !partesOk || (!dividir && !forma) || !cliente} onClick={receber}>
        {ocupado ? "A emitir a factura…" : `Receber ${kz(total)}`}
      </button>
      <p className="text-center text-xs text-muted">{p.semAgt ? "Sem internet, a Factura-Recibo sai neste aparelho e segue para o BOSS quando a ligação voltar." : `Sem internet, a Factura-Recibo sai neste aparelho com a menção «${MENCAO.replace(/\.$/, "")}» e segue para o BOSS e para a AGT quando a ligação voltar.`}</p>
    </div>
  );
}

/** O cliente sem internet: o NIF do encarregado, um dos guardados neste aparelho, nome e NIF escritos aqui, ou Consumidor final. */
function ClienteSemInternet({ encarregado, consumidor, onEscolher }: { encarregado: string | null; consumidor: Cliente | null; onEscolher: (c: ClienteDaFactura | null) => void }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Cliente[]>([]);
  const [nome, setNome] = useState(encarregado ?? "");
  const [nif, setNif] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => void procurarClientesGuardados(texto).then((l) => vivo && setLista(l)), 200);
    return () => { vivo = false; clearTimeout(t); };
  }, [texto]);

  return (
    <div className="space-y-4 rounded-2xl border border-line p-3">
      <div className="space-y-2">
        <p className="text-sm">{encarregado ? <>Factura em nome do encarregado, <strong>{encarregado}</strong>, ou de outra pessoa, com o NIF:</> : "Factura em nome de outra pessoa ou empresa, com o NIF:"}</p>
        <input className="field" aria-label="Nome do cliente" placeholder="Nome" autoComplete="off" value={nome} onChange={(e) => { setNome(e.target.value); setErro(null); }} />
        <div className="flex gap-2">
          <input className="field" aria-label="NIF do cliente" placeholder="NIF ou n.º do BI" autoComplete="off" value={nif} maxLength={20} onChange={(e) => { setNif(e.target.value); setErro(null); }} />
          <button
            type="button"
            className="btn btn-strong shrink-0"
            onClick={() => {
              const n = nome.trim().replace(/\s+/g, " ");
              const problema = problemaDoNome(n) ?? problemaDoNif(nif);
              if (problema) return setErro(problema);
              onEscolher({ id: null, nome: n, nif: soNif(nif), encarregado: !!encarregado && n === encarregado.trim().replace(/\s+/g, " ") });
            }}
          >
            Usar
          </button>
        </div>
        <Erro texto={erro} />
        <p className="text-xs text-muted">Ao voltar a ligação, o BOSS procura o cliente por este NIF ou cria-o{encarregado ? "; com o nome do encarregado, fica ligado a ele para as próximas facturas" : ""}.</p>
      </div>
      <div className="space-y-1 border-t border-line pt-3">
        <input className="field" placeholder="Outro cliente guardado neste aparelho (nome ou NIF)" aria-label="Procurar nos clientes guardados neste aparelho" value={texto} onChange={(e) => setTexto(e.target.value)} />
        {texto.trim().length >= 2 && lista.length === 0 && <p className="text-sm text-muted">Nenhum cliente guardado com esse nome ou NIF.</p>}
        {lista.length > 0 && (
          <ul className="max-h-48 overflow-y-auto rounded-xl border border-line">
            {lista.map((c) => (
              <li key={c.id}>
                <button type="button" className="w-full px-3 py-2 text-left hover:bg-divider" onClick={() => onEscolher({ id: c.id, nome: c.nome, nif: c.nif })}>
                  <span className="block font-semibold">{c.nome}</span>
                  {c.nif && <span className="text-sm text-muted">NIF {c.nif}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {consumidor && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEscolher({ ...consumidor })}>Consumidor final</button>}
    </div>
  );
}

/** Depois de emitir sem internet: o número, a menção de contingência e o talão. */
function EmitidaSemInternet({ eu, feita, largura, onFechar }: { eu: Eu; feita: RegistoFactura; largura: 58 | 80; onFechar: () => void }) {
  const d = feita.dados!;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-success-soft p-4 text-success" role="status">
        <p className="flex items-center gap-2 font-display text-lg font-bold"><CheckCircle2 size={20} aria-hidden />Recebido {kz(feita.total)}</p>
        <p className="text-sm">{feita.full_number} · {d.impresso?.name ?? ""}</p>
        {!feita.sem_agt && <p className="mt-1 text-xs">{MENCAO}</p>}
      </div>
      <ul className="text-[15px]">
        {d.linhas.map((l, i) => (
          <li key={i} className="flex justify-between gap-3 py-1">
            <span>{l.quantidade !== 1 && `${quantidade(l.quantidade)} × `}{l.nome}</span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">{kz(Math.round((l.subtotal + l.iva) * 100) / 100)}</span>
          </li>
        ))}
      </ul>
      {d.pagamentos.length > 1 && (
        <ul className="divide-y divide-line rounded-xl border border-line px-4">
          {d.pagamentos.map((g, i) => (
            <li key={i} className="flex justify-between gap-3 py-2 text-[15px]"><span>{FORMA[g.forma]}</span><span className="shrink-0 font-semibold tabular-nums">{kz(g.valor)}</span></li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">A factura está guardada neste aparelho e segue para o BOSS{feita.sem_agt ? "" : " e para a AGT"} quando a ligação voltar. O envio por e-mail fica para depois, a partir da conta do aluno.</p>
      <BotaoImprimir eu={eu} f={feita} largura={largura} />
      <button type="button" className="btn btn-ghost w-full" onClick={onFechar}>Fechar</button>
    </div>
  );
}
