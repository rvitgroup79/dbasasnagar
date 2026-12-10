-- Renewals of expired memberships, paid from the public Online Payment page and verified by the Treasurer.
ALTER TABLE "Payment" ADD COLUMN "forRenewal" BOOLEAN NOT NULL DEFAULT false;
