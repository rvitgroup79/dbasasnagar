-- Admin → Send to WhatsApp: messages sent from the Bar office's own WhatsApp, and who got each one.
-- New tables only; nothing existing changes.

-- CreateEnum
CREATE TYPE "WhatsAppSendStatus" AS ENUM ('SENDING', 'SENT', 'PARTIAL', 'FAILED', 'STOPPED');

-- CreateEnum
CREATE TYPE "WhatsAppRecipientStatus" AS ENUM ('WAITING', 'SENT', 'NO_WHATSAPP', 'FAILED');

-- CreateTable
CREATE TABLE "WhatsAppSend" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "fileName" TEXT,
    "filePath" TEXT,
    "audience" TEXT NOT NULL,
    "status" "WhatsAppSendStatus" NOT NULL DEFAULT 'SENDING',
    "error" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "WhatsAppSend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppSendRecipient" (
    "id" TEXT NOT NULL,
    "sendId" TEXT NOT NULL,
    "userId" TEXT,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "status" "WhatsAppRecipientStatus" NOT NULL DEFAULT 'WAITING',
    "error" TEXT,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "WhatsAppSendRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WhatsAppSend_createdAt_idx" ON "WhatsAppSend"("createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppSendRecipient_sendId_status_idx" ON "WhatsAppSendRecipient"("sendId", "status");

-- AddForeignKey
ALTER TABLE "WhatsAppSend" ADD CONSTRAINT "WhatsAppSend_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppSendRecipient" ADD CONSTRAINT "WhatsAppSendRecipient_sendId_fkey" FOREIGN KEY ("sendId") REFERENCES "WhatsAppSend"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppSendRecipient" ADD CONSTRAINT "WhatsAppSendRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

