-- A member's date of birth: asked for on the registration form. Empty for members who registered before.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "dateOfBirth" DATE;
