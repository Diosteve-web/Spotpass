ALTER TYPE "PayoutStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

CREATE TABLE "PayoutAccount" (
  "id" UUID NOT NULL,
  "organizerId" UUID NOT NULL,
  "bankCode" TEXT NOT NULL,
  "bankName" TEXT NOT NULL,
  "accountNumber" TEXT NOT NULL,
  "accountName" TEXT NOT NULL,
  "verifiedAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayoutAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PayoutAccount_organizerId_key" ON "PayoutAccount"("organizerId");

ALTER TABLE "PayoutAccount"
ADD CONSTRAINT "PayoutAccount_organizerId_fkey"
FOREIGN KEY ("organizerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
