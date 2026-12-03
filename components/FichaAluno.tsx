"use client";
import { useEffect, useState } from "react";
import { api, type DadosAluno } from "@/lib/api";
import { DOC_IDENT, plural } from "@/lib/formato";
import type { Aluno, DocIdent, EncarregadoEncontrado } from "@/lib/tipos";
import { Erro, Escolha, useAccao } from "@/components/comum";

type Enc = NonNullable<DadosAluno["encarregado"]>;

/** Procura um encarregado que já existe (um irmão já estuda cá) ou começa um novo. */
function EscolherEncarregado({ onEscolher }: { onEscolher: (e: EncarregadoEncontrado | null) => void }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<EncarregadoEncontrado[]>([]);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      if (texto.trim().length < 2) return setLista([]);
      api.encarregados(texto).then((l) => vivo && setLista(l)).catch(() => {});
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [texto]);
  return (
    <div className="space-y-1">
      <input className="field" placeholder="Nome, telefone ou email" aria-label="Procurar encarregado" value={texto} onChange={(e) => setTexto(e.target.value)} />
      {lista.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded-xl border border-line">
          {lista.map((e) => (
            <li key={e.id}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-divider" onClick={() => onEscolher(e)}>
                <span className="block font-semibold">{e.nome}</span>
                <span className="text-sm text-muted">{[e.telefone, e.email, plural(e.educandos, "educando", "educandos")].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEscolher(null)}>É um encarregado novo</button>
    </div>
  );
}

/** Ficha do aluno e do encarregado de educação: criar ou mudar. */
export function FichaAluno({ aluno, onGuardado }: { aluno: Aluno | null; onGuardado: (a: Aluno) => void }) {
  const [f, setF] = useState<DadosAluno>(() => ({
    id: aluno?.id ?? null,
    nome: aluno?.nome ?? "",
    nascimento: aluno?.nascimento ?? null,
    sexo: aluno?.sexo ?? null,
    documento_tipo: aluno?.documento_tipo ?? null,
    documento: aluno?.documento ?? "",
    naturalidade: aluno?.naturalidade ?? "",
    parentesco: aluno?.parentesco ?? "",
    observacoes: aluno?.observacoes ?? "",
  }));
  // encarregado: o que já tem (editável), um que já existe (escolhido) ou um novo
  const [enc, setEnc] = useState<Enc | null>(() => (aluno?.encarregado ? { ...aluno.encarregado } : null));
  const [procurar, setProcurar] = useState(!aluno);
  const [existente, setExistente] = useState<EncarregadoEncontrado | null>(null);
  const { ocupado, erro, fazer } = useAccao();
  const mudar = (p: Partial<DadosAluno>) => setF((x) => ({ ...x, ...p }));
  const mudarEnc = (p: Partial<Enc>) => setEnc((x) => ({ ...(x ?? {}), ...p }));

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const encarregado = existente ? { id: existente.id } : enc;
        const a = await fazer(() => api.alunoGuardar({ ...f, encarregado }));
        if (a) onGuardado(a);
      }}
    >
      <div>
        <label className="field-label" htmlFor="a-nome">Nome completo</label>
        <input id="a-nome" className="field" value={f.nome} onChange={(e) => mudar({ nome: e.target.value })} required maxLength={120} autoComplete="off" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="a-nasc">Nascimento</label>
          <input id="a-nasc" className="field" type="date" value={f.nascimento ?? ""} onChange={(e) => mudar({ nascimento: e.target.value || null })} />
        </div>
        <div>
          <p className="field-label">Sexo</p>
          <Escolha nome="Sexo" valor={f.sexo ?? null} onMudar={(v) => mudar({ sexo: v })} opcoes={[{ v: "f", nome: "F" }, { v: "m", nome: "M" }]} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="a-doct">Documento</label>
          <select id="a-doct" className="field" value={f.documento_tipo ?? ""} onChange={(e) => mudar({ documento_tipo: (e.target.value || null) as DocIdent | null })}>
            <option value="">—</option>
            {(Object.keys(DOC_IDENT) as DocIdent[]).map((d) => <option key={d} value={d}>{DOC_IDENT[d]}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="a-doc">Número</label>
          <input id="a-doc" className="field" value={f.documento ?? ""} onChange={(e) => mudar({ documento: e.target.value })} maxLength={30} />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="a-nat">Naturalidade</label>
        <input id="a-nat" className="field" value={f.naturalidade ?? ""} onChange={(e) => mudar({ naturalidade: e.target.value })} maxLength={80} placeholder="Luanda" />
      </div>

      <fieldset className="min-w-0 space-y-3 rounded-2xl border border-line p-4">
        <legend className="px-1 font-display font-bold">Encarregado de educação</legend>
        {existente ? (
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{existente.nome}</span>
              <span className="text-sm text-muted">{existente.telefone ?? existente.email}</span>
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setExistente(null); setProcurar(true); }}>Mudar</button>
          </div>
        ) : procurar ? (
          <EscolherEncarregado onEscolher={(e) => { setProcurar(false); if (e) setExistente(e); else setEnc({ nome: "", telefone: "", email: "" }); }} />
        ) : (
          <>
            <div>
              <label className="field-label" htmlFor="e-nome">Nome</label>
              <input id="e-nome" className="field" value={enc?.nome ?? ""} onChange={(e) => mudarEnc({ nome: e.target.value })} required maxLength={120} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="e-tel">Telefone</label>
                <input id="e-tel" className="field" type="tel" inputMode="tel" value={enc?.telefone ?? ""} onChange={(e) => mudarEnc({ telefone: e.target.value })} placeholder="923 000 000" />
              </div>
              <div>
                <label className="field-label" htmlFor="e-par">Parentesco</label>
                <input id="e-par" className="field" value={f.parentesco ?? ""} onChange={(e) => mudar({ parentesco: e.target.value })} placeholder="Mãe" maxLength={40} />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="e-email">Email</label>
              <input id="e-email" className="field" type="email" value={enc?.email ?? ""} onChange={(e) => mudarEnc({ email: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="e-nif">NIF</label>
                <input id="e-nif" className="field" value={enc?.nif ?? ""} onChange={(e) => mudarEnc({ nif: e.target.value })} maxLength={14} />
              </div>
              <div>
                <label className="field-label" htmlFor="e-prof">Profissão</label>
                <input id="e-prof" className="field" value={enc?.profissao ?? ""} onChange={(e) => mudarEnc({ profissao: e.target.value })} maxLength={80} />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="e-mor">Morada</label>
              <input id="e-mor" className="field" value={enc?.morada ?? ""} onChange={(e) => mudarEnc({ morada: e.target.value })} maxLength={200} />
            </div>
            {aluno && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEnc(null); setProcurar(true); }}>Trocar de encarregado</button>}
          </>
        )}
      </fieldset>

      <div>
        <label className="field-label" htmlFor="a-obs">Observações</label>
        <textarea id="a-obs" className="field min-h-20" value={f.observacoes ?? ""} onChange={(e) => mudar({ observacoes: e.target.value })} placeholder="Alergias, quem o pode vir buscar…" maxLength={500} />
      </div>
      <Erro texto={erro} />
      <button type="submit" className="btn btn-primary w-full" disabled={ocupado || !f.nome.trim() || (procurar && !existente)}>
        {ocupado ? "A guardar…" : aluno ? "Guardar" : "Criar o aluno"}
      </button>
    </form>
  );
}
