-- Cross-user system events are server-only tables. API routes always filter by req.user.id.
CREATE TABLE IF NOT EXISTS notification_events (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  report_id BIGINT REFERENCES reports(id) ON DELETE CASCADE,
  match_id BIGINT REFERENCES matches(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_events_user_idx ON notification_events(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS karma_awards (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  report_id BIGINT REFERENCES reports(id) ON DELETE SET NULL,
  match_id BIGINT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(match_id, user_id, reason)
);

-- The previous triggers wrote into tables protected by per-user write policies.
-- Replace them with private, server-only event tables to preserve the RLS boundary.
DROP TRIGGER IF EXISTS matches_notify_users ON matches;
DROP FUNCTION IF EXISTS notify_users_of_new_match();
DROP TRIGGER IF EXISTS matches_recovery_karma ON matches;
DROP FUNCTION IF EXISTS award_finder_karma_on_recovery();

CREATE OR REPLACE FUNCTION notify_users_of_new_match()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE
  v_owner_id TEXT;
  v_finder_id TEXT;
BEGIN
  SELECT l.user_id, f.user_id
    INTO v_owner_id, v_finder_id
    FROM reports l
    JOIN reports f ON f.id = NEW.found_report_id
   WHERE l.id = NEW.lost_report_id;

  INSERT INTO notification_events(user_id, report_id, match_id, kind, message)
  VALUES (v_owner_id, NEW.lost_report_id, NEW.id, 'match', 'A possible found-item match is available for your report. Sign in to review it.');

  INSERT INTO notification_events(user_id, report_id, match_id, kind, message)
  VALUES (v_finder_id, NEW.found_report_id, NEW.id, 'match', 'A possible lost-item match is available for your found report. Sign in to review it.');

  RETURN NEW;
END;
$$;

CREATE TRIGGER matches_notify_users
AFTER INSERT ON matches
FOR EACH ROW
EXECUTE FUNCTION notify_users_of_new_match();

CREATE OR REPLACE FUNCTION award_finder_karma_on_recovery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE
  v_finder_id TEXT;
  v_found_report_id BIGINT;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'recovered' THEN
    SELECT f.user_id, f.id
      INTO v_finder_id, v_found_report_id
      FROM reports l
      JOIN reports f ON f.id = NEW.found_report_id
     WHERE l.id = NEW.lost_report_id;

    INSERT INTO karma_awards(user_id, report_id, match_id, points, reason)
    VALUES (v_finder_id, v_found_report_id, NEW.id, 25, 'Successful item handoff')
    ON CONFLICT (match_id, user_id, reason) DO NOTHING;

    INSERT INTO notification_events(user_id, report_id, match_id, kind, message)
    VALUES (v_finder_id, v_found_report_id, NEW.id, 'handoff_confirmed', 'The owner confirmed receipt. Your successful handoff earned 25 karma points.');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER matches_recovery_karma
AFTER UPDATE OF status ON matches
FOR EACH ROW
EXECUTE FUNCTION award_finder_karma_on_recovery();
