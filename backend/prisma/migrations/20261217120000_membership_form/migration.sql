-- New registrations start by filling the membership form online (FORM_PENDING): the applicant signs in,
-- gives the form's details, uploads a photo and four documents, accepts the undertaking and submits it.
-- Only then does the registration go to the Secretary (PENDING). Registrations already in progress keep their status.

-- AlterEnum
ALTER TYPE "MemberStatus" ADD VALUE 'FORM_PENDING' BEFORE 'PENDING';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "aadhaarDoc" TEXT,
ADD COLUMN "lawDegreeDoc" TEXT,
ADD COLUMN "copDoc" TEXT,
ADD COLUMN "fatherName" TEXT,
ADD COLUMN "formSubmittedAt" TIMESTAMP(3);
