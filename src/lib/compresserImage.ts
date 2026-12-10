// Photo ajoutée à une pellicule (galerie de Visualisation) : réduite seulement si elle dépasse 2560 px de côté
// (nette en plein écran, même sur un écran haute définition), en WebP qualité 90 % (plus fin que le JPEG à poids
// égal ; JPEG si le navigateur ne sait pas écrire le WebP), environ 400 à 900 Ko. Elle est gardée sur le serveur
// (/api/galeries/photos) : la pellicule ne garde que son adresse, le nombre de photos n'est pas limité par la place
// du navigateur. Envoi impossible (hors connexion…) : une copie plus petite (1280 px, JPEG 75 %) est gardée dans la
// pellicule elle-même, pour ne rien perdre sans remplir le navigateur.

const NETTE = { coteMax: 2560, type: "image/webp", qualite: 0.9 };
const SECOURS = { coteMax: 1280, type: "image/jpeg", qualite: 0.75 };

function reduire(fichier: File, { coteMax, type, qualite }: typeof NETTE): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(1, coteMax / Math.max(img.naturalWidth, img.naturalHeight));
      const toile = document.createElement("canvas");
      toile.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      toile.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = toile.getContext("2d");
      if (!ctx) return resolve(null);
      // Fond blanc : les zones transparentes (PNG) ne deviennent pas noires
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, toile.width, toile.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, toile.width, toile.height);
      toile.toBlob((blob) => {
        // Navigateur qui ne sait pas écrire ce format (il rend alors du PNG, bien plus lourd) : JPEG
        if (blob && blob.type !== type && type !== "image/jpeg") toile.toBlob(resolve, "image/jpeg", qualite);
        else resolve(blob);
      }, type, qualite);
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
  const photo = await reduire(fichier, NETTE);
  if (!photo) return null;
  try {
    const r = await fetch("/api/galeries/photos", {
      method: "POST",
      headers: { "Content-Type": photo.type },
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
  const secours = await reduire(fichier, SECOURS);
  return secours ? enDataUrl(secours) : null;
}
