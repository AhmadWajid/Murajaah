-- Existing marks cover the whole ayah.
ALTER TABLE mistakes ADD COLUMN IF NOT EXISTS word_positions INTEGER[];
