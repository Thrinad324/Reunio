-- Additional owner-scoped, admin and operational helpers.
CREATE OR REPLACE FUNCTION reserve_found_verification_attempt(p_found_report_id BIGINT,p_limit INTEGER)
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO found_report_verification_limits(found_report_id,attempts_used,locked_at)
  VALUES(p_found_report_id,1,CASE WHEN p_limit<=1 THEN now() ELSE NULL END)
  ON CONFLICT(found_report_id) DO UPDATE
    SET attempts_used=found_report_verification_limits.attempts_used+1,
        locked_at=CASE WHEN found_report_verification_limits.attempts_used+1>=p_limit THEN now() ELSE NULL END,
        updated_at=now()
    WHERE found_report_verification_limits.attempts_used < p_limit
      AND found_report_verification_limits.locked_at IS NULL
  RETURNING attempts_used;
$$;

CREATE OR REPLACE FUNCTION user_notifications(p_user_id TEXT)
RETURNS TABLE(source TEXT,id TEXT,kind TEXT,message TEXT,read_at TIMESTAMPTZ,created_at TIMESTAMPTZ)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT items.source,items.id,items.kind,items.message,items.read_at,items.created_at
    FROM (
      SELECT 'event'::text AS source,e.id::text AS id,e.kind,e.message,e.read_at,e.created_at
        FROM notification_events e WHERE e.recipient_id=p_user_id
      UNION ALL
      SELECT 'notification'::text AS source,n.id::text AS id,n.kind,n.message,n.read_at,n.created_at
        FROM notifications n WHERE n.user_id=p_user_id
    ) items
   ORDER BY items.created_at DESC
   LIMIT 50;
$$;

