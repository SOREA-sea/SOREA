// Enregistre, côté client, un usage de jeu (appelé sur une action réelle : tirage de roue,
// validation d'affirmation, etc.). L'échec n'est jamais bloquant : l'usage n'est pas critique.
export type JeuSuivi =
  | "roue-nutrition"
  | "roue-sport"
  | "roue-bien-etre"
  | "miroir"
  | "fil-rouge"
  | "visualisation";

export function enregistrerUsageJeu(game: JeuSuivi): void {
  try {
    void fetch("/api/game-usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ game }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* sans gravité */
  }
}
