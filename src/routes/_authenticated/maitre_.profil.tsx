import { createFileRoute } from "@tanstack/react-router";
import { MonProfil } from "@/components/mon-profil";

export const Route = createFileRoute("/_authenticated/maitre_/profil")({
  head: () => ({
    meta: [
      { title: "MaîtreDom — Mon profil maître" },
      {
        name: "description",
        content: "Consultez votre dossier, modifiez vos coordonnées et gérez votre compte maître.",
      },
      { property: "og:title", content: "MaîtreDom — Mon profil maître" },
      {
        property: "og:description",
        content: "Coordonnées, statut du dossier, mot de passe et gestion du compte maître.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <MonProfil role="maitre" />,
});
