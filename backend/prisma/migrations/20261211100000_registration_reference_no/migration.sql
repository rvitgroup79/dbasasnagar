-- A new registration gets a reference number (REF/0001); the Bar member ID (BAM/0001) now comes with the
-- President's final approval. Numbers already given stay as they are.
ALTER TABLE "User" ADD COLUMN "registrationNo" INTEGER;
CREATE UNIQUE INDEX "User_registrationNo_key" ON "User"("registrationNo");
