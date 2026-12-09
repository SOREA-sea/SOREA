-- Série du Fil Rouge rompue, à annoncer à l'utilisatrice sur tous ses appareils (supprimée après « J'ai compris »)
CREATE TABLE "FilRougeRupture" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "titre" TEXT NOT NULL,
    "jour" TEXT NOT NULL,
    CONSTRAINT "FilRougeRupture_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "FilRougeRupture_userId_key" ON "FilRougeRupture"("userId");
