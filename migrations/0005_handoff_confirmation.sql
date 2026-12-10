CREATE UNIQUE INDEX IF NOT EXISTS karma_events_once_per_recovery ON karma_events(user_id,report_id,reason);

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

    INSERT INTO karma_events(user_id, report_id, points, reason)
    VALUES (v_finder_id, v_found_report_id, 25, 'Successful item handoff')
    ON CONFLICT (user_id, report_id, reason) DO NOTHING;

    INSERT INTO notifications(user_id, report_id, match_id, kind, message)
    VALUES (v_finder_id, v_found_report_id, NEW.id, 'handoff_confirmed', 'The owner confirmed receipt. Your successful handoff earned 25 karma points.');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS matches_recovery_karma ON matches;
CREATE TRIGGER matches_recovery_karma
AFTER UPDATE OF status ON matches
FOR EACH ROW
EXECUTE FUNCTION award_finder_karma_on_recovery();

CREATE OR REPLACE FUNCTION notify_users_of_new_match()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE
  v_owner_id TEXT;
  v_finder_id TEXT;
  v_lost_title TEXT;
  v_found_title TEXT;
BEGIN
  SELECT l.user_id, f.user_id, l.title, f.title
    INTO v_owner_id, v_finder_id, v_lost_title, v_found_title
    FROM reports l
    JOIN reports f ON f.id = NEW.found_report_id
   WHERE l.id = NEW.lost_report_id;

  INSERT INTO notifications(user_id, report_id, match_id, kind, message)
  VALUES (v_owner_id, NEW.lost_report_id, NEW.id, 'match', 'A possible found-item match is available for your report. Sign in to review it.');

  INSERT INTO notifications(user_id, report_id, match_id, kind, message)
  VALUES (v_finder_id, NEW.found_report_id, NEW.id, 'match', 'A possible lost-item match is available for your found report. Sign in to review it.');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS matches_notify_users ON matches;
CREATE TRIGGER matches_notify_users
AFTER INSERT ON matches
FOR EACH ROW
EXECUTE FUNCTION notify_users_of_new_match();

-- A narrow, owner-checked security-definer lookup lets the verification route
-- compare a claimant's answers without making another user's private clues readable.
CREATE OR REPLACE FUNCTION owner_verification_clues(p_match_id BIGINT, p_owner_id TEXT)
RETURNS TABLE(match_status TEXT, clue_one TEXT, clue_two TEXT, clue_three TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.status, p.clue_one, p.clue_two, p.clue_three
    FROM app_65b30c43bfc96c5d.matches m
    JOIN app_65b30c43bfc96c5d.reports l ON l.id = m.lost_report_id
    JOIN app_65b30c43bfc96c5d.private_clues p ON p.report_id = m.found_report_id
   WHERE m.id = p_match_id
     AND l.user_id = p_owner_id
$$;

