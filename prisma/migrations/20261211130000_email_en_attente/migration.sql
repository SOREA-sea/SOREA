-- Changement d'adresse e-mail dans Mon compte : la nouvelle adresse attend sa confirmation par lien
ALTER TABLE "User" ADD COLUMN "emailEnAttente" TEXT;
