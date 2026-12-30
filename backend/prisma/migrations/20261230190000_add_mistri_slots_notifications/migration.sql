-- Add notification templates to Shop
ALTER TABLE "Shop" ADD COLUMN "notifBookingTemplate" TEXT,
ADD COLUMN "notifReminderTemplate" TEXT,
ADD COLUMN "notifCompleteTemplate" TEXT;

-- CreateTable Mistri
CREATE TABLE "Mistri" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isBlocked" BOOLEAN NOT NULL DEFAULT false,
    "startTime" TEXT NOT NULL DEFAULT '10:00',
    "endTime" TEXT NOT NULL DEFAULT '19:00',
    "breakStart" TEXT,
    "breakEnd" TEXT,
    "bufferMin" INTEGER NOT NULL DEFAULT 30,
    "bufferUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mistri_pkey" PRIMARY KEY ("id")
);

-- CreateTable MistriHoliday
CREATE TABLE "MistriHoliday" (
    "id" TEXT NOT NULL,
    "mistriId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MistriHoliday_pkey" PRIMARY KEY ("id")
);

-- TimeSlot becomes mistri-wise
DROP INDEX "TimeSlot_shopId_date_startTime_key";
ALTER TABLE "TimeSlot" ADD COLUMN "mistriId" TEXT;
CREATE UNIQUE INDEX "TimeSlot_mistriId_date_startTime_key" ON "TimeSlot"("mistriId", "date", "startTime");
CREATE INDEX "TimeSlot_shopId_date_idx" ON "TimeSlot"("shopId", "date");

-- Booking gets assigned mistri and extended time
ALTER TABLE "Booking" ADD COLUMN "mistriId" TEXT,
ADD COLUMN "extendedMin" INTEGER NOT NULL DEFAULT 0;

-- Notification gets category, scheduled send time and dedupe key
ALTER TABLE "Notification" ADD COLUMN "category" TEXT,
ADD COLUMN "sendAt" TIMESTAMP(3),
ADD COLUMN "dedupeKey" TEXT;
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");

-- Foreign keys
ALTER TABLE "Mistri" ADD CONSTRAINT "Mistri_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MistriHoliday" ADD CONSTRAINT "MistriHoliday_mistriId_fkey" FOREIGN KEY ("mistriId") REFERENCES "Mistri"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TimeSlot" ADD CONSTRAINT "TimeSlot_mistriId_fkey" FOREIGN KEY ("mistriId") REFERENCES "Mistri"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_mistriId_fkey" FOREIGN KEY ("mistriId") REFERENCES "Mistri"("id") ON DELETE SET NULL ON UPDATE CASCADE;
