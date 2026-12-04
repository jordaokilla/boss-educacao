"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { BotaoTema } from "@/components/Tema";
import { Aviso, Carregar, inicioDe } from "@/components/Moldura";
import { CampoSenha } from "@/components/CampoSenha";
import { Erro } from "@/components/comum";
import { BASE_DE_TESTES } from "@/lib/config";
import { mensagem, portal } from "@/lib/api";
import { useSessao } from "@/lib/sessao";
import { supabase } from "@/lib/supabase";
import type { Educando, PortalEu } from "@/lib/tipos";

const GUARDADO = "boss-portal-educando";

/** O caminho de um ecrã do portal com o educando escolhido. */
export const ligacao = (caminho: string, educando: string) => `${caminho}?e=${educando}`;

function Navegacao({ eu, educando }: { eu: PortalEu; educando: string }) {
  const caminho = usePathname();
  const itens = [
    { href: "/portal", nome: "Início" },
    { href: "/portal/notas", nome: "Notas" },
    { href: "/portal/faltas", nome: "Faltas" },
    ...(eu.tipo === "encarregado" ? [{ href: "/portal/propinas", nome: "Propinas" }] : []),
    { href: "/portal/forum", nome: "Fórum" },
  ];
  return (
    <nav aria-label="Principal" className="container-x flex gap-1.5 overflow-x-auto pb-2.5">
      {itens.map((i) => (
        <Link key={i.href} href={ligacao(i.href, educando)} aria-current={caminho === i.href ? "page" : undefined} className={`tab ${caminho === i.href ? "tab-on" : ""}`}>
          {i.nome}
        </Link>
      ))}
    </nav>
  );
}

/** Na primeira entrada (e depois de a escola repor a senha) a pessoa escolhe a sua senha. */
function MudarSenha({ eu }: { eu: PortalEu }) {
  const { mudarPortal, sair } = useSessao();
  const [senha, setSenha] = useState("");
  const [outra, setOutra] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form
        className="card w-full max-w-sm space-y-5 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          if (senha.length < 10) return setErro("A senha tem de ter pelo menos 10 caracteres.");
          if (senha !== outra) return setErro("As duas senhas não são iguais.");
          setOcupado(true);
          const { error } = await supabase().auth.updateUser({ password: senha });
          if (error) {
            const m = error.message.toLowerCase();
            setErro(m.includes("different") || m.includes("same")
              ? "Escolha uma senha diferente da provisória."
              : m.includes("weak") || m.includes("pwned") || m.includes("password should")
                ? "Esta senha é fácil de adivinhar. Escolha outra mais longa, sem palavras ou sequências comuns."
                : mensagem(error));
            return setOcupado(false);
          }
          try {
            await portal.senhaMudada();
            mudarPortal({ ...eu, deve_mudar_senha: false });
          } catch (err) {
            setErro(mensagem(err));
            setOcupado(false);
          }
        }}
      >
        <div>
          <h1 className="h-title">Escolha a sua senha</h1>
          <p className="mt-1 text-[15px] text-muted">
            A senha da ficha de acesso é provisória. Escolha agora uma só sua, com pelo menos 10 caracteres, e não a mostre a ninguém.
          </p>
        </div>
        <div>
          <label className="field-label" htmlFor="s-nova">Senha nova</label>
          <CampoSenha id="s-nova" value={senha} onChange={setSenha} autoComplete="new-password" required />
        </div>
        <div>
          <label className="field-label" htmlFor="s-outra">Repita a senha nova</label>
          <CampoSenha id="s-outra" value={outra} onChange={setOutra} autoComplete="new-password" required />
        </div>
        <Erro texto={erro} />
        <button type="submit" className="btn btn-primary w-full" disabled={ocupado}>{ocupado ? "A guardar…" : "Guardar e continuar"}</button>
        <button type="button" className="btn btn-ghost w-full" onClick={sair}>Sair</button>
      </form>
    </div>
  );
}

/**
 * Moldura do portal do encarregado e do aluno: confere a conta, pede a senha nova na primeira entrada, mostra o
 * cabeçalho, a escolha do educando (quando há mais de um) e a navegação.
 */
