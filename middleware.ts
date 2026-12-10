import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ROTAS_PUBLICAS = ["/privacidade", "/termos", "/exclusao-de-dados", "/robots.txt"];

export async function middleware(request: NextRequest) {
  // Webhooks e cron não usam sessão: a autenticação deles é a assinatura da
  // Meta (X-Hub-Signature-256) e o CRON_SECRET, verificados na própria rota.
  const caminho = request.nextUrl.pathname;
  if (caminho.startsWith("/api/webhooks/") || caminho.startsWith("/api/cron/")) {
    return NextResponse.next();
  }

  // Sem env vars Supabase: verificar se é desenvolvimento ou produção.
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    if (process.env.NODE_ENV === "production") {
      // Produção mal-configurada: bloquear todo acesso.
      return new NextResponse(
        "Erro de configuração: variáveis de ambiente NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY não definidas.",
        { status: 503 }
      );
    }
    // Desenvolvimento local: mock mode, sem autenticação necessária.
    return NextResponse.next();
  }

  // Páginas públicas, visíveis com ou sem login (sem redirecionamento).
  if (ROTAS_PUBLICAS.includes(caminho)) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getUser() valida o token no servidor (não usa cache local).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // Troca de senha exigida para quem já tinha acesso (marca "sair"): encerra a
  // sessão em todos os aparelhos e leva para o login. Ao entrar de novo com a
  // senha atual, a ação de login troca a marca para true e a pessoa cai em
  // /primeiro-acesso para criar a senha nova.
  if (user && user.app_metadata?.trocar_senha === "sair") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ erro: "trocar_senha" }, { status: 403 });
    }
    await supabase.auth.signOut();
    if (pathname === "/login") return supabaseResponse;
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "?aviso=nova_senha";
    const resposta = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((c) => resposta.cookies.set(c));
    return resposta;
  }

  // Usuário autenticado tentando acessar /login → redireciona para /.
  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Rota pública: /login.
  if (pathname === "/login") {
    return supabaseResponse;
  }

  // Todas as demais rotas são protegidas.
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Senha provisória (acesso criado ou senha redefinida pelo administrador):
  // nada funciona até a pessoa criar a própria senha em /primeiro-acesso.
  // app_metadata só é alterado com a chave de serviço, então o usuário não remove o aviso sozinho.
  // Os redirecionamentos levam junto os cookies de sessão renovados neste pedido.
  const comCookies = (resposta: NextResponse) => {
    supabaseResponse.cookies.getAll().forEach((c) => resposta.cookies.set(c));
    return resposta;
  };
  const precisaTrocarSenha = user.app_metadata?.trocar_senha === true;
  if (precisaTrocarSenha && pathname !== "/primeiro-acesso") {
    if (pathname.startsWith("/api/")) {
      return comCookies(NextResponse.json({ erro: "trocar_senha" }, { status: 403 }));
    }
    const url = request.nextUrl.clone();
    url.pathname = "/primeiro-acesso";
    url.search = "";
    return comCookies(NextResponse.redirect(url));
  }
  if (!precisaTrocarSenha && pathname === "/primeiro-acesso") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return comCookies(NextResponse.redirect(url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Executa em todas as rotas exceto:
     * - _next/static (assets estáticos)
     * - _next/image (otimização de imagem)
     * - favicon.ico e outros arquivos públicos com extensão conhecida
     */
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
