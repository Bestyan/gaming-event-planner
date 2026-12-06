CREATE TABLE rounds (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500),
  playing_time text NOT NULL CHECK (char_length(playing_time) BETWEEN 1 AND 50),
  min_players smallint NOT NULL CHECK (min_players BETWEEN 2 AND 99),
  max_players smallint NOT NULL CHECK (max_players BETWEEN 2 AND 99),
  responsible text NOT NULL CHECK (char_length(responsible) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (min_players <= max_players)
);

CREATE UNIQUE INDEX rounds_name_unique ON rounds (lower(name));

-- Registration order is the identity order: the first max_players entries are players,
-- the rest form the waitlist. This makes rebalancing implicit and race-free.
CREATE TABLE round_registrations (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  round_id integer NOT NULL REFERENCES rounds (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  comment text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX round_registrations_name_unique ON round_registrations (round_id, lower(name));

CREATE TABLE lists (
  key text PRIMARY KEY CHECK (key IN ('mario-kart', 'pizza')),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  registrations_open boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO lists (key) VALUES ('mario-kart'), ('pizza');

CREATE TABLE list_entries (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  list_key text NOT NULL REFERENCES lists (key),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX list_entries_name_unique ON list_entries (list_key, lower(name));
