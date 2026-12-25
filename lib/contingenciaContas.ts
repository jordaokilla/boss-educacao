// Contas da Factura-Recibo emitida sem internet (lib/contingencia.ts), sem dependências, para se provarem à parte
// (base-de-testes/contingencia/contas.test.mjs). Têm de dar exactamente o que educacao.pagar dá, porque o hash impresso
// no talão leva o total e o servidor grava a factura com os mesmos valores (public._contingencia_factura confere-os).

/** Uma propina ou matrícula em aberto, como a cópia do aparelho a guarda (educacao.contingencia_preparar). */
export interface CobrancaPorPagar {
  id: string;
  aluno_id: string;
  matricula_id: string;
  tipo: "matricula" | "propina";
  /** O mês da propina (AAAA-MM-01); nulo na matrícula. */
  mes: string | null;
  descricao: string;
  produto: string | null;
  /** Preço sem IVA, já com o desconto da matrícula. */
  preco: number;
  taxa: number;
  isencao: string | null;
  /** O valor a pagar, com IVA. */
  valor: number;
  vencimento: string;
}

/** Um artigo do BOSS (uniforme, livro, material), com o preço de agora sem IVA. */
export interface ArtigoDaCopia {
  id: string;
  nome: string;
  preco: number;
  taxa: number;
  isencao: string | null;
}

export interface LinhaDaFactura {
  produto: string | null;
  nome: string;
  quantidade: number;
  /** Preço unitário sem IVA. */
  preco: number;
  taxa: number;
  isencao: string | null;
  subtotal: number;
  iva: number;
  /** A propina ou matrícula que esta linha paga. */
  cobranca?: string;
  /** A propina cuja multa por atraso é esta linha. */
  multa_de?: string;
}

const cent = (v: number) => Math.round(v * 100) / 100;

/** educacao._iva: IVA por excesso ao cêntimo, sobre a base arredondada. */
export function ivaDe(base: number, taxa: number): number {
  return Math.ceil(Math.round(Math.round(base * 100) * taxa * 100) / 10000) / 100;
}

/** public.preco_com_iva_incluido: o preço com o IVA lá dentro (o preço final de sempre). */
export function precoFinal(preco: number, taxa: number): number {
  const p = cent(preco);
  return cent(p + ivaDe(p, taxa));
}

/** educacao._multa: round(preço × multa% / 100, 2), a meio para cima, sem IVA. Só propinas vencidas antes do dia. */
export function multaDe(c: CobrancaPorPagar, multaPercent: number, dia: string): number {
  if (c.tipo !== "propina" || !(multaPercent > 0) || !(c.vencimento < dia)) return 0;
  const p = Math.round(c.preco * 100);
  const pct = Math.round(multaPercent * 100);
  return Math.floor((p * pct + 5000) / 10000) / 100;
}

/** A multa com IVA, como o ecrã a mostra ao lado da propina. */
export function multaComIva(c: CobrancaPorPagar, multaPercent: number, dia: string): number {
  const m = multaDe(c, multaPercent, dia);
  return cent(m + ivaDe(m, c.taxa));
}

/** Uma linha sem IVA nem motivo de isenção: o BOSS não a aceita (educacao._emitir recusa-a). */
export function semMotivo(taxa: number, isencao: string | null, regimeSemIva: string | null): boolean {
  return !(taxa > 0) && !isencao && !regimeSemIva;
}

/** Regime simplificado ou de exclusão: as linhas com IVA passam a 0 % com o mesmo preço final (o gatilho da emissão). */
function noRegime(l: LinhaDaFactura, regimeSemIva: string | null): LinhaDaFactura {
  if (!regimeSemIva) return l;
  if (l.taxa > 0) {
    const unit = precoFinal(l.preco, l.taxa);
    return { ...l, preco: unit, taxa: 0, isencao: regimeSemIva, subtotal: cent(l.quantidade * unit), iva: 0 };
  }
  return l.isencao ? l : { ...l, isencao: regimeSemIva };
}

/** «Propina de Outubro…» → «propina de Outubro…» (o texto da multa de educacao.pagar). */
const minuscula = (t: string) => t.slice(0, 1).toLowerCase() + t.slice(1);

/**
 * As linhas da factura, pela ordem de educacao.pagar: a matrícula, as propinas por mês (cada uma seguida da sua multa,
 * se a houver e não for dispensada) e os artigos.
 */
