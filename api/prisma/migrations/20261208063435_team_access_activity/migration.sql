-- CreateEnum
CREATE TYPE "AccessLevel" AS ENUM ('ALL', 'ORGANIZATION', 'TEAM', 'SELF');

-- AlterEnum
ALTER TYPE "PaymentMode" ADD VALUE 'EMI';

-- AlterTable
ALTER TABLE "Conversion" ADD COLUMN     "batchStartDate" TIMESTAMP(3),
ADD COLUMN     "emiCount" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accessLevel" "AccessLevel" NOT NULL DEFAULT 'TEAM',
ADD COLUMN     "lastActiveAt" TIMESTAMP(3),
ADD COLUMN     "workEnd" TEXT NOT NULL DEFAULT '22:00',
ADD COLUMN     "workStart" TEXT NOT NULL DEFAULT '09:00';

-- CreateTable
CREATE TABLE "WorkSchedule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "off" BOOLEAN NOT NULL DEFAULT false,
    "setById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InactivityEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "inactiveSince" TIMESTAMP(3) NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "minutes" INTEGER,

    CONSTRAINT "InactivityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "enquiryId" TEXT,
    "subjectUserId" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkSchedule_userId_date_key" ON "WorkSchedule"("userId", "date");

-- CreateIndex
CREATE INDEX "InactivityEvent_userId_inactiveSince_idx" ON "InactivityEvent"("userId", "inactiveSince");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "WorkSchedule" ADD CONSTRAINT "WorkSchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InactivityEvent" ADD CONSTRAINT "InactivityEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Default access by role; old EMI_n payment modes become EMI + count
UPDATE "User" SET "accessLevel" = 'ALL' WHERE role IN ('SUPER_ADMIN','ADMIN');
UPDATE "User" SET "accessLevel" = 'SELF' WHERE role IN ('SALES_EXECUTIVE','SALES_INTERN');
