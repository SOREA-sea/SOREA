-- Vérification de l'adresse e-mail devenue obligatoire : les comptes inscrits avant restent utilisables
UPDATE "User" SET "emailVerified" = true;
