-- Notices by email: whether a notice was emailed, and which channel each broadcast went out on.
-- Broadcasts recorded before this were all on WhatsApp.
CREATE TYPE "BroadcastChannel" AS ENUM ('WHATSAPP', 'EMAIL');
ALTER TABLE "Notice" ADD COLUMN "viaEmail" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WhatsAppBroadcast" ADD COLUMN "channel" "BroadcastChannel" NOT NULL DEFAULT 'WHATSAPP';
