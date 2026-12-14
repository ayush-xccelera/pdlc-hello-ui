-- Guestbook messages. Forward only: add 002_... for changes, never edit this file.
CREATE TABLE IF NOT EXISTS messages (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60), message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 500), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS messages_created_at_idx ON messages (created_at DESC);