export function linhasDaFactura(args: {
  cobrancas: CobrancaPorPagar[];
  artigos: { artigo: ArtigoDaCopia; quantidade: number }[];
  multaPercent: number;
  dia: string;
  semMulta?: boolean;
  regimeSemIva?: string | null;
}): LinhaDaFactura[] {
  const regime = args.regimeSemIva ?? null;
  const ordem = [...args.cobrancas].sort((a, b) => Number(a.tipo === "propina") - Number(b.tipo === "propina") || (a.mes ?? "").localeCompare(b.mes ?? ""));
  const linhas: LinhaDaFactura[] = [];
  for (const c of ordem) {
    linhas.push(noRegime({
      produto: c.produto, nome: c.descricao, quantidade: 1, preco: cent(c.preco), taxa: c.taxa,
      isencao: c.taxa > 0 ? null : c.isencao, subtotal: cent(c.preco), iva: ivaDe(c.preco, c.taxa), cobranca: c.id,
    }, regime));
    const m = args.semMulta ? 0 : multaDe(c, args.multaPercent, args.dia);
    if (m > 0) {
      linhas.push(noRegime({
        produto: null, nome: `Multa por atraso · ${minuscula(c.descricao)}`, quantidade: 1, preco: m, taxa: c.taxa,
        isencao: c.taxa > 0 ? null : c.isencao, subtotal: m, iva: ivaDe(m, c.taxa), multa_de: c.id,
      }, regime));
    }
  }
  for (const { artigo, quantidade } of args.artigos) {
    const sub = cent(quantidade * artigo.preco);
    linhas.push(noRegime({
      produto: artigo.id, nome: artigo.nome, quantidade, preco: cent(artigo.preco), taxa: artigo.taxa,
      isencao: artigo.taxa > 0 ? null : artigo.isencao, subtotal: sub, iva: ivaDe(sub, artigo.taxa),
    }, regime));
  }
  return linhas;
}

export function totaisDe(linhas: { subtotal: number; iva: number }[]): { subtotal: number; iva: number; total: number } {
  const subtotal = cent(linhas.reduce((s, l) => s + l.subtotal, 0));
  const iva = cent(linhas.reduce((s, l) => s + l.iva, 0));
  return { subtotal, iva, total: cent(subtotal + iva) };
}

/** As propinas pagam-se pela ordem: marcar um mês marca os anteriores; desmarcar tira os seguintes (como com internet). */
export function alternarCobranca(escolhidas: Set<string>, abertas: CobrancaPorPagar[], c: CobrancaPorPagar): Set<string> {
  const s = new Set(escolhidas);
  const propinas = abertas.filter((x) => x.tipo === "propina" && x.matricula_id === c.matricula_id);
  if (s.has(c.id)) {
    s.delete(c.id);
    if (c.tipo === "propina") propinas.filter((x) => x.mes! > c.mes!).forEach((x) => s.delete(x.id));
  } else {
    s.add(c.id);
    if (c.tipo === "propina") propinas.filter((x) => x.mes! < c.mes!).forEach((x) => s.add(x.id));
  }
  return s;
}

/** O texto do hash como public.generate_invoice_hash o monta (total com duas casas, numeric(15,2)). */
export function textoDoHash(data: string, numero: string, total: number, anterior: string | null): string {
  return `${data};${numero};${total.toFixed(2)};${anterior || "0"}`;
}

/** O dia em Luanda (a data da factura). */
export function hojeLuanda(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** NIF só com letras e algarismos, em maiúsculas, como a base o compara. */
export const soNif = (v: string) => v.replace(/[^0-9A-Za-z]/g, "").toUpperCase();

/**
 * O NIF escrito sem internet: tem de servir no BOSS quando a factura seguir (já vai impresso). Nulo se serve. A regra é
 * a de educacao.encarregado_cliente (9 a 14 letras e algarismos), sem o NIF do consumidor final.
 */
export function problemaDoNif(nif: string): string | null {
  const n = soNif(nif);
  if (!n) return "Escreva o NIF do cliente.";
  if (n === "999999999") return "Esse é o NIF do consumidor final. Para uma factura sem NIF, escolha «Consumidor final».";
  if (!/^[0-9A-Z]{9,14}$/.test(n) || !/[0-9]/.test(n) || /^0+$/.test(n)) {
    return "O NIF não parece válido. Confirme: tem 9 a 14 letras e algarismos (10 algarismos numa empresa).";
  }
  return null;
}

/** O nome do cliente escrito sem internet, como a base o grava (espaços seguidos juntos), ou a frase se não servir. */
export function problemaDoNome(nome: string): string | null {
  const n = nome.trim().replace(/\s+/g, " ");
  if (n.length < 2) return "Escreva o nome do cliente (pessoa ou empresa).";
  if (n.length > 200) return "O nome do cliente é demasiado comprido.";
  return null;
}