CREATE OR REPLACE FUNCTION mark_notification_read(p_user_id TEXT,p_source TEXT,p_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_id BIGINT;
BEGIN
  IF p_source='event' THEN
    UPDATE notification_events SET read_at=COALESCE(read_at,now())
     WHERE id=p_id AND recipient_id=p_user_id RETURNING id INTO v_id;
  ELSIF p_source='notification' THEN
    UPDATE notifications SET read_at=COALESCE(read_at,now())
     WHERE id=p_id AND user_id=p_user_id RETURNING id INTO v_id;
  ELSE
    RETURN false;
  END IF;
  RETURN v_id IS NOT NULL;
END;
$$;

CREATE OR REPLACE FUNCTION user_preferences_for(p_user_id TEXT)
RETURNS TABLE(email_matches BOOLEAN,email_status BOOLEAN)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT COALESCE(p.email_matches,true),COALESCE(p.email_status,true)
    FROM (SELECT p_user_id AS user_id) u
    LEFT JOIN user_preferences p ON p.user_id=u.user_id;
$$;

CREATE OR REPLACE FUNCTION save_user_preferences(p_user_id TEXT,p_email_matches BOOLEAN,p_email_status BOOLEAN)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO user_preferences(user_id,email_matches,email_status,updated_at)
  VALUES(p_user_id,p_email_matches,p_email_status,now())
  ON CONFLICT(user_id) DO UPDATE SET
    email_matches=EXCLUDED.email_matches,email_status=EXCLUDED.email_status,updated_at=now()
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION save_terms_acceptance(p_user_id TEXT,p_version TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO terms_acceptances(user_id,version)
  VALUES(p_user_id,p_version)
  ON CONFLICT(user_id,version) DO NOTHING
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION save_photo_consent(
  p_user_id TEXT,p_report_id BIGINT,p_version TEXT,p_storage_consent BOOLEAN,p_ai_consent BOOLEAN
)
RETURNS BIGINT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO photo_consents(user_id,report_id,version,storage_consent,ai_consent)
  VALUES(p_user_id,p_report_id,p_version,p_storage_consent,p_ai_consent)
  RETURNING id;
$$;

CREATE OR REPLACE FUNCTION admin_overview_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_counts JSONB; v_recent JSONB; v_flags JSONB; v_locks BIGINT;
BEGIN
  SELECT jsonb_build_object(
    'reports',count(*),
    'open',count(*) FILTER(WHERE r.status='open'),
    'matched',count(*) FILTER(WHERE r.status='matched'),
    'verified',count(*) FILTER(WHERE r.status='verified'),
    'recovered',count(*) FILTER(WHERE r.status='recovered')
  ) INTO v_counts FROM reports r;

  SELECT COALESCE(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO v_recent
    FROM (
      SELECT r.id,r.type,
        CASE WHEN r.category=ANY(ARRAY['ID Card','Wallet / Purse','Bank Card','Debit Card','Credit Card','Passport','Aadhaar','Driving Licence','License'])
          THEN 'Sensitive item' ELSE r.title END AS title,
        r.category,
        CASE WHEN r.category=ANY(ARRAY['ID Card','Wallet / Purse','Bank Card','Debit Card','Credit Card','Passport','Aadhaar','Driving Licence','License'])
          THEN 'Restricted' ELSE r.location_name END AS location_name,
        r.status,r.created_at,r.is_hidden
      FROM reports r ORDER BY r.created_at DESC LIMIT 20
    ) x;

  SELECT COALESCE(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO v_flags
    FROM (
      SELECT * FROM admin_report_flags() WHERE status='open' LIMIT 50
    ) x;
  SELECT count(*) INTO v_locks FROM found_report_verification_limits WHERE locked_at IS NOT NULL;

  RETURN jsonb_build_object(
    'counts',v_counts,'recent',v_recent,'flags',v_flags,
    'verification_locks',v_locks,
    'matching_queue', (SELECT count(*) FROM matching_queue),
    'audit_events_24h', (SELECT count(*) FROM audit_events WHERE created_at>now()-interval '24 hours'),
    'rate_limit_hits_24h', (SELECT count(*) FROM user_action_limits WHERE updated_at>now()-interval '24 hours')
  );
END;
$$;

CREATE OR REPLACE FUNCTION moderate_report(p_report_id BIGINT,p_action TEXT)
RETURNS TABLE(photo_key TEXT,photo_thumb_key TEXT,ok BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  IF p_action='hide' OR p_action='restore' THEN
    UPDATE reports SET is_hidden=(p_action='hide'),updated_at=now()
     WHERE id=p_report_id
     RETURNING reports.photo_key,reports.photo_thumb_key,true
       INTO photo_key,photo_thumb_key,ok;
  ELSIF p_action='delete' THEN
    DELETE FROM reports WHERE id=p_report_id
     RETURNING reports.photo_key,reports.photo_thumb_key,true
       INTO photo_key,photo_thumb_key,ok;
  ELSE
    RETURN QUERY SELECT NULL::text,NULL::text,false;
    RETURN;
  END IF;
  IF ok IS NULL THEN RETURN QUERY SELECT NULL::text,NULL::text,false; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION report_has_active_match(p_report_id BIGINT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT EXISTS(SELECT 1 FROM matches WHERE (lost_report_id=p_report_id OR found_report_id=p_report_id)
    AND status IN ('suggested','accepted','verified'));
$$;

CREATE OR REPLACE FUNCTION withdraw_report_for_owner(p_report_id BIGINT,p_owner_id TEXT)
RETURNS TABLE(photo_key TEXT,photo_thumb_key TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_reporter TEXT; v_lost_id BIGINT; v_found_id BIGINT; v_photo TEXT; v_thumb TEXT;
BEGIN
  SELECT r.photo_key,r.photo_thumb_key INTO v_photo,v_thumb
    FROM reports r WHERE r.id=p_report_id AND r.user_id=p_owner_id;
  IF NOT FOUND THEN RETURN; END IF;
  FOR v_reporter IN
    SELECT DISTINCT other.reporter_id
      FROM matches m
      JOIN report_search_index mine ON mine.report_id IN (m.lost_report_id,m.found_report_id)
      JOIN report_search_index other ON other.report_id=CASE WHEN mine.report_id=m.lost_report_id THEN m.found_report_id ELSE m.lost_report_id END
     WHERE mine.report_id=p_report_id
       AND m.status IN ('suggested','accepted','verified')
  LOOP
    INSERT INTO notification_events(recipient_id,report_id,kind,message)
    VALUES(v_reporter,NULL,'report_withdrawn','A report involved in one of your possible matches was withdrawn. Please review your dashboard.');
  END LOOP;
  DELETE FROM reports WHERE id=p_report_id AND user_id=p_owner_id;
  RETURN QUERY SELECT v_photo,v_thumb;
END;
$$;

CREATE OR REPLACE FUNCTION admin_overview_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_counts JSONB; v_recent JSONB; v_flags JSONB; v_locks BIGINT;
BEGIN
  SELECT jsonb_build_object(
    'reports',count(*),
    'open',count(*) FILTER(WHERE status='open'),
    'matched',count(*) FILTER(WHERE status='matched'),
    'verified',count(*) FILTER(WHERE status='verified'),
    'recovered',count(*) FILTER(WHERE status='recovered')
  ) INTO v_counts FROM reports;

  SELECT COALESCE(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO v_recent
    FROM (
      SELECT r.id,r.type,
        CASE WHEN r.category=ANY(ARRAY['ID Card','Wallet / Purse','Bank Card','Debit Card','Credit Card','Passport','Aadhaar','Driving Licence','License'])
          THEN 'Sensitive item' ELSE r.title END AS title,
        r.category,
        CASE WHEN r.category=ANY(ARRAY['ID Card','Wallet / Purse','Bank Card','Debit Card','Credit Card','Passport','Aadhaar','Driving Licence','License'])
          THEN 'Restricted' ELSE r.location_name END AS location_name,
        CASE WHEN r.is_hidden THEN 'hidden' ELSE r.status END AS status,
        r.created_at,r.is_hidden
      FROM reports r ORDER BY r.created_at DESC LIMIT 20
    ) x;

  SELECT COALESCE(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO v_flags
    FROM (
      SELECT * FROM admin_report_flags() WHERE status='open' LIMIT 50
    ) x;
  SELECT count(*) INTO v_locks FROM found_report_verification_limits WHERE locked_at IS NOT NULL;

  RETURN jsonb_build_object(
    'counts',v_counts,'recent',v_recent,'flags',v_flags,
    'verification_locks',v_locks,
    'matching_queue', (SELECT count(*) FROM matching_queue),
    'audit_events_24h', (SELECT count(*) FROM audit_events WHERE created_at>now()-interval '24 hours'),
    'rate_limit_hits_24h', (SELECT count(*) FROM user_action_limits WHERE updated_at>now()-interval '24 hours')
  );
END;
$$;

CREATE OR REPLACE FUNCTION user_karma_summary(p_user_id TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT jsonb_build_object(
    'total',COALESCE((SELECT sum(points)::int FROM karma_events WHERE user_id=p_user_id),0)
         + COALESCE((SELECT sum(points)::int FROM karma_awards WHERE beneficiary_id=p_user_id),0),
    'history',COALESCE((
      SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT points,reason,created_at FROM (
          SELECT points,reason,created_at FROM karma_events WHERE user_id=p_user_id
          UNION ALL
          SELECT points,reason,created_at FROM karma_awards WHERE beneficiary_id=p_user_id
        ) history_rows ORDER BY created_at DESC LIMIT 20
      ) x
    ),'[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION user_export_data(p_user_id TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT jsonb_build_object(
    'exported_at',now(),
    'reports',COALESCE((SELECT jsonb_agg(to_jsonb(r)) FROM (
      SELECT id,type,category,title,description,location_name,occurred_at,status,created_at,updated_at
        FROM reports WHERE user_id=p_user_id ORDER BY id
    ) r),'[]'::jsonb),
    'private_clues',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM (
      SELECT p.report_id,p.clue_one,p.clue_two,p.clue_three
        FROM private_clues p WHERE p.user_id=p_user_id ORDER BY p.report_id
    ) c),'[]'::jsonb),
    'verification_attempts',COALESCE((SELECT jsonb_agg(to_jsonb(v)) FROM (
      SELECT match_id,score,passed,attempt_number,created_at
        FROM verification_attempts WHERE user_id=p_user_id ORDER BY id
    ) v),'[]'::jsonb),
    'notifications',COALESCE((SELECT jsonb_agg(to_jsonb(n)) FROM (
      SELECT id,kind,message,read_at,created_at FROM notifications WHERE user_id=p_user_id ORDER BY id
    ) n),'[]'::jsonb),
    'karma',COALESCE((SELECT sum(points)::int FROM karma_events WHERE user_id=p_user_id),0)
      +COALESCE((SELECT sum(points)::int FROM karma_awards WHERE beneficiary_id=p_user_id),0)
  );
$$;

CREATE OR REPLACE FUNCTION delete_user_app_data(p_user_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_count INTEGER;
BEGIN
  INSERT INTO notification_events(recipient_id,kind,message)
  SELECT DISTINCT other.reporter_id,'report_withdrawn','A report involved in one of your matches was withdrawn. Please review your dashboard for updated case status.'
    FROM matches m
    JOIN report_search_index mine ON mine.report_id IN (m.lost_report_id,m.found_report_id) AND mine.reporter_id=p_user_id
    JOIN report_search_index other ON other.report_id=CASE WHEN m.lost_report_id=mine.report_id THEN m.found_report_id ELSE m.lost_report_id END
   WHERE m.status IN ('suggested','accepted','verified');

  DELETE FROM notification_events WHERE recipient_id=p_user_id
    OR report_id IN (SELECT id FROM reports WHERE user_id=p_user_id)
    OR match_id IN (SELECT id FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id)
                                       OR found_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id));
  DELETE FROM karma_awards WHERE beneficiary_id=p_user_id
    OR match_id IN (SELECT id FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id)
                                           OR found_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id));
  DELETE FROM notifications WHERE user_id=p_user_id;
  DELETE FROM karma_events WHERE user_id=p_user_id;
  DELETE FROM verification_attempts WHERE user_id=p_user_id;
  DELETE FROM private_clues WHERE user_id=p_user_id;
  DELETE FROM recovery_tokens WHERE match_id IN (SELECT id FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id)
                                                           OR found_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id));
  DELETE FROM report_flags WHERE reporter_id=p_user_id;
  DELETE FROM user_preferences WHERE user_id=p_user_id;
  DELETE FROM photo_consents WHERE user_id=p_user_id;
  DELETE FROM terms_acceptances WHERE user_id=p_user_id;
  DELETE FROM user_action_limits WHERE user_id=p_user_id;
  DELETE FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id)
                     OR found_report_id IN (SELECT id FROM reports WHERE user_id=p_user_id);
  DELETE FROM reports WHERE user_id=p_user_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('deleted_reports',v_count);
END;
$$;

CREATE OR REPLACE FUNCTION queue_email_notification(p_user_id TEXT,p_category TEXT,p_subject TEXT,p_message TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_pref BOOLEAN;
BEGIN
  SELECT CASE WHEN p_category='matches' THEN email_matches ELSE email_status END
    INTO v_pref FROM user_preferences WHERE user_id=p_user_id;
  IF COALESCE(v_pref,true)=false THEN RETURN false; END IF;
  IF (SELECT count(*) FROM notification_events WHERE recipient_id=p_user_id AND created_at>now()-interval '1 hour')>=20 THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION create_match_for_actor(
  p_lost_report_id BIGINT, p_found_report_id BIGINT, p_actor_id TEXT,
  p_score NUMERIC, p_image_score NUMERIC, p_text_score NUMERIC,
  p_location_score NUMERIC, p_time_score NUMERIC
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_id BIGINT;
BEGIN
  INSERT INTO matches(lost_report_id,found_report_id,score,image_score,text_score,location_score,time_score)
  SELECT l.report_id, f.report_id, p_score, p_image_score, p_text_score, p_location_score, p_time_score
    FROM report_search_index l
    JOIN report_search_index f ON f.report_id=p_found_report_id
   WHERE l.report_id=p_lost_report_id
     AND l.type='lost' AND f.type='found'
     AND l.reporter_id<>f.reporter_id
     AND p_actor_id IN (l.reporter_id,f.reporter_id)
  ON CONFLICT(lost_report_id,found_report_id) DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION list_user_matches(p_user_id TEXT, p_sensitive_categories TEXT[], p_limit INTEGER)
RETURNS TABLE(
  id BIGINT, score NUMERIC, image_score NUMERIC, text_score NUMERIC, location_score NUMERIC, time_score NUMERIC,
  status TEXT, owner_response TEXT, finder_response TEXT, created_at TIMESTAMPTZ,
  lost_report_id BIGINT, lost_title TEXT, lost_category TEXT, lost_location TEXT,
  found_report_id BIGINT, found_title TEXT, found_category TEXT, found_location TEXT,
  role TEXT, handoff_ready BOOLEAN, token_issued BOOLEAN, photo_key TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT m.id,m.score,m.image_score,m.text_score,m.location_score,m.time_score,m.status,m.owner_response,m.finder_response,m.created_at,
         l.report_id,
         CASE WHEN l.reporter_id=p_user_id THEN l.title ELSE 'Potential lost item' END,
         CASE WHEN l.reporter_id=p_user_id THEN l.category ELSE 'Item' END,
         CASE WHEN l.reporter_id=p_user_id THEN l.location_name ELSE 'Campus area' END,
         f.report_id,
         CASE WHEN f.reporter_id=p_user_id OR (l.reporter_id=p_user_id AND m.status IN ('verified','recovered')) THEN f.title ELSE 'Potential found item' END,
         CASE WHEN f.reporter_id=p_user_id OR (l.reporter_id=p_user_id AND m.status IN ('verified','recovered')) THEN f.category ELSE 'Item' END,
         CASE WHEN f.reporter_id=p_user_id OR (l.reporter_id=p_user_id AND m.status IN ('verified','recovered')) THEN f.location_name ELSE 'Campus area' END,
         CASE WHEN l.reporter_id=p_user_id THEN 'owner' ELSE 'finder' END,
         EXISTS(SELECT 1 FROM recovery_tokens rt WHERE rt.match_id=m.id AND rt.used_at IS NOT NULL),
         EXISTS(SELECT 1 FROM recovery_tokens rt WHERE rt.match_id=m.id AND rt.used_at IS NULL AND rt.expires_at>now()),
         CASE
           WHEN f.reporter_id=p_user_id THEN f.photo_key
           WHEN l.reporter_id=p_user_id AND m.status IN ('verified','recovered') AND NOT (f.category=ANY(COALESCE(p_sensitive_categories, ARRAY[]::text[]))) THEN f.photo_key
           ELSE NULL
         END
    FROM matches m
    JOIN report_search_index l ON l.report_id=m.lost_report_id
    JOIN report_search_index f ON f.report_id=m.found_report_id
   WHERE (l.reporter_id=p_user_id OR f.reporter_id=p_user_id)
     AND m.status IN ('suggested','accepted','verified','recovered')
   ORDER BY m.score DESC,m.created_at DESC
   LIMIT GREATEST(1,LEAST(COALESCE(p_limit,50),100));
$$;
