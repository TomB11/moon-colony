-- Good days in a row towards the exam at the end of the level, and the day it was passed.
ALTER TABLE colony
    ADD COLUMN exam_days integer NOT NULL DEFAULT 0 CHECK (exam_days >= 0),
    ADD COLUMN finished_day integer,
    ADD COLUMN finish_seen boolean NOT NULL DEFAULT false;
