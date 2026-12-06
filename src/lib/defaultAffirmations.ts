// Affirmations du bouton « Par défaut » du Miroir (suivi du cycle non activé) : tirées au hasard, 7 au plus par
// séance, sans revoir une affirmation tant que toutes les autres n'ont pas été présentées (voir la page du Miroir).

export interface DefaultAffirmation {
  id: string;
  text: string;
}

export const defaultAffirmationsList: DefaultAffirmation[] = [
  { id: "def_1", text: "Je suis pleinement confiante en mes capacités." },
  { id: "def_2", text: "Je reste sereine et calme, quelles que soient les circonstances." },
  { id: "def_3", text: "Je cultive des relations saines et bienveillantes." },
  { id: "def_4", text: "Je m'accorde de la valeur et du respect chaque jour." },
  { id: "def_5", text: "Je possède en moi la force nécessaire pour avancer." },
  { id: "def_6", text: "Je suis digne d'amour et de respect." },
  { id: "def_7", text: "Je choisis la paix intérieure à chaque instant." },
  { id: "def_8", text: "Je suis fière de tout le chemin parcouru." },
  { id: "def_9", text: "Je m'accepte pleinement telle que je suis." },
  { id: "def_10", text: "Je transforme les défis en occasions de grandir." },
  { id: "def_11", text: "Je diffuse une énergie positive autour de moi." },
  { id: "def_12", text: "Je suis ouverte aux belles opportunités qui s'offrent à moi." },
  { id: "def_13", text: "La gratitude m'accompagne tout au long de la journée." },
  { id: "def_14", text: "Aujourd'hui, je choisis d'avancer avec confiance." },
  { id: "def_15", text: "Je suis en paix avec mon passé et tournée vers mon avenir." },
  { id: "def_16", text: "Mes pensées positives guident mes actions." },
  { id: "def_17", text: "Je crois en ma capacité à réaliser ce qui me tient à cœur." },
  { id: "def_18", text: "Je mérite le meilleur, car j'ai de la valeur." },
  { id: "def_19", text: "Je construis pas à pas la vie que je mérite." },
  { id: "def_20", text: "Je mérite d'être heureuse et épanouie dans tous les domaines de ma vie." },
];
