// Date d'anniversaire et plus grand rêve (inscription, Mon compte) : mêmes règles partout.
// - Anniversaire : « AAAA-MM-JJ » (valeur du champ date, affiché jj/mm/aaaa), date réelle, entre 1900 et aujourd'hui ;
//   enregistrée à minuit UTC (jour et mois relus en UTC, le même jour partout).
// - Plus grand rêve : 30 caractères au plus (titre centré de « Mon parcours »).

export const REVE_MAX = 30;

// Date d'anniversaire lue, ou null si elle n'est pas valable
export function lireAnniversaire(valeur: unknown): Date | null {
  const texte = typeof valeur === "string" ? valeur.trim() : "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const reelle = date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]); // pas de 31/02
  if (!reelle || date.getUTCFullYear() < 1900 || date.getTime() > Date.now()) return null;
  return date;
}

// Date enregistrée → valeur du champ date (« AAAA-MM-JJ »)
export const anniversaireEnTexte = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : "");

// Rêve nettoyé ; trop long : null
export function lireReve(valeur: unknown): string | null {
  const texte = typeof valeur === "string" ? valeur.trim() : "";
  return [...texte].length > REVE_MAX ? null : texte;
}

export const MESSAGE_ANNIVERSAIRE = "Indique ta date d'anniversaire (jj/mm/aaaa).";
export const MESSAGE_REVE_LONG = `Ton plus grand rêve doit tenir en ${REVE_MAX} caractères.`;
