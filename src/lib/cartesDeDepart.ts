// Cartes de départ de la galerie du Miroir et de l'album de la Visualisation (avant toute modification de
// l'utilisatrice). Fichier léger, sans composant : aussi lu par le lancement des jeux d'un Fil Rouge
// (src/lib/reglagesFilRouge.ts), chargé sur presque toutes les pages. Les galeries les ré-exportent.

export const AFFIRMATIONS_DE_DEPART: { id: string; title: string; text: string }[] = [
  {
    id: "1",
    title: "Mon Bien-être",
    text: "✓ Je m’accepte telle que je suis et j’ai de la valeur.\n✓ Mon esprit est calme et apaisé.\n✓ Je prends soin de mon corps et de mon état d’esprit.\n✓ Je m’entoure des bonnes personnes et je mérite d’être bien entourée.\n✓ Je reconnais les efforts que je fais, même lorsqu’ils sont invisibles.\n✓ J’accueille mon chemin parcouru avec fierté.\n✓ Je vis pleinement chaque moment de ma vie.\n✓ Je ne compare mon parcours qu’à mon propre chemin.\n✓ Je crois en moi et en mon potentiel.\n✓ Je cultive la sérénité au quotidien.\n✓ Je surmonte mes défis et je grandis à travers eux.\n✓ Je mérite d’être heureuse et épanouie dans ma vie, et je le suis."
  },
  {
    id: "2",
    title: "Projet & Objectifs",
    text: "✓ Je fixe mes objectifs avec clarté et j’ai la capacité de les atteindre.\n✓ Je crois en la réussite de mes projets et en ma capacité à les concrétiser.\n✓ J’ai la discipline nécessaire pour réaliser mes ambitions.\n✓ J’avance vers ce qui me tient à cœur.\n✓ Mes projets se développent de manière fluide et harmonieuse.\n✓ Je surmonte les obstacles avec confiance et persévérance.\n✓ J’attire les bonnes ressources et les bonnes personnes pour faire grandir mes projets.\n✓ Je reste concentrée et déterminée face à mes priorités.\n✓ Je suis capable de dépasser mes doutes et de passer à l’action.\n✓ Je transforme mes idées en actions.\n✓ Je suis fière du chemin parcouru et de ce que je construis chaque jour.\n✓ Je lâche prise et j’avance sereinement.\n✓ Je mérite d’atteindre tous les objectifs que je me fixe."
  }
];

export const PELLICULES_DE_DEPART: { id: string; title: string; images: { url: string }[] }[] = [ // J'en proposerai qu'un seul et non 2
  {
    id: "1",
    title: "Mon Bien-être",
    images: [
      { url: "/image_photo/PelliculeAmitié.svg" },
      { url: "/image_photo/PelliculeVoyage.svg" },
      { url: "/image_photo/PelliculeNourritureSaine.svg" }
    ],
  },
  {
    id: "2",
    title: "Projet & Objectifs",
    images: [
      { url: "/image_photo/PelliculeDiplome.svg"},
      { url: "/image_photo/PelliculeBusiness.svg"},
      { url: "/image_photo/PelliculeLiberté.svg"}
    ],
  },
];
