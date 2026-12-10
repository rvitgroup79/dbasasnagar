-- The WhatsApp Channel: notices to be posted there by hand, and when and by whom they were posted.
ALTER TABLE "Notice" ADD COLUMN "viaChannel" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "channelPostedAt" TIMESTAMP(3),
ADD COLUMN "channelPostedById" TEXT;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_channelPostedById_fkey" FOREIGN KEY ("channelPostedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
