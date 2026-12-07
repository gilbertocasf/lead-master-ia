import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { NovoAcessoModal } from "@/components/acessos/NovoAcessoModal";
import { AcoesAcesso } from "@/components/acessos/AcoesAcesso";
import { PAPEL_ROTULO } from "@/components/acessos/comum";
import { fetchUsuarioAtual } from "@/lib/supabase-queries";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
import { isMockMode } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acessos" };

function quando(iso: string | null | undefined): string {
  if (!iso) return "Nunca entrou";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

export default async function AcessosPage() {
  if (isMockMode) {
    return (
      <>
        <PageHeader eyebrow="Administração" title="Acessos da equipe" />
        <Card className="px-5 py-6 text-sm text-ink-muted">
          Disponível somente com o banco de dados conectado.
        </Card>
      </>
    );
  }

  const usuario = await fetchUsuarioAtual();
  if (!usuario || usuario.role !== "admin") notFound();

  const admin = createSupabaseAdmin();
  const imob = usuario.imobiliariaId;

  const [usuariosRes, equipesRes, corretoresRes, authRes] = await Promise.all([
    admin
      .from("usuarios")
      .select("id, auth_user_id, nome, email, role, ativo, equipe_id, created_at")
      .eq("imobiliaria_id", imob)
      .order("ativo", { ascending: false })
      .order("nome", { ascending: true }),
    admin
      .from("equipes")
      .select("id, nome")
      .eq("imobiliaria_id", imob)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    admin
      .from("corretores")
      .select("id, nome, equipe_id, usuario_id, ativo")
      .eq("imobiliaria_id", imob)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);

  const equipes = (equipesRes.data ?? []).map((e) => ({ id: String(e.id), nome: String(e.nome) }));
  const nomeEquipe = new Map(equipes.map((e) => [e.id, e.nome]));
  const corretores = corretoresRes.data ?? [];
  const ultimoAcesso = new Map(
    (authRes.data?.users ?? []).map((u) => [u.id, u.last_sign_in_at ?? null])
  );

  const acessos = (usuariosRes.data ?? []).map((u) => {
    const corretor = corretores.find((c) => String(c.usuario_id ?? "") === String(u.id));
    const equipeId =
      u.role === "corretor"
        ? corretor
          ? String(corretor.equipe_id)
          : null
        : u.equipe_id
          ? String(u.equipe_id)
          : null;
    return {
      id: String(u.id),
      nome: String(u.nome ?? ""),
      email: String(u.email ?? ""),
      role: String(u.role),
      ativo: Boolean(u.ativo),
      equipeId: u.role === "gestor" && u.equipe_id ? String(u.equipe_id) : null,
      equipeNome: equipeId ? nomeEquipe.get(equipeId) ?? "Equipe inativa" : null,
      semVinculo: u.role === "corretor" && !corretor,
      gestorSemEquipe: u.role === "gestor" && !u.equipe_id,
      ultimoAcesso: ultimoAcesso.get(String(u.auth_user_id)) ?? null,
    };
  });

  const corretoresSemAcesso = corretores
    .filter((c) => !c.usuario_id)
    .map((c) => ({
      id: String(c.id),
      nome: String(c.nome),
      equipeNome: nomeEquipe.get(String(c.equipe_id)) ?? "Sem equipe",
    }));

  const ativos = acessos.filter((a) => a.ativo).length;

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Acessos da equipe"
        description="Crie o login de gestores, corretores e captadores, troque a senha de quem esqueceu e desative quem saiu da imobiliária."
        action={<NovoAcessoModal equipes={equipes} corretoresSemAcesso={corretoresSemAcesso} />}
      />

      {corretoresSemAcesso.length > 0 && (
        <div className="mb-6 rounded-2xl border border-warn/30 bg-warn/10 px-5 py-4 text-sm">
          <p className="font-semibold text-warn">
            {corretoresSemAcesso.length}{" "}
            {corretoresSemAcesso.length === 1 ? "corretor ainda não tem login" : "corretores ainda não têm login"}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Eles recebem leads, mas não conseguem ver nem atender pelo sistema. Clique em &quot;Novo acesso&quot;,
            escolha a função Corretor e selecione o nome.
          </p>
        </div>
      )}

      <Card>
        <CardHeader
          title="Pessoas com acesso"
          subtitle={`${ativos} ${ativos === 1 ? "acesso ativo" : "acessos ativos"} de ${acessos.length}`}
        />
        {acessos.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-ink-faint">Nenhum acesso cadastrado.</div>
        ) : (
          <ul className="divide-y divide-base-border">
            {acessos.map((a) => (
              <li
                key={a.id}
                className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  a.ativo ? "" : "opacity-60"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{a.nome}</span>
                    <span className="rounded-full bg-base-raised px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                      {PAPEL_ROTULO[a.role] ?? a.role}
                    </span>
                    {!a.ativo && (
                      <span className="rounded-full bg-loss/15 px-2 py-0.5 text-[11px] font-medium text-loss">
                        Desativado
                      </span>
                    )}
                    {a.id === usuario.id && (
                      <span className="rounded-full bg-action/15 px-2 py-0.5 text-[11px] font-medium text-action">
                        Você
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 break-all text-xs text-ink-muted">{a.email}</div>
                  <div className="mt-0.5 text-[11px] text-ink-faint">
                    {a.equipeNome && <>Equipe: {a.equipeNome} · </>}
                    Último acesso: {quando(a.ultimoAcesso)}
                  </div>
                  {a.gestorSemEquipe && (
                    <div className="mt-1 text-[11px] text-warn">
                      Gestor sem equipe não vê nenhum lead. Clique em Editar e escolha a equipe.
                    </div>
                  )}
                  {a.semVinculo && (
                    <div className="mt-1 text-[11px] text-warn">
                      Login sem corretor vinculado. Vincule na tela Corretores.
                    </div>
                  )}
                </div>
                <AcoesAcesso
                  acesso={{
                    id: a.id,
                    nome: a.nome,
                    email: a.email,
                    role: a.role,
                    equipeId: a.equipeId,
                    ativo: a.ativo,
                  }}
                  ehVoceMesmo={a.id === usuario.id}
                  equipes={equipes}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
