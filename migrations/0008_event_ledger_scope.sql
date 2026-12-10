ALTER TABLE notification_events RENAME COLUMN user_id TO recipient_id;
ALTER TABLE karma_awards RENAME COLUMN user_id TO beneficiary_id;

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
    SELECT f.user_id, f.report_id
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
