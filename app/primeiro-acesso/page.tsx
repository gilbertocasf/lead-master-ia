import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase-server";
import { isMockMode } from "@/lib/supabase";
import { logout } from "../login/actions";
import { PrimeiroAcessoForm } from "./PrimeiroAcessoForm";

export const metadata = { title: "Crie sua senha · Lead Master IA" };

// Tela obrigatória para quem entrou com senha provisória.
// O middleware não deixa abrir nenhuma outra página até a troca ser feita.
export default async function PrimeiroAcessoPage() {
  if (isMockMode) redirect("/");

  const sb = createSupabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.trocar_senha !== true) redirect("/");

  const nome = (user.user_metadata?.nome as string | undefined)?.split(" ")[0];

  return (
    <div className="flex min-h-screen items-center justify-center bg-base px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mb-3 flex justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-action/15 ring-1 ring-action/40">
              <CadeadoIcon />
            </div>
          </div>
          <div className="font-display text-xl font-bold tracking-tight text-ink">
            {nome ? `Bem-vindo(a), ${nome}!` : "Bem-vindo(a)!"}
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            Você entrou com uma senha provisória. Para continuar, crie a sua própria senha.
          </p>
        </div>

        <div className="rounded-2xl border border-base-border bg-base-raised p-5">
          <PrimeiroAcessoForm />
        </div>

        <p className="mt-4 text-center text-xs text-ink-faint">
          Use uma senha que só você saiba. Ela vale a partir do próximo acesso também.
        </p>
        <form action={logout} className="mt-3 text-center">
          <button
            type="submit"
            className="text-xs text-ink-faint underline-offset-2 hover:text-ink-muted hover:underline"
          >
            Sair
          </button>
        </form>
      </div>
    </div>
  );
}

function CadeadoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 text-action"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}
