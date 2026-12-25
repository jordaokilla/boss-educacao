"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, eFalhaDeRede, mensagem, portal } from "./api";
import { ouvirLigacao } from "./sem-rede/ligacao";
import { euGuardado, limparSemRede, prepararSemRede, quantasPorEnviar } from "./semRede";
import { supabase } from "./supabase";
import { facturasPorEnviar, prepararContingencia } from "./contingencia";
import { BASE_DE_TESTES } from "./config";
import { porta } from "./segundoFactor";
import type { Eu, PortalEu } from "./tipos";

/** A cópia e a fila sem internet desta pessoa e, para a direcção e a secretaria, a série de facturas deste aparelho. */
function prepararTudo(eu: Eu) {
  prepararSemRede(eu);
  void prepararContingencia(eu);
}

type Estado =
  | { fase: "a_carregar" }
  | { fase: "sem_sessao" }
  | { fase: "erro"; erro: string }
  /** A conta tem segundo factor: falta o código (aplicação autenticadora ou SMS). */
  | { fase: "codigo"; userId: string; factorId?: string; smsPhone?: string }
  /** A conta é obrigada a ter segundo factor e ainda não o activou (faz-se em app.boss.ao). */
  | { fase: "activar_factor" }
  /** semRede: a ficha é a última guardada no aparelho (a aplicação abriu sem internet). */
  | { fase: "pronto"; eu: Eu; semRede?: boolean }
  /** Conta do portal (encarregado ou aluno): não é do BOSS e não abre os ecrãs da escola. */
  | { fase: "portal"; eu: PortalEu };

interface Sessao {
  estado: Estado;
  recarregar: () => Promise<void>;
  sair: () => Promise<void>;
  /** Actualiza a conta do portal sem voltar a carregar a sessão (depois de mudar a senha). */
  mudarPortal: (eu: PortalEu) => void;
}

const Ctx = createContext<Sessao | null>(null);

export function SessaoProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ fase: "a_carregar" });

  const recarregar = useCallback(async () => {
    const { data } = await supabase().auth.getSession();
    if (!data.session) {
      // Sem internet, uma sessão expirada não se renova: abre com a última ficha guardada, se for da mesma pessoa.
      const eu = utilizadorGuardado();
      if (eu && typeof navigator !== "undefined" && !navigator.onLine) {
        prepararTudo(eu);
        return setEstado({ fase: "pronto", eu, semRede: true });
      }
      return setEstado({ fase: "sem_sessao" });
    }
    try {
      // As contas do portal estão marcadas pela escola ao criá-las (só a chave de serviço escreve app_metadata).
      if (data.session.user.app_metadata?.boss_portal === "educacao") {
        return setEstado({ fase: "portal", eu: await portal.eu() });
      }
      // A base de testes não tem o segundo factor do BOSS; em produção falha fechada.
      if (!BASE_DE_TESTES) {
        const p = await porta(data.session.user.id);
        if (p.tipo === "codigo") return setEstado({ fase: "codigo", userId: data.session.user.id, factorId: p.factorId, smsPhone: p.smsPhone });
        if (p.tipo === "activar") return setEstado({ fase: "activar_factor" });
      }
      const eu = await api.eu();
      if (eu) prepararTudo(eu);
      setEstado(eu ? { fase: "pronto", eu } : { fase: "sem_sessao" });
    } catch (err) {
      // Sem internet: a última ficha desta pessoa guardada no aparelho (só depois de ter entrado com o segundo factor).
      // Nunca para as contas do portal, que não guardam nada no aparelho.
      const portalConta = data.session.user.app_metadata?.boss_portal === "educacao";
      const guardado = !portalConta && eFalhaDeRede(err) ? euGuardado(data.session.user.id) : null;
      if (guardado) {
        prepararTudo(guardado);
        return setEstado({ fase: "pronto", eu: guardado, semRede: true });
      }
      setEstado({ fase: "erro", erro: mensagem(err) });
    }
  }, []);

  useEffect(() => {
    const primeiro = setTimeout(recarregar, 0);
    const { data } = supabase().auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_IN" || evento === "SIGNED_OUT") setTimeout(recarregar, 0);
    });
    return () => {
      clearTimeout(primeiro);
      data.subscription.unsubscribe();
    };
  }, [recarregar]);

  // Abriu sem internet: quando a ligação voltar, confirma a sessão e a ficha no servidor.
  const semRede = estado.fase === "pronto" && estado.semRede;
  useEffect(() => {
    if (!semRede) return;
    return ouvirLigacao((ligado) => { if (ligado) void recarregar(); });
  }, [semRede, recarregar]);

  const sair = useCallback(async () => {
    // As facturas emitidas sem internet não se apagam ao sair: já foram impressas e têm de chegar à AGT. Ficam neste
    // aparelho e seguem com a próxima pessoa da direcção ou da secretaria desta escola que entrar nele.
    const facturas = estado.fase === "pronto" ? await facturasPorEnviar(estado.eu) : 0;
    if (facturas > 0 && !window.confirm(`${facturas === 1 ? "1 factura emitida sem internet ainda não chegou" : `${facturas} facturas emitidas sem internet ainda não chegaram`} ao BOSS. Não se perde${facturas === 1 ? "" : "m"}: fica${facturas === 1 ? "" : "m"} neste aparelho e segue${facturas === 1 ? "" : "m"} quando alguém da direcção ou da secretaria desta escola entrar nele com internet. Sair mesmo assim?`)) return;
    const n = quantasPorEnviar();
    if (n > 0 && !window.confirm(`Há ${n === 1 ? "1 acção feita sem internet que ainda não chegou" : `${n} acções feitas sem internet que ainda não chegaram`} ao BOSS (chamadas ou notas). Se sair agora, perdem-se. Sair mesmo assim?`)) return;
    await limparSemRede();
    await supabase().auth.signOut();
    setEstado({ fase: "sem_sessao" });
  }, [estado]);

  const mudarPortal = useCallback((eu: PortalEu) => setEstado({ fase: "portal", eu }), []);

  return <Ctx.Provider value={{ estado, recarregar, sair, mudarPortal }}>{children}</Ctx.Provider>;
}

/** O utilizador da sessão guardada no aparelho (sem a validar), para abrir sem internet. */
function utilizadorGuardado(): Eu | null {
  try {
    const s = JSON.parse(localStorage.getItem("boss-educacao") ?? "null") as { user?: { id?: string; app_metadata?: { boss_portal?: string } } } | null;
    if (!s?.user?.id || s.user.app_metadata?.boss_portal) return null;
    return euGuardado(s.user.id);
  } catch {
    return null;
  }
}

export function useSessao(): Sessao {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSessao fora do SessaoProvider");
  return v;
}
