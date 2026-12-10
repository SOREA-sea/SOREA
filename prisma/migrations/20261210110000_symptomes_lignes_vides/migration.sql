-- Synthèses vidées gardées en base sous forme de ligne vide (avant la correction de /api/symptoms) : supprimées,
-- comme un jour vidé de l'onglet Paramètre
DELETE FROM "SymptomLog"
WHERE ("flow" IS NULL OR trim("flow") = '')
  AND ("mood" IS NULL OR trim("mood") = '')
  AND ("physicalSymptoms" IS NULL OR trim("physicalSymptoms") = '')
  AND ("note" IS NULL OR trim("note") = '');
