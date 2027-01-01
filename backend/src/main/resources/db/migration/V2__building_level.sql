-- Buildings saved before upgrades existed are at level 1.
ALTER TABLE placed_building ADD COLUMN level integer NOT NULL DEFAULT 1 CHECK (level >= 1);
