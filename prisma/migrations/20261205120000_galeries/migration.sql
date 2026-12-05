-- CreateTable
CREATE TABLE "Galerie" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "cartes" TEXT NOT NULL DEFAULT '[]',
    "corbeille" TEXT NOT NULL DEFAULT '[]',
    "favori" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Galerie_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Galerie_userId_nom_key" ON "Galerie"("userId", "nom");

