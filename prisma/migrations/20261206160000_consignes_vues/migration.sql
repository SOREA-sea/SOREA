-- Jour (date locale AAAA-MM-JJ) où chaque consigne de jeu a été affichée : une seule fois par jour (JSON : {jeu: date})
ALTER TABLE "User" ADD COLUMN "consignesVues" TEXT NOT NULL DEFAULT '{}';
