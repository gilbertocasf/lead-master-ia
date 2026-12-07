"use client";

import { useEffect, useState } from "react";

const UM_DIA = 24 * 60 * 60;
const ATENCAO = 30 * 60; // a partir de 30 min fica amarelo
const ATRASADO = 2 * 60 * 60; // a partir de 2 h fica vermelho

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** 12s → "12s"; 245s → "4min 05s"; 3725s → "1h 02min 05s"; 1 dia ou mais → "mais de 24 horas" */
export function formatarEspera(segundos: number): string {
  if (segundos >= UM_DIA) return "mais de 24 horas";
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  if (h > 0) return `${h}h ${doisDigitos(m)}min ${doisDigitos(s)}s`;
  if (m > 0) return `${m}min ${doisDigitos(s)}s`;
  return `${s}s`;
}

function corDaEspera(segundos: number) {
  if (segundos < ATENCAO) return "text-ink-muted";
  if (segundos < ATRASADO) return "text-warn";
  return "text-loss";
}

/**
 * Relógio de espera do lead novo. O servidor manda quantos segundos já se
 * passaram; daqui em diante o navegador soma o tempo decorrido desde que a
 * tela abriu (assim um relógio errado no computador não altera a conta).
 */
export function RelogioSemContato({ segundosIniciais }: { segundosIniciais: number }) {
  const [segundos, setSegundos] = useState(segundosIniciais);

  useEffect(() => {
    if (segundosIniciais >= UM_DIA) return;
    const abertoEm = Date.now();
    const id = setInterval(() => {
      const atual = segundosIniciais + Math.floor((Date.now() - abertoEm) / 1000);
      setSegundos(atual);
      if (atual >= UM_DIA) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [segundosIniciais]);

  return (
    <div
      className={`tnum flex items-center gap-1.5 text-[11px] font-semibold ${corDaEspera(segundos)}`}
      title="Tempo desde que o lead chegou, ainda sem o primeiro contato"
    >
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <span>Sem contato há {formatarEspera(segundos)}</span>
    </div>
  );
}
