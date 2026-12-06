import { createFileRoute } from "@tanstack/react-router";
import { MonProfil } from "@/components/mon-profil";

export const Route = createFileRoute("/_authenticated/famille/profil")({
  head: () => ({
    meta: [
      { title: "MaîtreDom — Mon profil famille" },
      {
        name: "description",
        content:
          "Consultez les informations de votre famille, modifiez vos coordonnées et gérez votre compte.",
      },
      { property: "og:title", content: "MaîtreDom — Mon profil famille" },
      {
        property: "og:description",
        content: "Coordonnées, mot de passe et gestion du compte famille.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <MonProfil role="famille" />,
});
