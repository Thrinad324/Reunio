-- Stop exposing the full reports table to anonymous database reads.
-- A narrow internal index supports the public-safe listing and matching routes.
ALTER TABLE reports DROP COLUMN IF EXISTS private_clue;
ALTER TABLE recovery_tokens DROP COLUMN IF EXISTS appointment_at;

CREATE TABLE IF NOT EXISTS report_search_index (
  report_id BIGINT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  visual_description TEXT NOT NULL DEFAULT '',
  location_name TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS report_search_index_type_status_created_idx ON report_search_index(type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS report_search_index_user_idx ON report_search_index(user_id, created_at DESC);

INSERT INTO report_search_index(report_id,user_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at)
SELECT id,user_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at
FROM reports
ON CONFLICT(report_id) DO UPDATE SET
  user_id=EXCLUDED.user_id,type=EXCLUDED.type,category=EXCLUDED.category,title=EXCLUDED.title,
  description=EXCLUDED.description,visual_description=EXCLUDED.visual_description,
  location_name=EXCLUDED.location_name,occurred_at=EXCLUDED.occurred_at,status=EXCLUDED.status,
  created_at=EXCLUDED.created_at;

CREATE OR REPLACE FUNCTION sync_report_search_index()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM report_search_index WHERE report_id=OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO report_search_index(report_id,user_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at)
  VALUES(NEW.id,NEW.user_id,NEW.type,NEW.category,NEW.title,NEW.description,NEW.visual_description,NEW.location_name,NEW.occurred_at,NEW.status,NEW.created_at)
  ON CONFLICT(report_id) DO UPDATE SET
    user_id=EXCLUDED.user_id,type=EXCLUDED.type,category=EXCLUDED.category,title=EXCLUDED.title,
    description=EXCLUDED.description,visual_description=EXCLUDED.visual_description,
    location_name=EXCLUDED.location_name,occurred_at=EXCLUDED.occurred_at,status=EXCLUDED.status,
    created_at=EXCLUDED.created_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reports_sync_search_index ON reports;
CREATE TRIGGER reports_sync_search_index
AFTER INSERT OR UPDATE OR DELETE ON reports
FOR EACH ROW
EXECUTE FUNCTION sync_report_search_index();

-- Private clues remain owner-scoped in private_clues. This internal mirror is
-- queried only by the authenticated verification route for a matched owner.
CREATE TABLE IF NOT EXISTS verification_clue_lookup (
  report_id BIGINT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  clue_one TEXT NOT NULL,
  clue_two TEXT NOT NULL,
  clue_three TEXT NOT NULL
);

INSERT INTO verification_clue_lookup(report_id,user_id,clue_one,clue_two,clue_three)
SELECT report_id,user_id,clue_one,clue_two,clue_three FROM private_clues
ON CONFLICT(report_id) DO UPDATE SET
  user_id=EXCLUDED.user_id,clue_one=EXCLUDED.clue_one,clue_two=EXCLUDED.clue_two,clue_three=EXCLUDED.clue_three;

CREATE OR REPLACE FUNCTION sync_verification_clue_lookup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM verification_clue_lookup WHERE report_id=OLD.report_id;
    RETURN OLD;
  END IF;
  INSERT INTO verification_clue_lookup(report_id,user_id,clue_one,clue_two,clue_three)
  VALUES(NEW.report_id,NEW.user_id,NEW.clue_one,NEW.clue_two,NEW.clue_three)
  ON CONFLICT(report_id) DO UPDATE SET
    user_id=EXCLUDED.user_id,clue_one=EXCLUDED.clue_one,clue_two=EXCLUDED.clue_two,clue_three=EXCLUDED.clue_three;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS private_clues_sync_lookup ON private_clues;
CREATE TRIGGER private_clues_sync_lookup
AFTER INSERT OR UPDATE OR DELETE ON private_clues
FOR EACH ROW
EXECUTE FUNCTION sync_verification_clue_lookup();

CREATE OR REPLACE FUNCTION owner_verification_clues(p_match_id BIGINT, p_owner_id TEXT)
RETURNS TABLE(match_status TEXT, clue_one TEXT, clue_two TEXT, clue_three TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT m.status, p.clue_one, p.clue_two, p.clue_three
    FROM app_65b30c43bfc96c5d.matches m
    JOIN app_65b30c43bfc96c5d.report_search_index l ON l.report_id = m.lost_report_id
    JOIN app_65b30c43bfc96c5d.verification_clue_lookup p ON p.report_id = m.found_report_id
   WHERE m.id = p_match_id
     AND l.user_id = p_owner_id
$$;
