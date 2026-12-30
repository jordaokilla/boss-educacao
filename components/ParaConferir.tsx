"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import { kz } from "@/lib/formato";
import type { ParaConferir } from "@/lib/tipos";
import { Erro, useAccao } from "@/components/comum";

/**
 * O que a direcção deve conferir no dia: multas perdoadas, dispensas, descontos, matrículas anuladas
 * e facturas sem internet com aviso. Fica registado quem fez e quem conferiu.
 */
export function ParaConferirCartao({ itens, podeConferir, onMudou }: { itens: ParaConferir[]; podeConferir: boolean; onMudou: (novos: ParaConferir[]) => void }) {
  const a = useAccao();
  const [aGuardar, setAGuardar] = useState<string | null>(null);
  const porVer = itens.filter((c) => !c.visto).length;
  return (
    <section className="space-y-2" aria-labelledby="fecho-conferir">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="fecho-conferir" className="font-display text-lg font-bold">Para conferir</h2>
        {itens.length > 0 && <span className="pill">{porVer > 0 ? (porVer === 1 ? "1 por ver" : `${porVer} por ver`) : "Tudo visto"}</span>}
      </div>
      {itens.length === 0 ? (
        <p className="text-sm text-muted">Nada para conferir neste dia.</p>
      ) : (
        <ul className="card divide-y divide-line px-4">
          {itens.map((c) => (
            <li key={c.id} className="py-3">
              <p className={`break-words text-[15px] ${c.visto ? "text-muted" : ""}`}>{c.mensagem}</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-sm text-muted">
                  {c.hora}{c.por ? ` · ${c.por}` : ""}{c.valor !== null ? ` · ${kz(c.valor)}` : ""}
                  {c.visto ? ` · Conferido${c.visto_por ? ` por ${c.visto_por}` : ""}` : ""}
                </p>
                {podeConferir && !c.visto && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={a.ocupado}
                    onClick={async () => {
                      setAGuardar(c.id);
                      const r = await a.fazer(() => api.conferido(c.id));
                      setAGuardar(null);
                      if (r) onMudou(r);
                    }}
                  >
                    <Check size={15} aria-hidden /> {aGuardar === c.id ? "A guardar…" : "Conferido"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Erro texto={a.erro} />
    </section>
  );
}
