"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { EQUIPA_NO_BOSS, ordemNaEquipa } from "@/lib/casas";
import { NIVEL, PAPEL, TIPO_ESCOLA, TURNO, data, hora, kz, mesNome, plural } from "@/lib/formato";
import { useSessao } from "@/lib/sessao";
import type { AnoLectivo, Classe, Disciplina, Eu, Nivel, Papel, Pessoa, ProdutoBoss, TipoEscola, Turma, Turno } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BotaoTalao } from "@/components/BotaoTalao";
import { ImprimirOuEnviar } from "@/components/ImprimirOuEnviar";
import { Erro, ErroDeCarga, Escolha, useAccao, useCarga } from "@/components/comum";

// ------------------------------------------------------------------ escola

function DadosDaEscola({ eu }: { eu: Eu }) {
  const { recarregar } = useSessao();
  const e = eu.escola!;
  const [f, setF] = useState({
    nome: e.nome,
    tipo: e.tipo,
    largura_talao: e.largura_talao,
    dia_limite: String(e.dia_limite ?? 10),
    multa_percent: String(e.multa_percent ?? 0),
    peso_continua: String(e.peso_continua),
  });
  const [ok, setOk] = useState(false);
  const a = useAccao();
  const mudar = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement>) => { setOk(false); setF({ ...f, [k]: ev.target.value }); };
  const peso = Number(f.peso_continua) || 0;
  return (
    <form
      className="card max-w-xl space-y-4 p-5"
      onSubmit={async (ev) => {
        ev.preventDefault();
        const r = await a.fazer(() =>
          api.definicoesGuardar({
            nome: f.nome, tipo: f.tipo, largura_talao: f.largura_talao,
            dia_limite: Number(f.dia_limite), multa_percent: Number(f.multa_percent), peso_continua: Number(f.peso_continua),
          }),
        );
        if (r) { await recarregar(); setOk(true); }
      }}
    >
      <div><label className="field-label" htmlFor="g-nome">Nome da escola</label><input id="g-nome" className="field" value={f.nome} onChange={mudar("nome")} maxLength={120} required /></div>
      <div>
        <p className="field-label">Tipo</p>
        <Escolha nome="Tipo de escola" valor={f.tipo} onMudar={(v: TipoEscola) => { setOk(false); setF({ ...f, tipo: v }); }} opcoes={(Object.keys(TIPO_ESCOLA) as TipoEscola[]).map((v) => ({ v, nome: TIPO_ESCOLA[v] }))} />
      </div>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-display font-bold">Propinas</legend>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="field-label" htmlFor="g-dia">Pagar até ao dia</label><input id="g-dia" type="number" min={1} max={28} className="field" value={f.dia_limite} onChange={mudar("dia_limite")} required /></div>
          <div><label className="field-label" htmlFor="g-multa">Multa por atraso (%)</label><input id="g-multa" type="number" min={0} max={50} step="0.5" className="field" value={f.multa_percent} onChange={mudar("multa_percent")} required /></div>
        </div>
        <p className="hint">
          Exemplo: com o dia {f.dia_limite || "10"} e {f.multa_percent || "0"}% de multa, a propina de Março de 25 000 Kz paga a partir de dia {Number(f.dia_limite || 10) + 1} de Março custa{" "}
          {kz(25000 * (1 + (Number(f.multa_percent) || 0) / 100))}. Com 0%, não há multa.
        </p>
      </fieldset>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-display font-bold">Notas</legend>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="field-label" htmlFor="g-peso">Peso da contínua (%)</label><input id="g-peso" type="number" min={0} max={100} className="field" value={f.peso_continua} onChange={mudar("peso_continua")} required /></div>
          <div><p className="field-label">Peso da prova</p><p className="field flex items-center text-muted">{100 - peso}%</p></div>
        </div>
        <p className="hint">Exemplo: contínua 12 e prova 8 dá média {(Math.round((12 * peso + 8 * (100 - peso)) / 10) / 10).toString().replace(".", ",")}.</p>
      </fieldset>
      <div>
        <p className="field-label">Talão</p>
        <Escolha nome="Largura do talão" valor={String(f.largura_talao) as "58" | "80"} onMudar={(v) => { setOk(false); setF({ ...f, largura_talao: Number(v) as 58 | 80 }); }} opcoes={[{ v: "80", nome: "80 mm" }, { v: "58", nome: "58 mm" }]} />
      </div>
      <Erro texto={a.erro} />
      {ok && <p className="text-sm font-semibold text-success" role="status">Guardado.</p>}
      <button type="submit" className="btn btn-primary" disabled={a.ocupado}>Guardar</button>
    </form>
  );
}