export function MolduraPortal({ children }: { children: (eu: PortalEu, educando: Educando) => React.ReactNode }) {
  const { estado, sair, recarregar } = useSessao();
  const router = useRouter();
  const params = useSearchParams();
  const caminho = usePathname();
  const [guardado, setGuardado] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setGuardado(localStorage.getItem(GUARDADO)), 0);
    return () => clearTimeout(t);
  }, []);

  const semSessao = estado.fase === "sem_sessao" || estado.fase === "codigo" || estado.fase === "activar_factor";
  const equipa = estado.fase === "pronto" ? inicioDe(estado.eu) : null;
  useEffect(() => {
    if (semSessao) router.replace("/entrar?portal=1");
    else if (equipa) router.replace(equipa);
  }, [semSessao, equipa, router]);

  const eu = estado.fase === "portal" ? estado.eu : null;
  const pedido = params.get("e");
  const educando = eu?.educandos.find((x) => x.id === pedido) ?? eu?.educandos.find((x) => x.id === guardado) ?? eu?.educandos[0] ?? null;
  useEffect(() => {
    if (educando) localStorage.setItem(GUARDADO, educando.id);
  }, [educando]);

  if (estado.fase === "erro") {
    return (
      <Aviso titulo="Não foi possível abrir o portal"
        texto={/cortado|não é do portal/.test(estado.erro) ? `${estado.erro} Fale com a secretaria da escola.` : estado.erro}>
        <button type="button" className="btn btn-primary" onClick={recarregar}>Tentar de novo</button>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  if (!eu) return <Carregar />;
  if (eu.deve_mudar_senha) return <MudarSenha eu={eu} />;
  if (!educando) {
    return (
      <Aviso titulo="Sem educandos" texto="A sua conta ainda não tem educandos ligados, ou a escola cortou o acesso. Fale com a secretaria da escola.">
        <button type="button" className="btn btn-primary" onClick={recarregar}>Tentar de novo</button>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  const varios = eu.educandos.length > 1;

  return (
    <>
      {BASE_DE_TESTES && (
        <p className="bg-strong px-4 py-1 text-center text-xs font-semibold text-on-strong">Base de testes · dados de exemplo</p>
      )}
      <header className="sticky top-0 z-30 border-b border-line bg-surface print:hidden">
        <div className="container-x flex h-14 items-center justify-between gap-3">
          <Link href={ligacao("/portal", educando.id)} className="flex min-w-0 items-center gap-2.5">
            <Image src="/boss.png" alt="BOSS" width={96} height={96} className="h-8 w-8 rounded-lg" />
            <span className="min-w-0">
              <span className="block truncate font-display text-[15px] leading-tight font-bold">{educando.escola.nome}</span>
              <span className="block truncate text-xs leading-tight text-muted">{eu.nome ?? eu.login} · {eu.tipo === "aluno" ? "Aluno" : "Encarregado"}</span>
            </span>
          </Link>
          <span className="flex shrink-0 items-center gap-1">
            <BotaoTema />
            <button type="button" onClick={sair} className="btn btn-ghost btn-sm shrink-0" aria-label="Sair da conta">
              <LogOut size={15} aria-hidden />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </span>
        </div>
        {varios && (
          <div className="container-x flex gap-1.5 overflow-x-auto pb-2" role="group" aria-label="Educando">
            {eu.educandos.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={x.id === educando.id}
                onClick={() => {
                  localStorage.setItem(GUARDADO, x.id);
                  setGuardado(x.id);
                  router.replace(ligacao(caminho, x.id), { scroll: false });
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${x.id === educando.id ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"}`}
              >
                {x.nome.split(" ")[0]}
                {x.turma && <span className="font-normal opacity-80"> · {x.turma.nome}</span>}
              </button>
            ))}
          </div>
        )}
        <Navegacao eu={eu} educando={educando.id} />
      </header>
      <main className="container-x flex-1 py-5">{children(eu, educando)}</main>
    </>
  );
}
