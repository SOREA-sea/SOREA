import { pousserFilRouge } from "./filRougeServeur";
import { pousserWS } from "./wheelSpinnerServeur";
import type { ReglagesJeux } from "./reglagesJeux";

export interface Feature {
  key: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  href: string;
}

export const allFeatures: Feature[] = [
  // Images du Fil Rouge (elles n'existaient pas dans /image_icone, d'où les images cassées)
  /*{ key: "fleure", src: "/image_Design-SOREA/Lotus.svg", alt: "Lotus", width: 70, height: 70, href: "/wim-hof" },*/
  { key: "miroire", src: "/image_Design-SOREA/miroir.svg", alt: "Miroir", width: 65, height: 95, href: "/mirror/miroir" },
  { key: "appareil", src: "/image_Design-SOREA/Appareil_photo.svg", alt: "Appareil photo", width: 80, height: 65, href: "/visualization/visualisation" },
 /*{ key: "enveloppe", src: "/image_Design-SOREA/Courrier2.svg", alt: "Courrier", width: 70, height: 60, href: "/mot-a-moi" },*/
  { key: "roue", src: "/images/wheelspinner.png", alt: "Roulette", width: 70, height: 90, href: "/Wheel-Spinner/BienEtre" },
];

export interface FilRougeItem {
  id: string;
  title: string;
  objectif?: string;
  favori: boolean;
  steps: string[];
  // Point de départ de chaque jeu (affirmation, pellicule, mode) : voir src/lib/reglagesJeux.ts.
  // Absent : réglages de départ de SOREA (« Mon matin », « Ma journée chargée »), sinon rien
  reglages?: ReglagesJeux;
  datesValides?: string[];
}


const STORAGE_KEY = "sorea_fil_rouges_data_v3";
const WHEEL_STORAGE_KEY = "sorea_favori_wheel";

const defaultFilRouges: FilRougeItem[] = [
  {
    id: "conseille",
    title: "Mon matin",
    objectif: "Bien démarrer la journée",
    favori: true,
    steps: ["fleure", "miroire", "appareil", "enveloppe", "roue"],
  },
  /*{
    id: "speciale-vacance",
    title: "Spéciale Vacance",
    objectif: "Être plus productive",
    favori: false,
    steps: ["miroire", "appareil", "roue"],
  },*/
  {
    id: "journee-chargee",
    title: "Ma journée chargée",
    objectif: "Laisser place à ma productivité",
    favori: false,
    steps: ["miroire", "appareil"],
  }
];

// Enregistre dans le navigateur, puis en base si l'utilisatrice est connectée
// (titre, objectif, jeux, favori, ordre ; les jours validés partent à part, vérifiés par le serveur)
function save(items: FilRougeItem[]) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    pousserFilRouge("filsRouges", {
      filsRouges: items.map((f) => ({ id: f.id, title: f.title, objectif: f.objectif, favori: f.favori, steps: f.steps, reglages: f.reglages })),
    });
  }
}

