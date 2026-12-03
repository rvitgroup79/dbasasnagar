-- AlterEnum
ALTER TYPE "MemberStatus" ADD VALUE 'ARCHIVED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "archiveReason" TEXT,
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "archivedById" TEXT,
ADD COLUMN     "statusBeforeArchive" "MemberStatus";

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
