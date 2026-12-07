import { PageHeader } from "@/components/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { getCurrentProfile } from "@/lib/auth";
import { isMockMode } from "@/lib/supabase";
import { TrocarSenhaForm } from "./TrocarSenhaForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Minha conta" };

const PAPEL: Record<string, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  corretor: "Corretor",
  captador: "Captador",
};

export default async function ContaPage() {
  const perfil = isMockMode ? null : await getCurrentProfile();

  return (
    <>
      <PageHeader eyebrow="Configurações" title="Minha conta" description="Seus dados de acesso e a troca de senha." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Seus dados" />
          <dl className="space-y-3 p-5 text-sm">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Nome</dt>
              <dd className="mt-0.5 text-ink">{perfil?.nome ?? "Modo local"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">E-mail de acesso</dt>
              <dd className="mt-0.5 break-all text-ink">{perfil?.email ?? "Não informado"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Função</dt>
              <dd className="mt-0.5 text-ink">{perfil ? PAPEL[perfil.role] ?? perfil.role : "Não informado"}</dd>
            </div>
            <p className="pt-2 text-xs text-ink-faint">
              Para mudar nome, e-mail ou papel, fale com o administrador da sua imobiliária.
            </p>
          </dl>
        </Card>

        <Card>
          <CardHeader title="Trocar senha" subtitle="Se recebeu uma senha provisória, troque agora." />
          {isMockMode ? (
            <p className="p-5 text-sm text-ink-muted">Disponível somente com o banco de dados conectado.</p>
          ) : (
            <TrocarSenhaForm />
          )}
        </Card>
      </div>
    </>
  );
}