function ReporDemonstracao() {
  const { recarregar } = useSessao();
  const [feito, setFeito] = useState(false);
  const a = useAccao();
  return (
    <div className="card max-w-xl space-y-3 p-5">
      <p className="font-semibold">Demonstração</p>
      <p className="text-sm text-muted">
        Volta a pôr a escola de exemplo: turmas, alunos, propinas pagas e em atraso, chamadas e notas do trimestre.
        Repõe-se sozinha de 30 em 30 minutos quando ninguém está a mexer.
      </p>
      <Erro texto={a.erro} />
      {feito && <p className="text-sm font-semibold text-success" role="status">Demonstração reposta.</p>}
      <button type="button" className="btn btn-ghost" disabled={a.ocupado}
        onClick={async () => { setFeito(false); if (await a.fazer(() => api.demoRepor())) { await recarregar(); setFeito(true); } }}>
        {a.ocupado ? "A repor…" : "Repor a demonstração"}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ ano lectivo e trimestres

function FormAno({ ano, onFeito }: { ano: AnoLectivo | null; onFeito: (l: AnoLectivo[]) => void }) {
  const y = new Date().getFullYear();
  const [f, setF] = useState(() => ({
    nome: ano?.nome ?? `${y}/${y + 1}`,
    inicio: ano?.inicio ?? `${y}-09-01`,
    fim: ano?.fim ?? `${y + 1}-07-15`,
    actual: ano?.actual ?? true,
    trimestres: [1, 2, 3].map((n) => {
      const t = ano?.trimestres.find((x) => x.numero === n);
      return { numero: n, inicio: t?.inicio ?? "", fim: t?.fim ?? "" };
    }),
  }));
  const a = useAccao();
  const tri = (i: number, k: "inicio" | "fim", v: string) => setF({ ...f, trimestres: f.trimestres.map((t, j) => (j === i ? { ...t, [k]: v } : t)) });
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await a.fazer(() => api.anoGuardar({ id: ano?.id, ...f, trimestres: f.trimestres.filter((t) => t.inicio && t.fim) })); if (r) onFeito(r); }}>
      <div><label className="field-label" htmlFor="y-nome">Ano lectivo</label><input id="y-nome" className="field" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="2026/2027" pattern="\d{4}/\d{4}" required /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="field-label" htmlFor="y-ini">Começa</label><input id="y-ini" type="date" className="field" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} required /></div>
        <div><label className="field-label" htmlFor="y-fim">Acaba</label><input id="y-fim" type="date" className="field" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} required /></div>
      </div>
      {f.trimestres.map((t, i) => (
        <div key={t.numero} className="grid grid-cols-2 gap-2">
          <div><label className="field-label" htmlFor={`t${i}-i`}>{t.numero}.º trimestre: início</label><input id={`t${i}-i`} type="date" className="field" value={t.inicio} onChange={(e) => tri(i, "inicio", e.target.value)} /></div>
          <div><label className="field-label" htmlFor={`t${i}-f`}>Fim</label><input id={`t${i}-f`} type="date" className="field" value={t.fim} onChange={(e) => tri(i, "fim", e.target.value)} /></div>
        </div>
      ))}
      <p className="hint">As propinas cobram-se em cada mês do ano lectivo, do mês em que começa ao mês em que acaba.</p>
      <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.actual} onChange={(e) => setF({ ...f, actual: e.target.checked })} />É o ano lectivo actual</label>
      <Erro texto={a.erro} />
      <button type="submit" className="btn btn-primary w-full" disabled={a.ocupado}>Guardar</button>
    </form>
  );
}

