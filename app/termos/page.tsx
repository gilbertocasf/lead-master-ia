// NOTA INTERNA (não aparece na página): este texto deve ser revisado por um
// advogado antes do uso comercial.

import Link from "next/link";

export const metadata = { title: "Termos de uso" };

export default function TermosPage() {
  const email = process.env.PRIVACIDADE_EMAIL;

  return (
    <div className="min-h-screen bg-base px-4 py-12">
      <article className="mx-auto w-full max-w-2xl">
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-gold">
          Lead Master IA
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          Termos de uso
        </h1>
        <p className="mt-2 text-sm text-ink-faint">
          Atualizados em 10 de dezembro de 2026.
        </p>

        <Secao titulo="O que é o Lead Master IA">
          <p>
            O Lead Master IA é um sistema para imobiliárias. Ele recebe os
            contatos de possíveis clientes (leads), distribui cada um para a
            equipe e o corretor de plantão e registra o atendimento até a venda.
            Estes termos valem para todas as pessoas que usam o sistema.
          </p>
        </Secao>

        <Secao titulo="Quem pode usar">
          <p>
            O sistema é contratado pela imobiliária. O administrador da
            imobiliária cria os acessos da equipe e define o que cada pessoa
            pode ver: administrador, gestor, corretor ou captador.
          </p>
          <p>
            Cada acesso é pessoal. Quem recebe um acesso deve guardar a própria
            senha e não repassá-la. A imobiliária responde pelo que for feito
            com os acessos que criou e deve excluir o acesso de quem deixar a
            equipe.
          </p>
        </Secao>

        <Secao titulo="Uso correto">
          <p>Ao usar o sistema, a imobiliária e sua equipe se comprometem a:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              cadastrar apenas contatos obtidos de forma legítima, como
              anúncios, site, indicação ou atendimento direto;
            </li>
            <li>
              tratar os dados dos clientes de acordo com a Lei Geral de Proteção
              de Dados (LGPD);
            </li>
            <li>
              não usar o sistema para envio de mensagens em massa não
              solicitadas;
            </li>
            <li>não tentar acessar dados de outras imobiliárias.</li>
          </ul>
        </Secao>

        <Secao titulo="Dados dos clientes">
          <p>
            A imobiliária é a responsável pelos dados dos seus leads e decide
            como eles são usados. O Lead Master IA trata esses dados em nome
            dela, apenas para receber, distribuir e registrar os atendimentos.
            Os detalhes estão na{" "}
            <Link
              href="/privacidade"
              className="text-action underline-offset-2 hover:underline"
            >
              política de privacidade
            </Link>
            .
          </p>
        </Secao>

        <Secao titulo="Integrações com outros serviços">
          <p>
            O sistema pode receber leads de anúncios da Meta (Facebook e
            Instagram) e de outros canais. Para isso, a imobiliária autoriza o
            acesso às suas Páginas e contas. O uso desses serviços também segue
            os termos de cada empresa. A autorização pode ser retirada a
            qualquer momento nas configurações da própria conta.
          </p>
        </Secao>

        <Secao titulo="Funcionamento do sistema">
          <p>
            Trabalhamos para manter o sistema no ar o tempo todo, mas podem
            acontecer interrupções por manutenção ou por falha de serviços de
            terceiros, como hospedagem, banco de dados e as próprias
            plataformas de anúncios. Quando houver uma interrupção, ela será
            resolvida o mais rápido possível.
          </p>
        </Secao>

        <Secao titulo="Contratação, pagamento e cancelamento">
          <p>
            Valores, prazos, forma de pagamento e regras de cancelamento são os
            da proposta ou do contrato assinado com cada imobiliária. Se algo
            deste texto for diferente do contrato, vale o contrato.
          </p>
        </Secao>

        <Secao titulo="Limites de responsabilidade">
          <p>
            O Lead Master IA organiza e distribui os contatos, mas não garante
            resultados de vendas. As decisões de atendimento e de negociação
            são da imobiliária e da sua equipe.
          </p>
        </Secao>

        <Secao titulo="Mudanças nestes termos">
          <p>
            Estes termos podem ser atualizados. A data no início da página
            mostra a versão em vigor, e mudanças importantes serão avisadas às
            imobiliárias que usam o sistema.
          </p>
        </Secao>

        <Secao titulo="Contato">
          {email ? (
            <p>
              Dúvidas sobre estes termos podem ser enviadas para{" "}
              <a
                href={`mailto:${email}`}
                className="text-action underline-offset-2 hover:underline"
              >
                {email}
              </a>
              .
            </p>
          ) : (
            <p>
              Dúvidas sobre estes termos podem ser enviadas pela imobiliária
              que usa o sistema, que fala diretamente com o suporte do Lead
              Master IA.
            </p>
          )}
        </Secao>
      </article>
    </div>
  );
}

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-semibold text-ink">{titulo}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-ink-muted">
        {children}
      </div>
    </section>
  );
}
