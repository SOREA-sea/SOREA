// Photo ajoutée à une pellicule (galerie de Visualisation) : réduite (côté le plus long ramené à 1280 px, JPEG
// qualité 75 %, environ 150 à 250 Ko, toujours nette en plein écran), puis gardée sur le serveur
// (/api/galeries/photos) : la pellicule ne garde que son adresse, le nombre de photos n'est plus limité par la
// place du navigateur. Envoi impossible (hors connexion…) : la photo réduite est gardée dans la pellicule
// elle-même, comme avant, pour ne rien perdre.

const COTE_MAX = 1280;
const QUALITE = 0.75;

function reduire(fichier: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
      const toile = document.createElement("canvas");
      toile.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      toile.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = toile.getContext("2d");
      if (!ctx) return resolve(null);
      // Fond blanc : les zones transparentes (PNG) ne deviennent pas noires en JPEG
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, toile.width, toile.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, toile.width, toile.height);
      toile.toBlob(resolve, "image/jpeg", QUALITE);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

const enDataUrl = (blob: Blob): Promise<string | null> =>
  new Promise((resolve) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(typeof lecteur.result === "string" ? lecteur.result : null);
    lecteur.onerror = () => resolve(null);
    lecteur.readAsDataURL(blob);
  });

// Adresse de la photo à ranger dans la pellicule (null : ce fichier n'est pas une image lisible)
export async function preparerPhoto(fichier: File): Promise<string | null> {
  const photo = await reduire(fichier);
  if (!photo) return null;
  try {
    const r = await fetch("/api/galeries/photos", {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      credentials: "include",
      body: photo,
    });
    if (r.ok) {
      const { url } = (await r.json()) as { url?: string };
      if (url) return url;
    }
  } catch {
    // hors connexion : gardée dans la pellicule
  }
  return enDataUrl(photo);
}
