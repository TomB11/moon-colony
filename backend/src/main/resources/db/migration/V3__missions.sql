-- Games saved before missions existed start with the first one and are paid for what already stands.
ALTER TABLE colony
    ADD COLUMN mission integer NOT NULL DEFAULT 0 CHECK (mission >= 0),
    ADD COLUMN emergency_used boolean NOT NULL DEFAULT false;
