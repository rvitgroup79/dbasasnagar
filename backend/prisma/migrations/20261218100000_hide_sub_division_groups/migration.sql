-- Hide the two Sub Division groups from Admin → Judicial Officers → Add officer (Group list).
-- Their officers stay as they are. To offer a group again:
--   UPDATE "CourtGroup" SET "active" = true WHERE "name" = 'Sub Division, Kharar';
UPDATE "CourtGroup" SET "active" = false WHERE "name" IN ('Sub Division, Dera Bassi', 'Sub Division, Kharar');
