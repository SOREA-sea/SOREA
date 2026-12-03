-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_WheelSpinnerRoue" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "roue" TEXT NOT NULL,
    "attente" TEXT,
    "verrouJour" TEXT,
    "verrouResultat" TEXT,
    "themesSortis" TEXT NOT NULL DEFAULT '{}',
    "couleur" TEXT,
    "paiementsUtilises" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WheelSpinnerRoue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_WheelSpinnerRoue" ("attente", "couleur", "id", "roue", "themesSortis", "updatedAt", "userId", "verrouJour", "verrouResultat") SELECT "attente", "couleur", "id", "roue", "themesSortis", "updatedAt", "userId", "verrouJour", "verrouResultat" FROM "WheelSpinnerRoue";
DROP TABLE "WheelSpinnerRoue";
ALTER TABLE "new_WheelSpinnerRoue" RENAME TO "WheelSpinnerRoue";
CREATE UNIQUE INDEX "WheelSpinnerRoue_userId_roue_key" ON "WheelSpinnerRoue"("userId", "roue");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