function EstadoDoTrimestre({ id, onMudou }: { id: string; onMudou: () => void }) {
  const { dados: e, erro, recarregar, setDados } = useCarga(() => api.trimestreEstado(id), [id]);
  const [motivo, setMotivo] = useState("");
  const a = useAccao();
  if (erro && !e) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!e) return <Carregar />;
  const faltam = e.por_lancar.reduce((s, p) => s + p.faltam, 0);
  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">De {data(e.inicio, true)} a {data(e.fim, true)}.</p>
      {e.fechado ? (
        <>
          <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-semibold text-success">
            Fechado{e.fechado_por && ` por ${e.fechado_por}`}{e.fechado_em && ` a ${data(e.fechado_em, true)} às ${hora(e.fechado_em)}`}. As notas e as chamadas já não mudam e o boletim deixa de ser provisório.
          </p>
          <form className="space-y-2" onSubmit={async (ev) => { ev.preventDefault(); const r = await a.fazer(() => api.trimestreReabrir(id, motivo)); if (r) { setDados(r); onMudou(); } }}>
            <label className="field-label" htmlFor="r-mot">Reabrir (fica registado o motivo)</label>
            <input id="r-mot" className="field" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} placeholder="Correcção da nota de um aluno" minLength={3} maxLength={300} required />
            <Erro texto={a.erro} />
            <button type="submit" className="btn btn-ghost w-full" disabled={a.ocupado || motivo.trim().length < 3}>Reabrir o trimestre</button>
          </form>
        </>
      ) : (
        <>
          {e.reaberto_motivo && <p className="text-sm text-muted">Foi reaberto: {e.reaberto_motivo}</p>}
          {e.por_lancar.length === 0 ? (
            <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-semibold text-success">Todas as notas estão lançadas.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Pautas por lançar ({plural(faltam, "nota", "notas")}):</p>
              <ul className="divide-y divide-line rounded-2xl border border-line text-[15px]">
                {e.por_lancar.map((p) => (
                  <li key={`${p.turma_id}${p.disciplina_id}`} className="flex justify-between gap-3 px-3 py-2">
                    <span className="min-w-0"><span className="font-semibold">{p.turma}</span> · {p.disciplina}<span className="block text-sm text-muted">{p.professor ?? "Sem professor"}</span></span>
                    <span className="shrink-0 text-sm text-danger tabular-nums">faltam {p.faltam}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Erro texto={a.erro} />
          <button
            type="button"
            className="btn btn-strong w-full"
            disabled={a.ocupado}
            onClick={async () => { const r = await a.fazer(() => api.trimestreFechar(id, e.por_lancar.length > 0)); if (r) { setDados(r); onMudou(); } }}
          >
            {e.por_lancar.length > 0 ? "Fechar mesmo assim" : "Fechar o trimestre"}
          </button>
          <p className="hint">Ao fechar, as notas e as chamadas do trimestre ficam fixas e o boletim deixa de dizer «provisório».</p>
        </>
      )}
    </div>
  );
}

function Anos() {
  const { dados, erro, recarregar, setDados } = useCarga(() => api.anos(), []);
  const { recarregar: recarregarSessao } = useSessao();
  const [editar, setEditar] = useState<AnoLectivo | null | "novo">(null);
  const [tri, setTri] = useState<{ id: string; numero: number } | null>(null);
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  return (
    <div className="max-w-2xl space-y-3">
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditar("novo")}><Plus size={15} aria-hidden />Novo ano lectivo</button>
      {dados.length === 0 && <p className="text-sm text-muted">Crie o ano lectivo com as datas dos três trimestres. É o primeiro passo.</p>}
      {dados.map((y) => (
        <div key={y.id} className="card space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="font-display text-lg font-bold">{y.nome}</span>
              {y.actual && <span className="pill ml-2 bg-success-soft text-success">Actual</span>}
              <span className="block text-sm text-muted">{data(y.inicio, true)} a {data(y.fim, true)}</span>
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditar(y)}>Editar</button>
          </div>
          {y.trimestres.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-3">
              {y.trimestres.map((t) => (
                <li key={t.id}>
                  <button type="button" className="w-full rounded-xl border border-line px-3 py-2 text-left hover:bg-divider" onClick={() => setTri({ id: t.id, numero: t.numero })}>
                    <span className="block font-semibold">{t.numero}.º trimestre</span>
                    <span className="block text-sm text-muted">{data(t.inicio)} a {data(t.fim)} · {t.fechado ? "fechado" : "aberto"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <Folha aberta={editar !== null} titulo={editar === "novo" ? "Novo ano lectivo" : "Ano lectivo"} onFechar={() => setEditar(null)}>
        {editar !== null && <FormAno ano={editar === "novo" ? null : editar} onFeito={(l) => { setDados(l); setEditar(null); void recarregarSessao(); }} />}
      </Folha>
      <Folha aberta={!!tri} titulo={`${tri?.numero ?? ""}.º trimestre`} onFechar={() => setTri(null)}>
        {tri && <EstadoDoTrimestre id={tri.id} onMudou={recarregar} />}
      </Folha>
    </div>
  );
}

// ------------------------------------------------------------------ disciplinas e classes

function FormDisciplina({ d, onFeito }: { d: Disciplina | null; onFeito: (l: Disciplina[]) => void }) {
  const [f, setF] = useState({ nome: d?.nome ?? "", sigla: d?.sigla ?? "", activo: d?.activo ?? true });
  const a = useAccao();
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await a.fazer(() => api.disciplinaGuardar({ id: d?.id, ...f, sigla: f.sigla || null })); if (r) onFeito(r); }}>
      <div><label className="field-label" htmlFor="d-nome">Disciplina</label><input id="d-nome" className="field" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Língua Portuguesa" maxLength={80} required /></div>
      <div><label className="field-label" htmlFor="d-sigla">Sigla</label><input id="d-sigla" className="field" value={f.sigla} onChange={(e) => setF({ ...f, sigla: e.target.value })} placeholder="LP" maxLength={8} /></div>
      <p className="hint">A sigla aparece nas colunas da pauta da turma.</p>
      {d && <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Em uso</label>}
      <Erro texto={a.erro} />
      <button type="submit" className="btn btn-primary w-full" disabled={a.ocupado}>Guardar</button>
    </form>
  );
}

function Disciplinas() {
  const { dados, erro, recarregar, setDados } = useCarga(() => api.disciplinas(), []);
  const [editar, setEditar] = useState<Disciplina | null | "nova">(null);
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  return (
    <div className="max-w-2xl space-y-3">
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditar("nova")}><Plus size={15} aria-hidden />Nova disciplina</button>
      {dados.length === 0 ? <p className="text-sm text-muted">Ainda não há disciplinas.</p> : (
        <ul className="card divide-y divide-line px-4">
          {dados.map((d) => (
            <li key={d.id}>
              <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-left" onClick={() => setEditar(d)}>
                <span className={`font-semibold ${d.activo ? "" : "text-muted line-through"}`}>{d.nome}</span>
                <span className="text-sm text-muted">{d.sigla}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Folha aberta={editar !== null} titulo={editar === "nova" ? "Nova disciplina" : "Disciplina"} onFechar={() => setEditar(null)}>
        {editar !== null && <FormDisciplina d={editar === "nova" ? null : editar} onFeito={(l) => { setDados(l); setEditar(null); }} />}
      </Folha>
    </div>
  );
}

function EscolherProduto({ id, rotulo, produtos, onMudar }: { id: string | null; rotulo: string; produtos: ProdutoBoss[]; onMudar: (id: string | null) => void }) {
  return (
    <div>
      <label className="field-label" htmlFor={`p-${rotulo}`}>{rotulo}</label>
      <select id={`p-${rotulo}`} className="field" value={id ?? ""} onChange={(e) => onMudar(e.target.value || null)}>
        <option value="">Não se cobra</option>
        {produtos.map((p) => <option key={p.product_id} value={p.product_id}>{p.nome} · {kz(p.preco)}{p.sem_motivo ? " (sem motivo de isenção)" : ""}</option>)}
      </select>
    </div>
  );
}

function FormClasse({ c, disciplinas, produtos, onFeito }: { c: Classe | null; disciplinas: Disciplina[]; produtos: ProdutoBoss[]; onFeito: (l: Classe[]) => void }) {
  const [f, setF] = useState({ nome: c?.nome ?? "", nivel: c?.nivel ?? ("primario" as Nivel), activo: c?.activo ?? true, disciplinas: c?.disciplinas.map((d) => d.id) ?? [] });
  const [propina, setPropina] = useState<string | null>(c?.propina_product_id ?? null);
  const [matricula, setMatricula] = useState<string | null>(c?.matricula_product_id ?? null);
  const a = useAccao();
  const sem = produtos.filter((p) => p.sem_motivo && (p.product_id === propina || p.product_id === matricula));
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await a.fazer(async () => {
          const l = await api.classeGuardar({ id: c?.id, ...f });
          const id = c?.id ?? l.find((x) => x.nome.toLowerCase() === f.nome.trim().toLowerCase())?.id;
          return id ? api.classePrecos(id, propina, matricula) : l;
        });
        if (r) onFeito(r);
      }}
    >
      <div><label className="field-label" htmlFor="c-nome">Classe</label><input id="c-nome" className="field" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="1.ª classe" maxLength={60} required /></div>
      <div>
        <label className="field-label" htmlFor="c-nivel">Nível</label>
        <select id="c-nivel" className="field" value={f.nivel} onChange={(e) => setF({ ...f, nivel: e.target.value as Nivel })}>
          {(Object.keys(NIVEL) as Nivel[]).map((n) => <option key={n} value={n}>{NIVEL[n]}</option>)}
        </select>
      </div>
      <fieldset className="min-w-0 space-y-2">
        <legend className="field-label">Disciplinas desta classe</legend>
        {disciplinas.filter((d) => d.activo).length === 0 ? <p className="text-sm text-muted">Crie primeiro as disciplinas.</p> : (
          <div className="grid grid-cols-2 gap-2">
            {disciplinas.filter((d) => d.activo).map((d) => (
              <label key={d.id} className="flex items-center gap-2 text-[15px]">
                <input type="checkbox" className="h-5 w-5" checked={f.disciplinas.includes(d.id)}
                  onChange={(e) => setF({ ...f, disciplinas: e.target.checked ? [...f.disciplinas, d.id] : f.disciplinas.filter((x) => x !== d.id) })} />
                {d.nome}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <EscolherProduto rotulo="Propina mensal" id={propina} produtos={produtos} onMudar={setPropina} />
      <EscolherProduto rotulo="Taxa de matrícula" id={matricula} produtos={produtos} onMudar={setMatricula} />
      <p className="hint">Os preços são produtos do BOSS (Facturação › Produtos), com o IVA ou o motivo de isenção que lá tiverem.</p>
      {sem.length > 0 && <p className="text-sm font-medium text-danger">«{sem[0].nome}» não tem IVA nem motivo de isenção: escolha o motivo no BOSS antes de receber.</p>}
      {c && <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Em uso</label>}
      <Erro texto={a.erro} />
      <button type="submit" className="btn btn-primary w-full" disabled={a.ocupado}>Guardar</button>
    </form>
  );
}

function Classes() {
  const { dados, erro, recarregar, setDados } = useCarga(() => api.classes(), []);
  const disc = useCarga(() => api.disciplinas(), []);
  const prod = useCarga(() => api.produtos(), []);
  const [editar, setEditar] = useState<Classe | null | "nova">(null);
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados || !disc.dados || !prod.dados) return <Carregar />;
  const preco = (id: string | null) => (id ? prod.dados!.find((p) => p.product_id === id)?.preco : null);
  return (
    <div className="max-w-2xl space-y-3">
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditar("nova")}><Plus size={15} aria-hidden />Nova classe</button>
      {dados.length === 0 ? <p className="text-sm text-muted">Ainda não há classes.</p> : (
        <ul className="card divide-y divide-line px-4">
          {dados.map((c) => (
            <li key={c.id}>
              <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-left" onClick={() => setEditar(c)}>
                <span className="min-w-0">
                  <span className={`block font-semibold ${c.activo ? "" : "text-muted line-through"}`}>{c.nome}</span>
                  <span className="block truncate text-sm text-muted">{NIVEL[c.nivel]} · {plural(c.disciplinas.length, "disciplina", "disciplinas")}</span>
                </span>
                <span className="shrink-0 text-right text-sm">
                  {preco(c.propina_product_id) != null ? <span className="block tabular-nums">{kz(preco(c.propina_product_id))}/mês</span> : <span className="block text-danger">Sem propina</span>}
                  {preco(c.matricula_product_id) != null && <span className="block text-muted tabular-nums">matrícula {kz(preco(c.matricula_product_id))}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Folha aberta={editar !== null} titulo={editar === "nova" ? "Nova classe" : "Classe"} onFechar={() => setEditar(null)}>
        {editar !== null && <FormClasse c={editar === "nova" ? null : editar} disciplinas={disc.dados} produtos={prod.dados} onFeito={(l) => { setDados(l); setEditar(null); }} />}
      </Folha>
    </div>
  );
}

// ------------------------------------------------------------------ turmas

function FormTurma({ t, classes, professores, onFeito }: { t: Turma | null; classes: Classe[]; professores: Pessoa[]; onFeito: (l: Turma[]) => void }) {
  const [f, setF] = useState({
    classe_id: t?.classe_id ?? classes[0]?.id ?? "",
    nome: t?.nome ?? "A",
    turno: t?.turno ?? ("manha" as Turno),
    sala: t?.sala ?? "",
    capacidade: String(t?.capacidade ?? 30),
    director_id: t?.director_id ?? "",
    activo: t?.activo ?? true,
  });
  const a = useAccao();
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await a.fazer(() => api.turmaGuardar({ id: t?.id, ...f, sala: f.sala || null, capacidade: Number(f.capacidade), director_id: f.director_id || null })); if (r) onFeito(r); }}>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <div>
          <label className="field-label" htmlFor="t-classe">Classe</label>
          <select id="t-classe" className="field" value={f.classe_id} onChange={(e) => setF({ ...f, classe_id: e.target.value })} required>
            {classes.filter((c) => c.activo || c.id === f.classe_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div><label className="field-label" htmlFor="t-nome">Turma</label><input id="t-nome" className="field" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="A" maxLength={20} required /></div>
      </div>
      <div><p className="field-label">Turno</p><Escolha nome="Turno" valor={f.turno} onMudar={(v: Turno) => setF({ ...f, turno: v })} opcoes={(Object.keys(TURNO) as Turno[]).map((v) => ({ v, nome: TURNO[v] }))} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="field-label" htmlFor="t-sala">Sala</label><input id="t-sala" className="field" value={f.sala} onChange={(e) => setF({ ...f, sala: e.target.value })} maxLength={20} /></div>
        <div><label className="field-label" htmlFor="t-cap">Lugares</label><input id="t-cap" type="number" min={1} max={200} className="field" value={f.capacidade} onChange={(e) => setF({ ...f, capacidade: e.target.value })} required /></div>
      </div>
      <div>
        <label className="field-label" htmlFor="t-dir">Director(a) de turma</label>
        <select id="t-dir" className="field" value={f.director_id} onChange={(e) => setF({ ...f, director_id: e.target.value })}>
          <option value="">—</option>
          {professores.map((p) => <option key={p.user_id} value={p.user_id}>{p.nome}</option>)}
        </select>
        <p className="hint">Vê a pauta da turma, abre os boletins e justifica as faltas dos seus alunos.</p>
      </div>
      {t && <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Em funcionamento</label>}
      <Erro texto={a.erro} />
      <button type="submit" className="btn btn-primary w-full" disabled={a.ocupado || !f.classe_id}>Guardar</button>
    </form>
  );
}

function ProfessoresDaTurma({ turma, professores, onMudou }: { turma: Turma; professores: Pessoa[]; onMudou: (t: Turma) => void }) {
  const a = useAccao();
  if (turma.professores.length === 0) return <p className="text-sm text-muted">A classe desta turma ainda não tem disciplinas.</p>;
  return (
    <div className="space-y-2">
      <Erro texto={a.erro} />
      {turma.professores.map((p) => (
        <div key={p.disciplina_id} className="grid grid-cols-[1fr_12rem] items-center gap-2">
          <span className="truncate text-[15px] font-semibold">{p.disciplina}</span>
          <select className="field" aria-label={`Professor de ${p.disciplina}`} value={p.professor_id ?? ""} disabled={a.ocupado}
            onChange={async (e) => { const r = await a.fazer(() => api.turmaProfessor(turma.id, p.disciplina_id, e.target.value || null)); if (r) onMudou(r); }}>
            <option value="">Sem professor</option>
            {professores.map((x) => <option key={x.user_id} value={x.user_id}>{x.nome}</option>)}
          </select>
        </div>
      ))}
    </div>
  );
}

function Turmas({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar, setDados } = useCarga(() => api.turmas(), []);
  const classes = useCarga(() => api.classes(), []);
  const profs = useCarga(() => api.professores(), []);
  const [editar, setEditar] = useState<Turma | null | "nova">(null);
  const [profsDe, setProfsDe] = useState<Turma | null>(null);
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados || !classes.dados || !profs.dados) return <Carregar />;
  if (!eu.ano) return <p className="text-sm text-muted">Crie primeiro o ano lectivo (separador «Ano lectivo»).</p>;
  return (
    <div className="max-w-2xl space-y-3">
      <button type="button" className="btn btn-primary btn-sm" disabled={classes.dados.length === 0} onClick={() => setEditar("nova")}><Plus size={15} aria-hidden />Nova turma</button>
      {classes.dados.length === 0 && <p className="text-sm text-muted">Crie primeiro as classes.</p>}
      <ul className="space-y-2">
        {dados.map((t) => {
          const sem = t.professores.filter((p) => !p.professor_id).length;
          return (
            <li key={t.id} className="card flex flex-wrap items-center justify-between gap-3 p-3.5">
              <span className="min-w-0">
                <span className={`block font-semibold ${t.activo ? "" : "text-muted line-through"}`}>{t.designacao}</span>
                <span className="block truncate text-sm text-muted">
                  {TURNO[t.turno]} · {t.alunos}/{t.capacidade} · {t.director ? `director(a): ${t.director}` : "sem director(a)"}
                  {sem > 0 && <span className="text-danger"> · {plural(sem, "disciplina sem professor", "disciplinas sem professor")}</span>}
                </span>
              </span>
              <span className="flex gap-2">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProfsDe(t)}>Professores</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditar(t)}>Editar</button>
              </span>
            </li>
          );
        })}
      </ul>
      <Folha aberta={editar !== null} titulo={editar === "nova" ? `Nova turma · ${eu.ano.nome}` : "Turma"} onFechar={() => setEditar(null)}>
        {editar !== null && <FormTurma t={editar === "nova" ? null : editar} classes={classes.dados} professores={profs.dados} onFeito={(l) => { setDados(l); setEditar(null); }} />}
      </Folha>
      <Folha aberta={!!profsDe} titulo={`Professores · ${profsDe?.designacao ?? ""}`} onFechar={() => setProfsDe(null)}>
        {profsDe && (
          <ProfessoresDaTurma
            turma={dados.find((x) => x.id === profsDe.id) ?? profsDe}
            professores={profs.dados}
            onMudou={(t) => setDados(dados.map((x) => (x.id === t.id ? t : x)))}
          />
        )}
      </Folha>
    </div>
  );
}

// ------------------------------------------------------------------ bolsas

function Bolsas({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar } = useCarga(() => api.bolsas(), []);
  const [feita, setFeita] = useState<{ id: string; numero: string; total: number } | null>(null);
  const a = useAccao();
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  return (
    <div className="max-w-2xl space-y-3">
      <p className="text-sm text-muted">
        Empresas que pagam as propinas de alunos. Põe-se o aluno numa bolsa na ficha dele (Matrícula › Pôr numa bolsa).
        Cada mês factura-se à empresa, numa Factura a crédito com vencimento a 30 dias, uma linha por aluno e mês.
      </p>
      {feita && (
        <div className="card space-y-2 border-success p-4">
          <p className="font-semibold text-success">Factura {feita.numero} emitida · {kz(feita.total)}</p>
          <ImprimirOuEnviar
            key={feita.id}
            esquema="educacao"
            chave={feita.id}
            imprimir={(classe) => <BotaoTalao factura={feita.id} largura={eu.escola?.largura_talao ?? 80} className={classe} texto="Imprimir" />}
          />
        </div>
      )}
      <Erro texto={a.erro} />
      {dados.length === 0 ? <p className="text-sm text-muted">Ainda não há alunos com bolsa.</p> : (
        <ul className="space-y-2">
          {dados.map((b) => (
            <li key={b.cliente_id} className="card flex flex-wrap items-center justify-between gap-3 p-3.5">
              <span className="min-w-0">
                <span className="block font-semibold">{b.nome}</span>
                <span className="block text-sm text-muted">
                  {b.nif && `NIF ${b.nif} · `}{plural(b.alunos, "aluno", "alunos")}
                  {b.por_facturar > 0 && ` · por facturar: ${b.meses.map((m) => mesNome(`${m}-01`).split(" ")[0]).join(", ")}`}
                </span>
              </span>
              {b.por_facturar > 0 ? (
                <button type="button" className="btn btn-primary btn-sm" disabled={a.ocupado}
                  onClick={async () => { const r = await a.fazer(() => api.bolsaFacturar(b.cliente_id)); if (r) { setFeita({ id: r.id, numero: r.numero, total: r.total }); recarregar(); } }}>
                  Facturar {kz(b.valor)}
                </button>
              ) : <span className="text-sm text-muted">Em dia</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ equipa

function Equipa({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar, setDados } = useCarga(() => api.equipa(), []);
  const a = useAccao();
  if (erro && !dados) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
  if (!dados) return <Carregar />;
  const lista = [...dados].sort((x, y) => ordemNaEquipa(x, eu.casa ?? null) - ordemNaEquipa(y, eu.casa ?? null));
  return (
    <div className="max-w-2xl space-y-3">
      <p className="text-sm text-muted">
        Dê um papel a cada pessoa. A secretaria matricula, recebe as propinas e fecha o dia; o professor faz a chamada e lança as notas das suas turmas, sem ver dinheiro.
        As contas das pessoas criam-se no BOSS{eu.casa && <>, e põem-se em cada estabelecimento em <a className="underline" href={EQUIPA_NO_BOSS}>Configurações › Estabelecimentos</a></>}.
      </p>
      <Erro texto={a.erro} />
      <ul className="card divide-y divide-line px-4">
        {lista.map((p) => (
          <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="min-w-0"><span className="block truncate font-semibold">{p.nome ?? p.email}</span><span className="block truncate text-sm text-muted">{p.email}</span></span>
            {p.gere_empresa ? <span className="pill">Direcção (gere a empresa)</span> : (
              <select className="field w-auto min-w-40" aria-label={`Papel de ${p.nome ?? p.email}`} value={p.papel ?? ""} disabled={a.ocupado}
                onChange={async (e) => { const r = await a.fazer(() => api.equipaDefinir(p.user_id, (e.target.value || null) as Papel | null)); if (r) setDados(r); }}>
                <option value="">Sem acesso</option>
                {(Object.keys(PAPEL) as Papel[]).map((k) => <option key={k} value={k}>{PAPEL[k]}</option>)}
              </select>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const ABAS = { escola: "Escola", ano: "Ano lectivo", disciplinas: "Disciplinas", classes: "Classes e preços", turmas: "Turmas", bolsas: "Bolsas", equipa: "Equipa" } as const;
type Aba = keyof typeof ABAS;

function Gestao({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const router = useRouter();
  const padrao: Aba = eu.ano ? "turmas" : "ano";
  const aba = ((params.get("aba") as Aba) in ABAS ? params.get("aba") : padrao) as Aba;
  return (
    <div className="space-y-4">
      <h1 className="h-title">Gestão</h1>
      <div className="flex gap-1.5 overflow-x-auto" role="tablist">
        {(Object.keys(ABAS) as Aba[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={aba === k} className={`tab shrink-0 ${aba === k ? "tab-on" : ""}`} onClick={() => router.replace(`/gestao?aba=${k}`)}>{ABAS[k]}</button>
        ))}
      </div>
      {aba === "escola" && (
        <div className="space-y-4">
          {eu.demonstracao && <ReporDemonstracao />}
          <DadosDaEscola key={eu.escola?.id} eu={eu} />
        </div>
      )}
      {aba === "ano" && <Anos />}
      {aba === "disciplinas" && <Disciplinas />}
      {aba === "classes" && <Classes />}
      {aba === "turmas" && <Turmas eu={eu} />}
      {aba === "bolsas" && <Bolsas eu={eu} />}
      {aba === "equipa" && <Equipa eu={eu} />}
    </div>
  );
}

export function PaginaGestao() {
  return <Moldura papeis={["direccao"]}>{(eu) => <Gestao eu={eu} />}</Moldura>;
}
