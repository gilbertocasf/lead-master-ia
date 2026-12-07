// Dados da tela Calendário de plantões (somente servidor).

import { createSupabaseAdmin } from "./supabase-admin";
import { isMockMode } from "./supabase";
import { fetchUsuarioAtual } from "./supabase-queries";
import { funcaoAusente } from "./rpc";
import { diasNoMes } from "./escala";
import * as mock from "./mock-data";

export interface CorretorCalendario {
  id: string;
  nome: string;
  iniciais: string;
  emPlantaoAgora: boolean;
}

export interface DadosCalendario {
  podeEditar: boolean;
  equipes: { id: string; nome: string }[];
  equipeId: string | null;
  corretores: CorretorCalendario[];
  /** data "AAAA-MM-DD" → ids dos corretores escalados */
  escala: Record<string, string[]>;
  migrationPendente: boolean;
  semAcesso: boolean;
}

function iniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const VAZIO: DadosCalendario = {
  podeEditar: false,
  equipes: [],
  equipeId: null,
  corretores: [],
  escala: {},
  migrationPendente: false,
  semAcesso: true,
};

export async function carregarCalendario(
  mes: string,
  equipePedida: string | undefined
): Promise<DadosCalendario> {
  const inicio = `${mes}-01`;
  const fim = `${mes}-${String(diasNoMes(mes)).padStart(2, "0")}`;

  // Modo de exemplo (sem banco): escala de demonstração, dois corretores por dia em rodízio.
  if (isMockMode) {
    const equipes = mock.equipes.map((e) => ({ id: e.id, nome: e.nome }));
    const equipeId = equipes.some((e) => e.id === equipePedida) ? equipePedida! : equipes[0].id;
    const corretores = mock.corretores
      .filter((c) => c.equipeId === equipeId && c.ativo)
      .map((c) => ({ id: c.id, nome: c.nome, iniciais: c.avatarIniciais, emPlantaoAgora: c.emPlantao }));
    const escala: Record<string, string[]> = {};
    for (let d = 1; d <= diasNoMes(mes); d++) {
      const n = corretores.length;
      if (n === 0) break;
      escala[`${mes}-${String(d).padStart(2, "0")}`] = [
        corretores[(d * 2) % n].id,
        corretores[(d * 2 + 1) % n].id,
      ];
    }
    return { podeEditar: true, equipes, equipeId, corretores, escala, migrationPendente: false, semAcesso: false };
  }

  const usuario = await fetchUsuarioAtual();
  if (!usuario) return VAZIO;

  let admin: ReturnType<typeof createSupabaseAdmin>;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return VAZIO;
  }

  const { data: equipesData } = await admin
    .from("equipes")
    .select("id, nome, created_at")
    .eq("imobiliaria_id", usuario.imobiliariaId)
    .eq("ativo", true)
    .order("created_at", { ascending: true });
  const todas = ((equipesData ?? []) as { id: string; nome: string | null }[]).map((e) => ({
    id: String(e.id),
    nome: e.nome ?? "Sem nome",
  }));

  // Quais equipes a pessoa pode ver
  let permitidas = todas;
  if (usuario.role === "gestor") {
    permitidas = todas.filter((e) => e.id === usuario.equipeId);
  } else if (usuario.role === "corretor") {
    let equipeDoCorretor = usuario.equipeId;
    if (!equipeDoCorretor) {
      const { data: c } = await admin
        .from("corretores")
        .select("equipe_id")
        .eq("imobiliaria_id", usuario.imobiliariaId)
        .eq("usuario_id", usuario.id)
        .maybeSingle();
      equipeDoCorretor = c?.equipe_id ? String(c.equipe_id) : null;
    }
    permitidas = todas.filter((e) => e.id === equipeDoCorretor);
  }
  if (permitidas.length === 0) return { ...VAZIO, semAcesso: true };

  const equipeId = permitidas.some((e) => e.id === equipePedida) ? equipePedida! : permitidas[0].id;
  const podeEditar = usuario.role === "admin" || usuario.role === "gestor";

  const [{ data: corretoresData }, { data: escalaData, error: erroEscala }] = await Promise.all([
    admin
      .from("corretores")
      .select("id, nome, em_plantao, ordem_plantao")
      .eq("imobiliaria_id", usuario.imobiliariaId)
      .eq("equipe_id", equipeId)
      .eq("ativo", true)
      .order("ordem_plantao", { ascending: true }),
    admin
      .from("escala_plantao")
      .select("data, corretor_id")
      .eq("imobiliaria_id", usuario.imobiliariaId)
      .eq("equipe_id", equipeId)
      .gte("data", inicio)
      .lte("data", fim),
  ]);

  const corretores = ((corretoresData ?? []) as { id: string; nome: string | null; em_plantao: boolean | null }[]).map(
    (c) => ({
      id: String(c.id),
      nome: c.nome ?? "Sem nome",
      iniciais: iniciais(c.nome ?? "?"),
      emPlantaoAgora: Boolean(c.em_plantao),
    })
  );

  const escala: Record<string, string[]> = {};
  for (const l of (escalaData ?? []) as { data: string; corretor_id: string }[]) {
    (escala[l.data] ??= []).push(String(l.corretor_id));
  }

  return {
    podeEditar,
    equipes: permitidas,
    equipeId,
    corretores,
    escala,
    migrationPendente: Boolean(erroEscala && funcaoAusente(erroEscala)),
    semAcesso: false,
  };
}
