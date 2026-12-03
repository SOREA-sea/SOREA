-- CreateTable
CREATE TABLE "WheelSpinnerRoue" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "roue" TEXT NOT NULL,
    "attente" TEXT,
    "verrouJour" TEXT,
    "verrouResultat" TEXT,
    "themesSortis" TEXT NOT NULL DEFAULT '{}',
    "couleur" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WheelSpinnerRoue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WheelSpinnerPreference" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "favori" TEXT,
    "defisSortis" TEXT NOT NULL DEFAULT '{}',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WheelSpinnerPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "WheelSpinnerRoue_userId_roue_key" ON "WheelSpinnerRoue"("userId", "roue");

-- CreateIndex
CREATE UNIQUE INDEX "WheelSpinnerPreference_userId_key" ON "WheelSpinnerPreference"("userId");

