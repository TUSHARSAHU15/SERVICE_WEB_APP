-- Add the missing unique index for mistri holidays (mistriId + date).
DELETE FROM "MistriHoliday" a
USING "MistriHoliday" b
WHERE a."mistriId" = b."mistriId" AND a."date" = b."date" AND a."ctid" < b."ctid";

CREATE UNIQUE INDEX "MistriHoliday_mistriId_date_key" ON "MistriHoliday"("mistriId", "date");
