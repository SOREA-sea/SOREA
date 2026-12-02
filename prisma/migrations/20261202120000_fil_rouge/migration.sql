-- CreateTable
CREATE TABLE "FilRouge" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "cle" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "objectif" TEXT,
    "etapes" TEXT NOT NULL,
    "favori" BOOLEAN NOT NULL DEFAULT false,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FilRouge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FilRougeJour" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "filRougeId" INTEGER NOT NULL,
    "jour" TEXT NOT NULL,
    CONSTRAINT "FilRougeJour_filRougeId_fkey" FOREIGN KEY ("filRougeId") REFERENCES "FilRouge" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FilRougeEngagement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "filRougeCle" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "objectif" TEXT,
    "debut" TEXT NOT NULL,
    "renouvellement" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FilRougeEngagement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FilRougeMedaille" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    CONSTRAINT "FilRougeMedaille_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FilRougeParcours" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "filRougeCle" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "etapes" TEXT NOT NULL,
    "termines" INTEGER NOT NULL DEFAULT 0,
    "dernierJeuTermine" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FilRougeParcours_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "FilRouge_userId_cle_key" ON "FilRouge"("userId", "cle");

-- CreateIndex
CREATE UNIQUE INDEX "FilRougeJour_filRougeId_jour_key" ON "FilRougeJour"("filRougeId", "jour");

-- CreateIndex
CREATE UNIQUE INDEX "FilRougeEngagement_userId_key" ON "FilRougeEngagement"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FilRougeMedaille_userId_date_key" ON "FilRougeMedaille"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "FilRougeParcours_userId_key" ON "FilRougeParcours"("userId");

