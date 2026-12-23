"use client";
// A ficha de acesso ao portal (encarregado ou aluno), para imprimir e entregar em mão. Leva a senha provisória, que
// não fica guardada em lado nenhum: só existe nesta ficha.
import type { AcessoDado } from "./tipos";
import { telemovelBonito } from "./formato";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function htmlDaFicha(d: AcessoDado, aluno: string): string {
  const encarregado = d.tipo === "encarregado";
  const utilizador = encarregado ? telemovelBonito(d.login) : d.login;
  return `<!doctype html><html lang="pt-AO"><head><meta charset="utf-8"><title>Ficha de acesso · ${esc(d.nome)}</title>
<style>
  @page { size: A5; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #111; margin: 0; }
  .ficha { border: 2px solid #111; border-radius: 14px; padding: 18px 20px; max-width: 520px; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  .escola { font-size: 14px; color: #444; margin: 0 0 14px; }
  .linha { margin: 8px 0; font-size: 15px; }
  .rotulo { color: #555; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; display: block; }
  .valor { font-size: 20px; font-weight: 700; font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; letter-spacing: .03em; }
  ol { padding-left: 18px; font-size: 13.5px; line-height: 1.5; margin: 14px 0 0; }
  .nota { font-size: 12px; color: #555; margin-top: 12px; }
</style></head><body><div class="ficha">
  <h1>Ficha de acesso ao portal</h1>
  <p class="escola">${esc(d.escola)} · ${encarregado ? `encarregado de ${esc(aluno)}` : "conta do aluno"}</p>
  <p class="linha"><span class="rotulo">Nome</span>${esc(d.nome)}</p>
  <p class="linha"><span class="rotulo">Endereço</span><span class="valor">edu.boss.ao</span></p>
  <p class="linha"><span class="rotulo">${encarregado ? "Telefone" : "Utilizador"}</span><span class="valor">${esc(utilizador)}</span></p>
  ${d.senha ? `<p class="linha"><span class="rotulo">Senha provisória</span><span class="valor">${esc(d.senha)}</span></p>` : ""}
  <ol>
    <li>Abra <strong>edu.boss.ao</strong> no telemóvel e toque em «Encarregado ou aluno».</li>
    <li>Escreva ${encarregado ? "o telefone" : "o utilizador"} e ${d.senha ? "a senha provisória" : "a senha que já usa"}.</li>
    ${d.senha ? "<li>Escolha uma senha só sua, com pelo menos 10 caracteres.</li>" : ""}
    <li>Pode instalar o portal no telemóvel pelo menu do navegador («Adicionar ao ecrã principal»).</li>
  </ol>
  <p class="nota">Guarde esta ficha em lugar seguro e não a mostre a ninguém. Se se esquecer da senha, peça uma nova na secretaria.</p>
</div></body></html>`;
}

/** Telemóvel ou tablet (iPhone, iPad, Android)? No computador há sempre a janela de impressão do sistema. */
function eTelemovel(): boolean {
  try {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return ios || /Android|Mobi/i.test(ua);
  } catch {
    return false;
  }
}

/**
 * No iPhone, no iPad e nas aplicações instaladas no telemóvel, `print()` dentro de uma moldura não faz nada: abre-se a ficha.
 * No computador (Windows, Mac, Linux), mesmo com a aplicação instalada, abre-se a janela de impressão e não a de
 * partilhar (a mesma correcção da Venda rápida, PR 311 do BOSS, e do BOSS Loja).
 */
function imprimeNaMoldura(): boolean {
  try {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const instalada = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    return !ios && !(instalada && eTelemovel());
  } catch {
    return true;
  }
}

export function imprimirFicha(d: AcessoDado, aluno: string): void {
  const html = htmlDaFicha(d, aluno);
  if (!imprimeNaMoldura()) {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    return;
  }
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  const limpar = () => frame.remove();
  frame.onload = () => {
    try {
      const win = frame.contentWindow;
      if (!win) throw new Error("sem janela");
      win.addEventListener("afterprint", () => setTimeout(limpar, 500));
      win.focus();
      win.print();
    } catch {
      limpar();
    }
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
  setTimeout(limpar, 5 * 60 * 1000);
}
