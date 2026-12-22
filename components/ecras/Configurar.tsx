"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, mensagem } from "@/lib/api";
import { PLANOS_DO_BOSS } from "@/lib/config";
import { TIPO_ESCOLA } from "@/lib/formato";
import { useSessao } from "@/lib/sessao";
import { podeMudarDeCasa, precisaEscolherCasa } from "@/lib/casas";
import type { TipoEscola } from "@/lib/tipos";
import { ListaDeCasas } from "@/components/EscolherCasa";
import { Escolha } from "@/components/comum";
import { Aviso, Carregar } from "@/components/Moldura";

/** Primeira vez: o dono ou um gestor liga a escola na sua empresa (ou no estabelecimento em que está). */
export function Configurar() {
  const { estado, recarregar, sair } = useSessao();
  const router = useRouter();
  const [nome, setNome] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoEscola>("colegio");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const semSessao = estado.fase === "sem_sessao";
  const jaLigado = estado.fase === "pronto" && estado.eu.activo;
  // Com estabelecimentos, liga-se a escola de uma casa: sem casa escolhida, o ecrã do dia pergunta qual é.
  const semCasa = estado.fase === "pronto" && precisaEscolherCasa(estado.eu);
  useEffect(() => {
    if (semSessao) router.replace("/entrar");
    else if (jaLigado) router.replace("/gestao");
    else if (semCasa) router.replace("/hoje");
  }, [semSessao, jaLigado, semCasa, router]);

  if (estado.fase !== "pronto" || jaLigado || semCasa) return <Carregar />;
  const eu = estado.eu;
  if (!eu.gere_empresa) {
    return (
      <Aviso titulo={eu.ja_configurado ? "Escola desligada" : "Escola por ligar"} texto={`Só o dono ou um gestor de ${eu.empresa ?? "a empresa"} pode ligar a escola.`}>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  // O plano da empresa não deixa ligar o módulo (BOSS Factura ou Solo, subscrição terminada, limite de módulos).
  if (eu.bloqueio) {
    return (
      <Aviso titulo="O plano não inclui o BOSS Educação" texto={eu.bloqueio}>
        <a className="btn btn-primary" href={PLANOS_DO_BOSS}>Ver os planos</a>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  // Num estabelecimento, a escola leva o nome dele por omissão.
  const onde = eu.casa?.nome ?? eu.empresa;
  const valor = nome ?? onde ?? "";
  const voltar = eu.ja_configurado;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form
        className="card w-full max-w-md space-y-5 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          setOcupado(true);
          try {
            await api.activar(valor, tipo);
            await recarregar();
            router.replace("/gestao");
          } catch (err) {
            setErro(mensagem(err));
            setOcupado(false);
          }
        }}
      >
        <div className="flex items-center gap-3">
          <Image src="/boss.png" alt="BOSS" width={96} height={96} className="h-11 w-11 rounded-xl" priority unoptimized />
          <h1 className="h-title">{voltar ? "Voltar a ligar o BOSS Educação" : "Ligar o BOSS Educação"}</h1>
        </div>
        {voltar ? (
          <p className="text-[15px] text-muted">
            A escola de <strong className="text-ink">{onde}</strong> está desligada. Ao ligar, volta tudo como estava:
            turmas, alunos, propinas, notas e equipa.
          </p>
        ) : (
          <>
            <p className="text-[15px] text-muted">
              A escola fica ligada a <strong className="text-ink">{onde}</strong>: usa os produtos, os clientes e a facturação
              que a empresa já tem no BOSS. A seguir cria o ano lectivo, as disciplinas, as classes (com o preço da propina) e as
              turmas, e dá um papel a cada pessoa da equipa.
              {eu.casa && " As turmas, os alunos e as propinas ficam só deste estabelecimento."}
            </p>
            <div>
              <label className="field-label" htmlFor="c-nome">Nome da escola</label>
              <input id="c-nome" className="field" value={valor} onChange={(e) => setNome(e.target.value)} required maxLength={120} />
              <p className="hint">É o nome que aparece nos boletins e nos talões.</p>
            </div>
            <div>
              <p className="field-label">Tipo</p>
              <Escolha nome="Tipo de escola" valor={tipo} onMudar={setTipo} opcoes={(Object.keys(TIPO_ESCOLA) as TipoEscola[]).map((v) => ({ v, nome: TIPO_ESCOLA[v] }))} />
            </div>
          </>
        )}
        {erro && <p className="text-sm font-medium text-danger" role="alert">{erro}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={ocupado || !valor.trim()}>{ocupado ? "A ligar…" : voltar ? "Voltar a ligar" : "Ligar a escola"}</button>
        {podeMudarDeCasa(eu) && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Mudar de estabelecimento</summary>
            <div className="mt-2"><ListaDeCasas eu={eu} /></div>
          </details>
        )}
        <button type="button" className="btn btn-ghost w-full" onClick={sair}>Sair</button>
      </form>
    </div>
  );
}
