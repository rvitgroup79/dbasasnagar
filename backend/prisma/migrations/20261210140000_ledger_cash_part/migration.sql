-- Accounts: how much of an entry paid both ways ("UPI/Cash") was cash. The rest is bank. NULL: not given.
ALTER TABLE "LedgerEntry" ADD COLUMN "cashAmount" INTEGER;
