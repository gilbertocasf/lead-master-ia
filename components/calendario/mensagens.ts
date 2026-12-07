const MENSAGENS: Record<string, string> = {
  dia_ja_passou: "Esse dia já passou e não pode ser alterado.",
  mes_ja_passou: "Esse mês já passou e não pode ser alterado.",
  mes_invalido: "Escolha de 1 a 12 meses, de hoje até dois anos à frente.",
  sai_nao_esta_no_plantao: "Quem sai precisa estar de plantão nesse dia. Atualize a página e tente de novo.",
  entra_ja_esta_no_plantao: "Quem entra já está de plantão nesse dia.",
  volta_entra_nao_esta_no_plantao:
    "No dia da troca de volta, quem entrou precisa estar de plantão. Escolha um dia em que essa pessoa esteja escalada.",
  volta_sai_ja_esta_no_plantao: "No dia da troca de volta, quem saiu já está de plantão. Escolha outro dia.",
  data_volta_invalida: "O dia da troca de volta precisa ser hoje ou depois, e diferente do dia da troca.",
  corretor_fora_da_equipe: "Algum corretor escolhido não é desta equipe (ou foi desativado). Atualize a página.",
  sem_permissao: "Você não tem permissão para mudar a escala desta equipe.",
  gestor_sem_equipe: "Sua conta de gestor não está ligada a uma equipe. Fale com o administrador.",
  migration_pendente: "O calendário ainda não foi ativado no banco de dados.",
  supabase_nao_configurado: "No modo de demonstração a escala não é gravada.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  erro_rede: "Sem conexão com o servidor. Confira a internet e tente de novo.",
};

export function mensagemEscala(codigo: unknown): string {
  return (typeof codigo === "string" && MENSAGENS[codigo]) || "Não foi possível salvar. Tente novamente.";
}
