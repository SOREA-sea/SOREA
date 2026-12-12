import crypto from "crypto";

// Connexions en attente du code 2FA (mot de passe déjà vérifié), gardées côté serveur :
// le navigateur ne reçoit qu'un identifiant aléatoire, impossible d'y glisser un autre compte.
// En mémoire : un redémarrage du serveur oblige seulement à retaper son mot de passe.

const DUREE_MS = 10 * 60 * 1000; // 10 minutes pour entrer le code
const ESSAIS_MAX = 5; // au-delà, il faut recommencer depuis le mot de passe

export const COOKIE_2FA = "sorea_2fa_attente";

type Attente = { userId: number; expireA: number; essais: number };

const globale = globalThis as unknown as { __soreaAttentes2fa?: Map<string, Attente> };
const attentes = (globale.__soreaAttentes2fa ??= new Map());

function nettoyer() {
  const maintenant = Date.now();
  for (const [id, a] of attentes) if (a.expireA < maintenant) attentes.delete(id);
}

export function ouvrirAttente2fa(userId: number): string {
  nettoyer();
  const id = crypto.randomBytes(32).toString("hex");
  attentes.set(id, { userId, expireA: Date.now() + DUREE_MS, essais: 0 });
  return id;
}

// Compte de la connexion en attente, ou null si l'identifiant est inconnu, expiré ou épuisé
export function lireAttente2fa(id: string): number | null {
  const a = attentes.get(id);
  if (!a || a.expireA < Date.now() || a.essais >= ESSAIS_MAX) {
    attentes.delete(id);
    return null;
  }
  return a.userId;
}

// Code faux : compte un essai ; renvoie le nombre d'essais restants
export function echecAttente2fa(id: string): number {
  const a = attentes.get(id);
  if (!a) return 0;
  a.essais += 1;
  const restants = ESSAIS_MAX - a.essais;
  if (restants <= 0) attentes.delete(id);
  return Math.max(0, restants);
}

export function fermerAttente2fa(id: string) {
  attentes.delete(id);
}

export const DUREE_ATTENTE_2FA_S = DUREE_MS / 1000;
