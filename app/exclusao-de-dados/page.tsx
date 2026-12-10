// Página pedida pela Meta ("URL de instruções de exclusão de dados" nas
// configurações do app). Explica como tirar o acesso do app e como pedir a
// exclusão dos dados.

import Link from "next/link";

export const metadata = { title: "Exclusão de dados" };

export default function ExclusaoDeDadosPage() {
  const email = process.env.PRIVACIDADE_EMAIL;

  return (
    <div className="min-h-screen bg-base px-4 py-12">
      <article className="mx-auto w-full max-w-2xl">
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-gold">
          Lead Master IA
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          Como pedir a exclusão dos seus dados
        </h1>
        <p className="mt-2 text-sm text-ink-faint">
          Atualizada em 10 de dezembro de 2026.
        </p>

        <Secao titulo="Se você conectou sua conta do Facebook ao Lead Master IA">
          <p>
            Você pode tirar o acesso do Lead Master IA à sua conta a qualquer
            momento:
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              No Facebook, abra <strong>Configurações e privacidade</strong> e
              depois <strong>Configurações</strong>.
            </li>
            <li>
              Entre em <strong>Integrações comerciais</strong>.
            </li>
            <li>
              Encontre <strong>Lead Master IA</strong> e clique em{" "}
              <strong>Remover</strong>.
            </li>
          </ol>
          <p>
            Depois disso, o sistema deixa de receber informações da sua conta e
            das Páginas ligadas a ela.
          </p>
        </Secao>

        <Secao titulo="Se você preencheu um formulário de interesse em imóvel">
          <p>
            Seus dados foram enviados para a imobiliária responsável pelo
            anúncio, que usa o Lead Master IA para organizar o atendimento.
            Para pedir a exclusão, informe seu nome e o telefone usado no
            formulário.
          </p>
          {email ? (
            <p>
              Envie o pedido para{" "}
              <a
                href={`mailto:${email}`}
                className="text-action underline-offset-2 hover:underline"
              >
                {email}
              </a>{" "}
              ou diretamente para a imobiliária. Os dados são excluídos e você
              recebe a confirmação em até 15 dias.
            </p>
          ) : (
            <p>
              Envie o pedido para a imobiliária com quem você fez contato. Ela
              é a responsável pelos seus dados e nos orienta a fazer a
              exclusão. Os dados são excluídos e você recebe a confirmação em
              até 15 dias.
            </p>
          )}
        </Secao>

        <Secao titulo="Mais informações">
          <p>
            Para saber quais dados guardamos e como eles são usados, veja a{" "}
            <Link
              href="/privacidade"
              className="text-action underline-offset-2 hover:underline"
            >
              política de privacidade
            </Link>
            .
          </p>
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
