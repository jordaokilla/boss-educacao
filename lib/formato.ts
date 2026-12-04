export function kz(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return "—";
  return `${new Intl.NumberFormat("pt-AO", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(valor)} Kz`;
}

export const quantidade = (n: number) => new Intl.NumberFormat("pt-AO", { maximumFractionDigits: 3 }).format(n);

export const PAPEL = { direccao: "Direcção", secretaria: "Secretaria", professor: "Professor" } as const;

export const FORMA = { numerario: "Numerário", multicaixa: "Multicaixa", transferencia: "Transferência" } as const;

export const TIPO_ESCOLA = { colegio: "Colégio", centro_formacao: "Centro de formação", explicacoes: "Centro de explicações" } as const;

export const TURNO = { manha: "Manhã", tarde: "Tarde", noite: "Noite" } as const;

export const NIVEL = {
  iniciacao: "Iniciação",
  primario: "Ensino primário",
  primeiro_ciclo: "I ciclo",
  segundo_ciclo: "II ciclo",
  formacao: "Formação",
  outro: "Outro",
} as const;

export const MARCA = { presente: "Presente", falta: "Falta", atraso: "Atraso", justificada: "Justificada" } as const;

export const ESTADO_COBRANCA = { aberta: "Por pagar", paga: "Paga", facturada: "Facturada à bolsa", anulada: "Dispensada" } as const;

export const ESTADO_MATRICULA = { activa: "Activa", anulada: "Anulada", transferida: "Transferida", concluida: "Concluída" } as const;

export const DOC_IDENT = { bi: "Bilhete de Identidade", cedula: "Cédula pessoal", passaporte: "Passaporte", outro: "Outro" } as const;

/** «Outubro de 2026» a partir de «2026-10-01». */
export function mesNome(mes: string): string {
  const nomes = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const [a, m] = mes.split("-");
  return `${nomes[Number(m) - 1]} de ${a}`;
}

/** Uma nota de 0 a 20 («12,5»). */
export function nota(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat("pt-AO", { maximumFractionDigits: 1 }).format(n);
}

/** Hoje em Luanda, «AAAA-MM-DD». */
export function hojeEmLuanda(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());
}

/** Soma dias a uma data «AAAA-MM-DD». */
export function somaDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Noites entre duas datas. */
export function noites(entrada: string, saida: string): number {
  return Math.round((Date.parse(`${saida}T12:00:00Z`) - Date.parse(`${entrada}T12:00:00Z`)) / 86400000);
}

/** «12/03» ou «12/03/2027». */
export function data(dia: string | null | undefined, ano = false): string {
  if (!dia) return "";
  const [a, m, d] = dia.slice(0, 10).split("-");
  return ano ? `${d}/${m}/${a}` : `${d}/${m}`;
}

/** «sex., 12/03». */
export function diaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  const semana = new Intl.DateTimeFormat("pt-AO", { weekday: "short", timeZone: "UTC" }).format(d);
  return `${semana} ${data(dia)}`;
}

export function hora(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-AO", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Luanda" }).format(new Date(iso)).replace(":", "h");
}

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Telemóvel angolano: 9 algarismos começados por 9 (aceita +244 e espaços). Igual ao do BOSS. */
export function telemovel(texto: string): string | null {
  let p = texto.replace(/\D/g, "");
  if (p.startsWith("00244")) p = p.slice(5);
  else if (p.startsWith("244") && p.length === 12) p = p.slice(3);
  return /^9\d{8}$/.test(p) ? p : null;
}

/** «923 456 789». */
export const telemovelBonito = (t: string) => `${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}`;
