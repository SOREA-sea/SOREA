-- Rattrapage : colonnes et tables ajoutées au schéma par « prisma db push » sans migration.
-- Sans elle, une base neuve (en ligne) serait incomplète. Déjà présente dans la base locale :
-- marquée appliquée avec « prisma migrate resolve --applied ».
-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "customerFirstName" TEXT;
ALTER TABLE "Payment" ADD COLUMN "customerLastName" TEXT;

-- AlterTable
ALTER TABLE "PeriodHistory" ADD COLUMN "endDate" DATETIME;

-- AlterTable
ALTER TABLE "SymptomLog" ADD COLUMN "note" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "customMoods" TEXT;
ALTER TABLE "User" ADD COLUMN "customPhysicalSymptoms" TEXT;
ALTER TABLE "User" ADD COLUMN "healthConsentAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "healthConsentWithdrawnAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "passwordResetExpiry" DATETIME;
ALTER TABLE "User" ADD COLUMN "passwordResetTokenHash" TEXT;
ALTER TABLE "User" ADD COLUMN "stripeCustomerId" TEXT;
ALTER TABLE "User" ADD COLUMN "stripeSubscriptionId" TEXT;
ALTER TABLE "User" ADD COLUMN "subscriptionStatus" TEXT;
ALTER TABLE "User" ADD COLUMN "trialEndsAt" DATETIME;

-- AlterTable
ALTER TABLE "UserSession" ADD COLUMN "userAgent" TEXT;

-- CreateTable
CREATE TABLE "CycleDay" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "ovulationTest" BOOLEAN NOT NULL DEFAULT false,
    "intercourse" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CycleDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_GameProduct" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "price" REAL NOT NULL DEFAULT 0.50,
    "type" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isPurchased" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "images" TEXT,
    "imagesCount" INTEGER,
    "buyerId" INTEGER,
    "buyerFirstName" TEXT,
    "buyerLastName" TEXT,
    CONSTRAINT "GameProduct_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_GameProduct" ("createdAt", "id", "isActive", "price", "text", "title", "type", "updatedAt") SELECT "createdAt", "id", "isActive", "price", "text", "title", "type", "updatedAt" FROM "GameProduct";
DROP TABLE "GameProduct";
ALTER TABLE "new_GameProduct" RENAME TO "GameProduct";
CREATE TABLE "new_MenstrualProfile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "cycleLength" INTEGER NOT NULL DEFAULT 28,
    "periodLength" INTEGER NOT NULL DEFAULT 5,
    "lastPeriodStartDate" DATETIME,
    "situation" TEXT,
    "pregnancyStartDate" DATETIME,
    "deliveryDate" DATETIME,
    "breastfeeding" BOOLEAN NOT NULL DEFAULT false,
    "discreetMode" BOOLEAN,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MenstrualProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_MenstrualProfile" ("createdAt", "cycleLength", "id", "isActive", "lastPeriodStartDate", "periodLength", "updatedAt", "userId") SELECT "createdAt", "cycleLength", "id", "isActive", "lastPeriodStartDate", "periodLength", "updatedAt", "userId" FROM "MenstrualProfile";
DROP TABLE "MenstrualProfile";
ALTER TABLE "new_MenstrualProfile" RENAME TO "MenstrualProfile";
CREATE UNIQUE INDEX "MenstrualProfile_userId_key" ON "MenstrualProfile"("userId");
CREATE TABLE "new_ShopProduct" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" REAL NOT NULL,
    "stockQuantity" INTEGER NOT NULL DEFAULT 0,
    "imageUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "supplierId" INTEGER,
    "buyerId" INTEGER,
    "buyerFirstName" TEXT,
    "buyerLastName" TEXT,
    CONSTRAINT "ShopProduct_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ShopProduct_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ShopProduct" ("createdAt", "description", "id", "imageUrl", "isActive", "name", "price", "stockQuantity", "supplierId", "updatedAt") SELECT "createdAt", "description", "id", "imageUrl", "isActive", "name", "price", "stockQuantity", "supplierId", "updatedAt" FROM "ShopProduct";
DROP TABLE "ShopProduct";
ALTER TABLE "new_ShopProduct" RENAME TO "ShopProduct";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "CycleDay_userId_day_key" ON "CycleDay"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "User_stripeSubscriptionId_key" ON "User"("stripeSubscriptionId");

