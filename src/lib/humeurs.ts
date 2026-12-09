// Anciens noms d'humeur (des noms parmi des adjectifs), encore présents dans des synthèses déjà enregistrées.
// Relus sous leur nouvelle forme partout (calendrier, page Suivi, documents PDF), pour ne jamais compter
// « Vitalité » et « Pleine de vitalité » comme deux humeurs différentes.
export const ANCIENS_NOMS_HUMEUR: Record<string, string> = {
  Vitalité: "Pleine de vitalité",
  Insomnie: "Insomniaque",
  Léthargie: "Léthargique",
};

export const humeurActuelle = (humeur: string) => ANCIENS_NOMS_HUMEUR[humeur] ?? humeur;
