CREATE TABLE colony (
    id                    uuid PRIMARY KEY,
    day                   integer          NOT NULL,
    money                 double precision NOT NULL CHECK (money >= 0),
    colonists             integer          NOT NULL CHECK (colonists >= 0),
    grid                  integer          NOT NULL CHECK (grid % 2 = 1),
    shortage_penalty      double precision NOT NULL,
    days_without_shortage integer          NOT NULL,
    created_at            timestamptz      NOT NULL DEFAULT now(),
    updated_at            timestamptz      NOT NULL DEFAULT now()
);

-- Plots are counted from the centre: City Hall is at (0, 0), so nothing moves when the dome grows.
CREATE TABLE placed_building (
    colony_id uuid    NOT NULL REFERENCES colony (id) ON DELETE CASCADE,
    plot_row  integer NOT NULL,
    plot_col  integer NOT NULL,
    type      text    NOT NULL,
    PRIMARY KEY (colony_id, plot_row, plot_col)
);
