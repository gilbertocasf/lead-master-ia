import type { MetadataRoute } from "next";

// Sistema interno: nenhum buscador deve indexar nada. A única exceção é o
// robô da Meta nas páginas públicas que ela confere nas configurações do app
// (privacidade, termos e exclusão de dados); sem isso a Meta recebe 403.
const PAGINAS_PARA_META = ["/privacidade", "/termos", "/exclusao-de-dados"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: ["facebookexternalhit", "Facebot"],
        allow: PAGINAS_PARA_META,
        disallow: "/",
      },
      { userAgent: "*", disallow: "/" },
    ],
  };
}
