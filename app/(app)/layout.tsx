import { after } from "next/server";
import { AppShell } from "@/components/AppShell";
import { hasSupabaseEnv } from "@/lib/supabase";
import { getCurrentProfile, type UserProfile } from "@/lib/auth";
import { viradaDiariaEscala } from "@/lib/escala";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let profile: UserProfile | null = null;
  if (hasSupabaseEnv) {
    profile = await getCurrentProfile();
    // Primeiro acesso do dia: aplica a escala de plantão de hoje (depois de responder, sem atrasar a tela).
    const imobiliariaId = profile?.imobiliariaId;
    if (imobiliariaId) after(() => viradaDiariaEscala(imobiliariaId));
  }

  return <AppShell profile={profile}>{children}</AppShell>;
}
