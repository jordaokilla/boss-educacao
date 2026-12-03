import { hojeEmLuanda } from "./formato";
import type { AnoLectivo, Trimestre } from "./tipos";

/** Os trimestres do ano lectivo actual. */
export function trimestresDoAno(anos: AnoLectivo[] | null): Trimestre[] {
  return [...(anos?.find((a) => a.actual)?.trimestres ?? [])].sort((a, b) => a.numero - b.numero);
}

/** O trimestre em que estamos; entre trimestres (férias), o último que já começou; antes do ano, o primeiro. */
export function trimestreDeHoje(trimestres: Trimestre[]): Trimestre | null {
  const hoje = hojeEmLuanda();
  const dentro = trimestres.find((t) => t.inicio <= hoje && hoje <= t.fim);
  if (dentro) return dentro;
  const comecados = trimestres.filter((t) => t.inicio <= hoje);
  return comecados[comecados.length - 1] ?? trimestres[0] ?? null;
}
