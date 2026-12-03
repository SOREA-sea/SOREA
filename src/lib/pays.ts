// Pays où l'utilisatrice habite, avec le fuseau horaire enregistré dans son compte (User.timezone).
// Ce fuseau fixe son minuit : la roue, le Fil Rouge (série) et ses journées changent à minuit dans ce pays.
// Un seul fuseau par ligne (le pays se retrouve à partir du fuseau enregistré). Pour un pays qui en a
// plusieurs, chaque partie a sa ligne.

export type Pays = { nom: string; fuseau: string };

export const FUSEAU_PAR_DEFAUT = "Europe/Paris";

export const PAYS: Pays[] = [
  { nom: "France (métropole)", fuseau: "Europe/Paris" },
  { nom: "Belgique", fuseau: "Europe/Brussels" },
  { nom: "Suisse", fuseau: "Europe/Zurich" },
  { nom: "Luxembourg", fuseau: "Europe/Luxembourg" },
  { nom: "Monaco", fuseau: "Europe/Monaco" },
  { nom: "Allemagne", fuseau: "Europe/Berlin" },
  { nom: "Espagne", fuseau: "Europe/Madrid" },
  { nom: "Italie", fuseau: "Europe/Rome" },
  { nom: "Portugal", fuseau: "Europe/Lisbon" },
  { nom: "Pays-Bas", fuseau: "Europe/Amsterdam" },
  { nom: "Royaume-Uni", fuseau: "Europe/London" },
  { nom: "Irlande", fuseau: "Europe/Dublin" },
  { nom: "Grèce", fuseau: "Europe/Athens" },
  { nom: "Turquie", fuseau: "Europe/Istanbul" },
  { nom: "Maroc", fuseau: "Africa/Casablanca" },
  { nom: "Algérie", fuseau: "Africa/Algiers" },
  { nom: "Tunisie", fuseau: "Africa/Tunis" },
  { nom: "Égypte", fuseau: "Africa/Cairo" },
  { nom: "Sénégal", fuseau: "Africa/Dakar" },
  { nom: "Mali", fuseau: "Africa/Bamako" },
  { nom: "Côte d'Ivoire", fuseau: "Africa/Abidjan" },
  { nom: "Burkina Faso", fuseau: "Africa/Ouagadougou" },
  { nom: "Guinée", fuseau: "Africa/Conakry" },
  { nom: "Bénin", fuseau: "Africa/Porto-Novo" },
  { nom: "Togo", fuseau: "Africa/Lome" },
  { nom: "Niger", fuseau: "Africa/Niamey" },
  { nom: "Cameroun", fuseau: "Africa/Douala" },
  { nom: "Gabon", fuseau: "Africa/Libreville" },
  { nom: "Congo", fuseau: "Africa/Brazzaville" },
  { nom: "RD Congo (Kinshasa)", fuseau: "Africa/Kinshasa" },
  { nom: "Madagascar", fuseau: "Indian/Antananarivo" },
  { nom: "Comores", fuseau: "Indian/Comoro" },
  { nom: "Maurice", fuseau: "Indian/Mauritius" },
  { nom: "La Réunion", fuseau: "Indian/Reunion" },
  { nom: "Mayotte", fuseau: "Indian/Mayotte" },
  { nom: "Guadeloupe", fuseau: "America/Guadeloupe" },
  { nom: "Martinique", fuseau: "America/Martinique" },
  { nom: "Guyane", fuseau: "America/Cayenne" },
  { nom: "Haïti", fuseau: "America/Port-au-Prince" },
  { nom: "Saint-Pierre-et-Miquelon", fuseau: "America/Miquelon" },
  { nom: "Canada (Québec, Ontario)", fuseau: "America/Montreal" },
  { nom: "Canada (Colombie-Britannique)", fuseau: "America/Vancouver" },
  { nom: "États-Unis (côte Est)", fuseau: "America/New_York" },
  { nom: "États-Unis (côte Ouest)", fuseau: "America/Los_Angeles" },
  { nom: "Brésil (São Paulo)", fuseau: "America/Sao_Paulo" },
  { nom: "Liban", fuseau: "Asia/Beirut" },
  { nom: "Palestine", fuseau: "Asia/Gaza" },
  { nom: "Chine", fuseau: "Asia/Shanghai" },
  { nom: "Inde", fuseau: "Asia/Kolkata" },
  { nom: "Sri Lanka", fuseau: "Asia/Colombo" },
  { nom: "Émirats arabes unis", fuseau: "Asia/Dubai" },
  { nom: "Japon", fuseau: "Asia/Tokyo" },
  { nom: "Australie (Sydney)", fuseau: "Australia/Sydney" },
  { nom: "Nouvelle-Calédonie", fuseau: "Pacific/Noumea" },
  { nom: "Polynésie française", fuseau: "Pacific/Tahiti" },
  { nom: "Wallis-et-Futuna", fuseau: "Pacific/Wallis" },
].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

// Nom du pays d'un fuseau enregistré (fuseau hors liste : affiché tel quel)
export const nomPays = (fuseau: string) => PAYS.find((p) => p.fuseau === fuseau)?.nom ?? fuseau;
