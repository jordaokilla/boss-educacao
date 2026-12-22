"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { MARCA, diaSemana, hojeEmLuanda, hora, plural, somaDias } from "@/lib/formato";
import type { Chamada as TChamada, Eu, Marca } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { AvisoCopia, Erro, ErroDeCarga, useAccao, useCarga, useCargaComCopia } from "@/components/comum";
import { CHAVES, chamadaPorEnviar, comPendentesChamada, guardarChamada, lerChamada } from "@/lib/semRede";
import { useFila } from "@/lib/sem-rede/react";

const COR: Record<Marca, string> = {
  presente: "border-line bg-surface",
  falta: "border-danger bg-danger-soft text-danger",
  atraso: "border-accent bg-accent-soft text-accent-text",
  justificada: "border-line bg-divider",
};

/** A chamada de uma turma num dia: toca-se no aluno para marcar falta ou atraso; os outros estiveram presentes. */
function Chamada({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const turma = params.get("t") ?? "";
  const hoje = hojeEmLuanda();
  const dia = params.get("dia") ?? hoje;
  const disciplina = params.get("d") || null;
  const turmas = useCarga(() => api.turmas(), [], CHAVES.turmas);
  // Sem internet, a chamada vem da cópia do aparelho; a que está por enviar aparece já aplicada.
  const { dados: base, erro, recarregar, setDados, copiaEm } = useCargaComCopia(() => lerChamada(turma, dia, disciplina), [turma, dia, disciplina]);
  const fila = useFila();
  const pendente = chamadaPorEnviar(turma, dia, disciplina, fila);
  const c = base ? comPendentesChamada(base, disciplina, fila) : null;
  const [marcas, setMarcas] = useState<Record<string, { estado: Marca; nota: string | null }>>({});
  const [mudou, setMudou] = useState(false);
  const [guardado, setGuardado] = useState<"servidor" | "aparelho" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const acc = useAccao();
  // Quando chega uma chamada nova (outro dia, a que se acabou de guardar, ou a guardada no aparelho), as marcas partem dela.
  const [vinda, setVinda] = useState<{ base: TChamada | null; pendente: string | null }>({ base: null, pendente: null });
  if (base && c && (base !== vinda.base || (pendente && pendente.id !== vinda.pendente))) {
    setVinda({ base, pendente: pendente?.id ?? null });
    setMarcas(Object.fromEntries(c.alunos.map((a) => [a.matricula_id, { estado: a.estado, nota: a.nota }])));
    setMudou(false);
  }
  // A chamada guardada no aparelho chegou ao BOSS: volta a ler a do servidor.
  const tinhaPendente = useRef(!!pendente);
  useEffect(() => {
    if (tinhaPendente.current && !pendente) {
      setGuardado((g) => (g === "aparelho" ? null : g));
      void recarregar();
    }
    tinhaPendente.current = !!pendente;
  }, [pendente, recarregar]);

  const t = turmas.dados?.find((x) => x.id === turma);
  const director = t?.director_id === eu.user_id;
  const justifica = eu.papel !== "professor" || director;
  const ir = (p: { dia?: string; d?: string | null }) => {
    const q = new URLSearchParams({ t: turma, dia: p.dia ?? dia });
    const d = p.d === undefined ? disciplina : p.d;
    if (d) q.set("d", d);
    setGuardado(null);
    setAviso(null);
    router.replace(`/chamada?${q}`, { scroll: false });
  };
  // A ordem ao tocar: presente → falta → atraso (→ justificada, para quem justifica) → presente.
  const ciclo: Marca[] = justifica ? ["presente", "falta", "atraso", "justificada"] : ["presente", "falta", "atraso"];
  const tocar = (m: string) => {
    const actual = marcas[m]?.estado ?? "presente";
    // uma falta já justificada só a muda quem justifica
    if (actual === "justificada" && !justifica) return;
    const i = ciclo.indexOf(actual);
    setMarcas({ ...marcas, [m]: { estado: ciclo[(i + 1) % ciclo.length], nota: marcas[m]?.nota ?? null } });
    setMudou(true);
    setGuardado(null);
    setAviso(null);
  };

  if (!turma) return <ErroDeCarga erro="Escolha a turma." onTentar={() => router.push("/turmas")} />;
  if (erro && !c) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!c) return <Carregar />;
  const lista = Object.entries(marcas);
  const conta = (e: Marca) => lista.filter(([, v]) => v.estado === e).length;
  const fechado = c.trimestre?.fechado ?? false;
  const foraDosTrimestres = !c.trimestre;
  const demasiadoAntigo = eu.papel === "professor" && dia < somaDias(hoje, -7);
  const bloqueado = fechado || foraDosTrimestres || demasiadoAntigo;
  // disciplinas que esta pessoa pode chamar
  const disciplinas = (t?.professores ?? []).filter((p) => eu.papel !== "professor" || director || p.professor_id === eu.user_id);

  return (
    <div className="space-y-4 pb-24">
      <div>
        <Link href={`/turma?t=${turma}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden />{c.turma}</Link>
        <h1 className="h-title mt-1">Chamada</h1>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Dia anterior" onClick={() => ir({ dia: somaDias(dia, -1) })}><ChevronLeft size={18} /></button>
        <input type="date" className="field flex-1 text-center" aria-label="Dia" value={dia} max={hoje} onChange={(e) => e.target.value && ir({ dia: e.target.value })} />
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Dia seguinte" disabled={dia >= hoje} onClick={() => ir({ dia: somaDias(dia, 1) })}><ChevronRight size={18} /></button>
      </div>
      {disciplinas.length > 0 && (
        <select className="field" aria-label="Disciplina" value={disciplina ?? ""} onChange={(e) => ir({ d: e.target.value || null })}>
          {(eu.papel !== "professor" || director) && <option value="">O dia inteiro</option>}
          {eu.papel === "professor" && !director && !disciplina && <option value="">Escolha a disciplina</option>}
          {disciplinas.map((d) => <option key={d.disciplina_id} value={d.disciplina_id}>{d.disciplina}</option>)}
        </select>
      )}

      <AvisoCopia em={copiaEm} />
      <p className="text-sm text-muted">
        {diaSemana(dia)}{c.trimestre && ` · ${c.trimestre.numero}.º trimestre`}
        {pendente ? ` · guardada neste aparelho às ${hora(pendente.feita_em)}, por enviar` : c.feita ? ` · feita por ${c.feita_por ?? "—"} às ${hora(c.feita_em)}` : " · ainda não foi feita"}
      </p>
      {fechado && <p className="rounded-xl bg-divider px-4 py-3 text-sm">O {c.trimestre?.numero}.º trimestre está fechado: a chamada já não muda.</p>}
      {foraDosTrimestres && <p className="rounded-xl bg-divider px-4 py-3 text-sm">Este dia não está em nenhum trimestre do ano lectivo.</p>}
      {demasiadoAntigo && <p className="rounded-xl bg-divider px-4 py-3 text-sm">O professor faz a chamada até 7 dias para trás. Para dias mais antigos, fale com a secretaria.</p>}

      {c.alunos.length === 0 ? (
        <p className="text-sm text-muted">Ainda não há alunos matriculados nesta turma.</p>
      ) : (
        <>
          {!bloqueado && <p className="text-sm text-muted">Toque no aluno para marcar falta ou atraso. Quem não for marcado esteve presente.</p>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {c.alunos.map((a) => {
              const m = marcas[a.matricula_id]?.estado ?? a.estado;
              return (
                <li key={a.matricula_id}>
                  <button
                    type="button"
                    disabled={bloqueado}
                    onClick={() => tocar(a.matricula_id)}
                    aria-label={`${a.nome}: ${MARCA[m]}`}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-2 text-left ${COR[m]} disabled:cursor-default`}
                  >
                    <span className="w-6 shrink-0 text-right text-sm tabular-nums opacity-70">{a.numero}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{a.nome}</span>
                    <span className="shrink-0 text-sm font-bold">{m === "presente" ? "" : MARCA[m]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {!bloqueado && c.alunos.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface print:hidden">
          <div className="container-x flex items-center gap-3 py-3">
            <p className="min-w-0 flex-1 text-sm">
              <strong>{c.alunos.length - conta("falta") - conta("justificada")}</strong> presentes · {plural(conta("falta"), "falta", "faltas")} · {plural(conta("atraso"), "atraso", "atrasos")}
              {guardado === "servidor" && !aviso && <span className="block font-semibold text-success">Chamada guardada.</span>}
              {guardado === "aparelho" && <span className="block font-semibold text-accent-text">Guardada neste aparelho. Segue para o BOSS quando a ligação voltar.</span>}
              {aviso && <span className="block font-semibold text-accent-text">{aviso}</span>}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={acc.ocupado || (c.feita && !mudou) || (eu.papel === "professor" && !director && !disciplina && disciplinas.length > 0)}
              onClick={async () => {
                const marcados = lista.filter(([, v]) => v.estado !== "presente").map(([id, v]) => ({ matricula_id: id, estado: v.estado as Exclude<Marca, "presente">, nota: v.nota }));
                const r = await acc.fazer(() => guardarChamada({ turma, dia, disciplina, marcados }, { turma: c.turma, disciplina: c.disciplina }));
                if (!r) return;
                if (!r.resposta) return setGuardado("aparelho");
                if (r.resposta.estado === "recusado") return acc.setErro(r.resposta.mensagem ?? "A chamada não ficou guardada.");
                if (r.chamada) setDados(r.chamada);
                setGuardado("servidor");
                setAviso(r.resposta.estado === "aviso" ? r.resposta.mensagem ?? null : null);
              }}
            >
              {acc.ocupado ? "A guardar…" : c.feita ? "Guardar alterações" : "Guardar a chamada"}
            </button>
          </div>
          {acc.erro && <div className="container-x pb-3"><Erro texto={acc.erro} /></div>}
        </div>
      )}
    </div>
  );
}

export function PaginaChamada() {
  return <Moldura papeis={["direccao", "secretaria", "professor"]}>{(eu) => <Chamada eu={eu} />}</Moldura>;
}
