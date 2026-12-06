import { normalizarTelefone, telefoneValido } from "@/lib/telefone";

// Botões "WhatsApp" e "Ligar" a partir do telefone do lead.
// Sem JavaScript no cliente: são links comuns (abrem o app no celular).

export function linkWhatsApp(telefone: string | null | undefined): string | null {
  const numero = normalizarTelefone(telefone ?? "");
  return telefoneValido(numero) ? `https://wa.me/${numero}` : null;
}

export function ContatoBotoes({
  telefone,
  compacto = false,
}: {
  telefone: string | null | undefined;
  compacto?: boolean;
}) {
  const numero = normalizarTelefone(telefone ?? "");
  if (!telefoneValido(numero)) return null;

  if (compacto) {
    return (
      <a
        href={`https://wa.me/${numero}`}
        target="_blank"
        rel="noopener noreferrer"
        title="Chamar no WhatsApp"
        aria-label="Chamar no WhatsApp"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-win/30 bg-win/10 text-win transition-colors hover:bg-win/20"
      >
        <WhatsAppIcon className="h-3.5 w-3.5" />
      </a>
    );
  }

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <a
        href={`https://wa.me/${numero}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg border border-win/30 bg-win/10 px-3 py-1.5 text-xs font-medium text-win transition-colors hover:bg-win/20"
      >
        <WhatsAppIcon className="h-3.5 w-3.5" />
        Chamar no WhatsApp
      </a>
      <a
        href={`tel:+${numero}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-base-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-action hover:text-action"
      >
        <PhoneIcon className="h-3.5 w-3.5" />
        Ligar
      </a>
    </div>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.5h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.42 9.42 0 0 1-1.44-5.02c0-5.2 4.24-9.43 9.44-9.43 2.52 0 4.89.98 6.67 2.77a9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.23 9.43-9.44 9.43m8.03-17.46A11.27 11.27 0 0 0 12.05.72C5.8.72.7 5.8.7 12.05c0 2 .52 3.95 1.52 5.66L.6 23.28l5.7-1.5a11.3 11.3 0 0 0 5.42 1.38h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.32-8.02" />
    </svg>
  );
}

function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}
