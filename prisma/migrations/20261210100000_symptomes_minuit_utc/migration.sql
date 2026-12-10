-- Synthèses du calendrier : la date était enregistrée à « minuit heure du serveur » (à Paris : la veille à 22 h ou
-- 23 h UTC). Elle devient minuit UTC du jour, indépendante du fuseau du serveur.
-- Chaque date (millisecondes) est ramenée au minuit UTC le plus proche : 23 h UTC la veille → minuit du jour ;
-- une date déjà à minuit UTC ne change pas.
UPDATE "SymptomLog" SET "date" = (("date" + 43200000) / 86400000) * 86400000;
