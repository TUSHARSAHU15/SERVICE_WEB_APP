-- OTP login: device binding on User
ALTER TABLE "User" ADD COLUMN "deviceId" TEXT;

-- Shop SMS plan
ALTER TABLE "Shop" ADD COLUMN "planActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "smsMonthlyLimit" INTEGER NOT NULL DEFAULT 150;

-- Booking: one confirm SMS flag, 10-minute auto-reassign fields
ALTER TABLE "Booking" ADD COLUMN "smsSent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "reassignAt" TIMESTAMP(3),
ADD COLUMN "triedShopIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
UPDATE "Booking" SET "triedShopIds" = ARRAY["shopId"];

-- OTP codes
CREATE TABLE "OtpCode" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OtpCode_phone_createdAt_idx" ON "OtpCode"("phone", "createdAt");

-- Platform settings (SMS/WhatsApp channel and provider keys)
CREATE TABLE "PlatformSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
);
