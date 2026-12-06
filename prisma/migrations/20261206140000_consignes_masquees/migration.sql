-- Consignes de jeu masquées par « Ne plus afficher » (JSON : liste des jeux)
ALTER TABLE "User" ADD COLUMN "consignesMasquees" TEXT NOT NULL DEFAULT '[]';
