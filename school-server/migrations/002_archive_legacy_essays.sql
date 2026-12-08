-- Preserve legacy essay questions for audit/history; never rewrite old attempt snapshots or scores.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='questions' AND column_name='type') THEN
    IF EXISTS (SELECT 1 FROM questions WHERE type='essay') THEN
      CREATE TABLE IF NOT EXISTS legacy_essay_questions (LIKE questions INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
      INSERT INTO legacy_essay_questions SELECT * FROM questions WHERE type='essay' ON CONFLICT DO NOTHING;
      DELETE FROM room_questions WHERE question_id IN (SELECT id FROM questions WHERE type='essay');
      DELETE FROM questions WHERE type='essay';
    END IF;
  END IF;
END $$;
