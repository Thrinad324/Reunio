ALTER TABLE report_search_index RENAME COLUMN user_id TO reporter_id;
ALTER TABLE verification_clue_lookup RENAME COLUMN user_id TO contributor_id;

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
  INSERT INTO report_search_index(report_id,reporter_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at)
  VALUES(NEW.id,NEW.user_id,NEW.type,NEW.category,NEW.title,NEW.description,NEW.visual_description,NEW.location_name,NEW.occurred_at,NEW.status,NEW.created_at)
  ON CONFLICT(report_id) DO UPDATE SET
    reporter_id=EXCLUDED.reporter_id,type=EXCLUDED.type,category=EXCLUDED.category,title=EXCLUDED.title,
    description=EXCLUDED.description,visual_description=EXCLUDED.visual_description,
    location_name=EXCLUDED.location_name,occurred_at=EXCLUDED.occurred_at,status=EXCLUDED.status,
    created_at=EXCLUDED.created_at;
  RETURN NEW;
END;
$$;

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
  INSERT INTO verification_clue_lookup(report_id,contributor_id,clue_one,clue_two,clue_three)
  VALUES(NEW.report_id,NEW.user_id,NEW.clue_one,NEW.clue_two,NEW.clue_three)
  ON CONFLICT(report_id) DO UPDATE SET
    contributor_id=EXCLUDED.contributor_id,clue_one=EXCLUDED.clue_one,clue_two=EXCLUDED.clue_two,clue_three=EXCLUDED.clue_three;
  RETURN NEW;
END;
$$;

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
     AND l.reporter_id = p_owner_id
$$;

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
  SELECT l.reporter_id, f.reporter_id
    INTO v_owner_id, v_finder_id
    FROM report_search_index l
    JOIN report_search_index f ON f.report_id = NEW.found_report_id
   WHERE l.report_id = NEW.lost_report_id;

  INSERT INTO notification_events(recipient_id, report_id, match_id, kind, message)
  VALUES (v_owner_id, NEW.lost_report_id, NEW.id, 'match', 'A possible found-item match is available for your report. Sign in to review it.');
  INSERT INTO notification_events(recipient_id, report_id, match_id, kind, message)
  VALUES (v_finder_id, NEW.found_report_id, NEW.id, 'match', 'A possible lost-item match is available for your found report. Sign in to review it.');
  RETURN NEW;
END;
$$;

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
    SELECT f.reporter_id, f.report_id
      INTO v_finder_id, v_found_report_id
      FROM report_search_index l
      JOIN report_search_index f ON f.report_id = NEW.found_report_id
     WHERE l.report_id = NEW.lost_report_id;
    INSERT INTO karma_awards(beneficiary_id, report_id, match_id, points, reason)
    VALUES (v_finder_id, v_found_report_id, NEW.id, 25, 'Successful item handoff')
    ON CONFLICT (match_id, beneficiary_id, reason) DO NOTHING;
    INSERT INTO notification_events(recipient_id, report_id, match_id, kind, message)
    VALUES (v_finder_id, v_found_report_id, NEW.id, 'handoff_confirmed', 'The owner confirmed receipt. Your successful handoff earned 25 karma points.');
  END IF;
  RETURN NEW;
END;
$$;
