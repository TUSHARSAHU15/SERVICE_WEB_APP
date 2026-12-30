-- Add PIN login hash to User
ALTER TABLE "User" ADD COLUMN "pinHash" TEXT;
