// Cadrage d'une image de pellicule (zoom + déplacement réglés dans la fenêtre d'ajustement).
// Le déplacement est enregistré en part de la taille du cadre (x: 0.1 = décalée d'un dixième de la largeur du cadre
// vers la droite, marqué relatif: true) : le cadrage tombe juste partout, quelle que soit la taille du cadre
// (petit aperçu de la page, miniatures, plein écran, téléphone, grand écran).
// Les anciens réglages étaient en pixels de la fenêtre d'ajustement : ils sont convertis avec la taille qu'avait
// ce cadre sur cet écran (le même écran, le plus souvent), pour garder le cadrage déjà fait.

export type Cadrage = { scale: number; x: number; y: number; relatif?: boolean };

// Taille du cadre de la fenêtre d'ajustement sur cet écran (quand les anciens réglages ont été faits) : 62 % × 75 %
// d'un conteneur de min(115vw, 125vh) × min(105vh, 110vw). Le cadre est carré depuis le 2026-12-06, mais ces
// réglages en pixels datent d'avant.
function cadreAjustement() {
  const vw = window.innerWidth / 100;
  const vh = window.innerHeight / 100;
  return { largeur: Math.min(115 * vw, 125 * vh) * 0.62, hauteur: Math.min(105 * vh, 110 * vw) * 0.75 };
}

// Déplacement en part du cadre (0 = centrée)
export function decalageRelatif(t: Cadrage | null | undefined): { x: number; y: number } {
  if (!t) return { x: 0, y: 0 };
  if (t.relatif) return { x: t.x || 0, y: t.y || 0 };
  if (typeof window === "undefined" || (!t.x && !t.y)) return { x: 0, y: 0 };
  const { largeur, hauteur } = cadreAjustement();
  return { x: (t.x || 0) / largeur, y: (t.y || 0) / hauteur };
}

// Valeur CSS « transform » de l'image (l'image occupe tout son cadre : les % se rapportent à sa taille)
export function cadrageCss(t: Cadrage): string {
  const { x, y } = decalageRelatif(t);
  return `translate(${x * 100}%, ${y * 100}%) scale(${t.scale || 1})`;
}