// Données venues de la base : elles remplacent la copie du navigateur (sans les renvoyer)
export function remplacerFilRouges(items: FilRougeItem[]) {
  if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

// Copie du navigateur à oublier (données d'un autre compte) : on repart des Fils Rouges par défaut
export function oublierFilRouges() {
  if (typeof window !== "undefined") localStorage.removeItem(STORAGE_KEY);
}

export function getFeature(key: string): Feature {
  return allFeatures.find((f) => f.key === key)!;
}

// Il faut toujours au moins 1 Fil Rouge en favori : si aucun ne l'est, le premier le devient
function garantirFavori(items: FilRougeItem[]): FilRougeItem[] {
  if (items.length === 0 || items.some((f) => f.favori)) return items;
  return items.map((f, i) => ({ ...f, favori: i === 0 }));
}

// Fils Rouges tels qu'enregistrés (étapes complètes, même celles d'un jeu désactivé dans allFeatures)
export function lireFilRouges(): FilRougeItem[] {
  if (typeof window === "undefined") return defaultFilRouges;
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return defaultFilRouges;
  const items: FilRougeItem[] = JSON.parse(saved);
  const corriges = garantirFavori(items);
  if (corriges !== items) save(corriges); // anciennes données sans favori : on enregistre la correction
  return corriges;
}

// Fils Rouges à afficher : les étapes d'un jeu désactivé (mis en commentaire dans allFeatures) sont ignorées,
// sinon la page plantait en cherchant son image. Rien n'est effacé : réactivé, le jeu réapparaît.
export function getAllFilRouges(): FilRougeItem[] {
  const connus = new Set(allFeatures.map((f) => f.key));
  return lireFilRouges().map((f) => ({ ...f, steps: f.steps.filter((cle) => connus.has(cle)) }));
}

export function getFavoriFilRouge(): FilRougeItem | null {
  const items = getAllFilRouges(); // version affichable (sans les jeux désactivés), pour /challenge
  return items.find((f) => f.favori) || null;
}

export function toggleFavori(id: string) {
  let items = lireFilRouges();
  // Le favori actuel ne peut pas être retiré : on change de favori en choisissant un autre Fil Rouge
  if (items.find((f) => f.id === id)?.favori) return;
  // Le favori est le Fil Rouge mis en avant (/challenge, en tête de /fil_rouge) : en changer n'efface rien.
  // (La série suit l'engagement de 7 jours ; lancer un Fil Rouge en fait aussi le favori.)
  items = items.map((f) => (f.favori || f.id === id ? { ...f, favori: f.id === id } : f));
  save(items);
}

// Nouvel ordre des Fils Rouges (glisser-déposer sur /fil_rouge) : ids dans l'ordre voulu
export function reordonnerFilRouges(ids: string[]) {
  const items = lireFilRouges();
  const rang = (id: string) => {
    const i = ids.indexOf(id);
    return i === -1 ? ids.length : i;
  };
  save([...items].sort((a, b) => rang(a.id) - rang(b.id)));
}

export function deleteFilRouge(id: string) {
  let items = lireFilRouges();
  // Le dernier Fil Rouge ne peut pas être supprimé : il en faut toujours 1 en favori
  if (items.length <= 1) return;
  items = garantirFavori(items.filter((f) => f.id !== id)); // si on supprime le favori, le premier restant le devient
  save(items);
}

// Fil Rouge terminé en entier ce jour-là : le jour est validé (il compte dans le streak s'il s'agit du Fil Rouge engagé)
export function validerJourFilRouge(id: string, jour: string) {
  const items = lireFilRouges().map((f) =>
    f.id === id ? { ...f, datesValides: [...new Set([...(f.datesValides ?? []), jour])] } : f
  );
  save(items);
}

// Jour retiré de la série (jeu dé-compté : tâche du Wheel-Spinner décochée le jour même)
export function devaliderJourFilRouge(id: string, jour: string) {
  const items = lireFilRouges().map((f) =>
    f.id === id ? { ...f, datesValides: (f.datesValides ?? []).filter((d) => d !== jour) } : f
  );
  save(items);
}

// Nom d'un Fil Rouge unique parmi les autres : le 2e du même nom devient « Nom (1) », le 3e « Nom (2) »…
// (la tâche Fil Rouge de la Todo-List retrouve son Fil Rouge par son nom : deux noms identiques lanceraient le mauvais)
function nomUnique(item: FilRougeItem, items: FilRougeItem[]): string {
  const nom = (f: FilRougeItem) => (f.title || "Sans titre").trim();
  const pris = new Set(items.filter((f) => f.id !== item.id).map(nom));
  const voulu = nom(item);
  if (!pris.has(voulu)) return item.title;
  const base = voulu.replace(/ \(\d+\)$/, ""); // « Mon matin (1) » repris : on renumérote depuis « Mon matin »
  let n = 1;
  while (pris.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}

export function upsertFilRouge(item: FilRougeItem) {
  let items = lireFilRouges();
  item = { ...item, title: nomUnique(item, items) };
  const exists = items.some((f) => f.id === item.id);
  items = exists ? items.map((f) => (f.id === item.id ? item : f)) : [...items, item];
  save(items);
}

// --- GESTION DE LA ROULETTE FAVORITE ---
export type WheelCategory = "bien-etre" | "nutrition" | "sport";

export function getFavoriWheel(): WheelCategory {
  if (typeof window === "undefined") return "bien-etre";
  return (localStorage.getItem(WHEEL_STORAGE_KEY) as WheelCategory) || "bien-etre";
}

export function setFavoriWheel(category: WheelCategory) {
  if (typeof window !== "undefined") {
    localStorage.setItem(WHEEL_STORAGE_KEY, category);
    pousserWS("favori", { favori: category }); // enregistrée sur le compte
  }
}