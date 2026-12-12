// Rôles d'un compte, enregistrés en texte dans User.role : "admin", "user", "coach",
// ou une base suivie de l'ambassadrice : "user,ambassador", "coach,ambassador".
// L'ambassadrice n'existe jamais seule : elle s'ajoute à « Membre » (user) ou à « Coach ».
// Pas d'import serveur ici : ce fichier tourne aussi dans le navigateur.

export type Role = "admin" | "user" | "coach" | "ambassador";

// Liste des rôles d'un compte (ancienne écriture « ambassadrice » et ambassadrice seule acceptées)
export function rolesDe(role: string | null | undefined): Role[] {
  const liste = (role ?? "")
    .toLowerCase()
    .split(",")
    .map((r) => r.trim())
    .map((r) => (r === "ambassadrice" || r === "ambassadeur" ? "ambassador" : r))
    .filter((r): r is Role => r === "admin" || r === "user" || r === "coach" || r === "ambassador");
  if (liste.includes("admin")) return ["admin"];
  const base: Role = liste.includes("coach") ? "coach" : "user";
  return liste.includes("ambassador") ? [base, "ambassador"] : [base];
}

export const aRole = (role: string | null | undefined, r: Role) => rolesDe(role).includes(r);

// Valeurs acceptées par l'admin quand elle change le rôle d'un compte
export const ROLES_VALIDES = ["admin", "user", "coach", "user,ambassador", "coach,ambassador"];

const LIBELLES: Record<Role, string> = { admin: "Admin", user: "Membre", coach: "Coach", ambassador: "Ambassadrice" };
export const libelleRole = (r: Role) => LIBELLES[r];

// « Membre », « Coach & Ambassadrice », « Admin »…
export const libelleRoles = (role: string | null | undefined) => rolesDe(role).map(libelleRole).join(" & ");

// Wheel-Spinner : l'admin et les ambassadrices rejouent sans payer.
// Le navigateur envoie REJOUER_OFFERT à la place du numéro de paiement ; le serveur vérifie le rôle.
export const REJOUER_OFFERT = "offert";
export const rejouerOffert = (role: string | null | undefined) => aRole(role, "admin") || aRole(role, "ambassador");
