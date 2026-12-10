-- Send to WhatsApp: a message can also go to a WhatsApp group, which has an ID instead of a mobile number.
-- AlterTable
ALTER TABLE "WhatsAppSendRecipient" ADD COLUMN     "groupId" TEXT,
ALTER COLUMN "mobile" DROP NOT NULL;

