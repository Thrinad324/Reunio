-- Reunio phase 22: neutral public area labels and complete user-data lifecycle functions.
-- Replaces functions from already-applied migrations without mutating existing user data.

CREATE OR REPLACE FUNCTION user_export_payload(p_user_id TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT jsonb_build_object(
    'exported_at',now(),
    'profile',COALESCE((SELECT jsonb_build_object('email',email,'name',name,'created_at',created_at)
                          FROM users WHERE id=p_user_id),'{}'::jsonb),
    'reports',COALESCE((SELECT jsonb_agg(to_jsonb(r)) FROM (
      SELECT id,type,category,title,description,location_name,occurred_at,status,created_at,updated_at,
             (photo_key IS NOT NULL) AS has_photo,photo_ai_status
        FROM reports WHERE user_id=p_user_id ORDER BY id
    ) r),'[]'::jsonb),
    'private_clues',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM (
      SELECT report_id,clue_one,clue_two,clue_three,created_at
        FROM private_clues WHERE user_id=p_user_id ORDER BY report_id
    ) c),'[]'::jsonb),
    'photo_consents',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM (
      SELECT report_id,version,storage_consent,ai_consent,created_at
        FROM photo_consents WHERE user_id=p_user_id ORDER BY id
    ) c),'[]'::jsonb),
    'terms_acceptances',COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (
      SELECT version,accepted_at FROM terms_acceptances WHERE user_id=p_user_id ORDER BY accepted_at
    ) t),'[]'::jsonb),
    'verification_attempts',COALESCE((SELECT jsonb_agg(to_jsonb(v)) FROM (
      SELECT match_id,found_report_id,score,passed,attempt_number,created_at
        FROM verification_attempts WHERE user_id=p_user_id ORDER BY id
    ) v),'[]'::jsonb),
    'notifications',COALESCE((SELECT jsonb_agg(to_jsonb(n)) FROM (
      SELECT id,kind,message,read_at,created_at FROM notifications WHERE user_id=p_user_id ORDER BY id
    ) n),'[]'::jsonb),
    'notification_events',COALESCE((SELECT jsonb_agg(to_jsonb(n)) FROM (
      SELECT id,kind,message,read_at,created_at FROM notification_events WHERE recipient_id=p_user_id ORDER BY id
    ) n),'[]'::jsonb),
    'matches',COALESCE((SELECT jsonb_agg(to_jsonb(m)) FROM (
      SELECT m.id,m.status,m.score,m.owner_response,m.finder_response,m.created_at,
             CASE WHEN l.user_id=p_user_id THEN 'owner' ELSE 'finder' END AS role
        FROM matches m
        JOIN reports l ON l.id=m.lost_report_id
        JOIN reports f ON f.id=m.found_report_id
       WHERE l.user_id=p_user_id OR f.user_id=p_user_id
       ORDER BY m.created_at
    ) m),'[]'::jsonb),
    'moderation_reports',COALESCE((SELECT jsonb_agg(to_jsonb(f)) FROM (
      SELECT id,target_type,target_id,reason,note,status,created_at
        FROM moderation_flags WHERE reporter_id=p_user_id ORDER BY id
    ) f),'[]'::jsonb),
    'support_requests',COALESCE((SELECT jsonb_agg(to_jsonb(s)) FROM (
      SELECT id,category,message,status,created_at,resolved_at
        FROM support_requests WHERE user_id=p_user_id ORDER BY id
    ) s),'[]'::jsonb),
    'security_events',COALESCE((SELECT jsonb_agg(to_jsonb(e)) FROM (
      SELECT action,target_type,target_id,created_at
        FROM security_events WHERE user_id=p_user_id ORDER BY id
    ) e),'[]'::jsonb),
    'email_preferences',COALESCE((SELECT jsonb_build_object('email_matches',email_matches,'email_status',email_status)
                                    FROM user_preferences WHERE user_id=p_user_id),'{}'::jsonb),
    'karma_history',COALESCE((SELECT jsonb_agg(to_jsonb(k)) FROM (
      SELECT points,reason,created_at FROM (
        SELECT points,reason,created_at FROM karma_events WHERE user_id=p_user_id
        UNION ALL
        SELECT points,reason,created_at FROM karma_awards WHERE beneficiary_id=p_user_id
      ) events ORDER BY created_at DESC
    ) k),'[]'::jsonb),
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
DECLARE v_count INTEGER; v_report_ids BIGINT[]; v_match_ids BIGINT[];
BEGIN
  SELECT COALESCE(array_agg(id),'{}'::bigint[]) INTO v_report_ids
    FROM reports WHERE user_id=p_user_id;
  SELECT COALESCE(array_agg(id),'{}'::bigint[]) INTO v_match_ids
    FROM matches WHERE lost_report_id=ANY(v_report_ids) OR found_report_id=ANY(v_report_ids);

  -- Tell other participants that one side withdrew; do not include private clues or contact details.
  INSERT INTO notification_events(recipient_id,kind,message)
  SELECT DISTINCT other.reporter_id,'report_withdrawn',
         'A report involved in one of your possible matches was withdrawn. Please review your dashboard.'
    FROM matches m
    JOIN report_search_index mine ON mine.report_id IN (m.lost_report_id,m.found_report_id)
    JOIN report_search_index other ON other.report_id=CASE WHEN mine.report_id=m.lost_report_id THEN m.found_report_id ELSE m.lost_report_id END
   WHERE mine.reporter_id=p_user_id
     AND other.reporter_id<>p_user_id
     AND m.status IN ('suggested','accepted','verified');

  DELETE FROM notification_events
   WHERE recipient_id=p_user_id OR report_id=ANY(v_report_ids) OR match_id=ANY(v_match_ids);
  DELETE FROM karma_awards WHERE beneficiary_id=p_user_id OR match_id=ANY(v_match_ids);
  DELETE FROM notifications WHERE user_id=p_user_id;
  DELETE FROM karma_events WHERE user_id=p_user_id;
  DELETE FROM verification_attempts WHERE user_id=p_user_id OR match_id=ANY(v_match_ids);
  DELETE FROM private_clues WHERE user_id=p_user_id OR report_id=ANY(v_report_ids);
  DELETE FROM recovery_tokens WHERE match_id=ANY(v_match_ids);
  DELETE FROM report_flags WHERE reporter_id=p_user_id OR report_id=ANY(v_report_ids);
  DELETE FROM moderation_flags WHERE reporter_id=p_user_id
     OR (target_type='user' AND target_id=p_user_id)
     OR (target_type='report' AND target_id IN (SELECT unnest(v_report_ids)::text))
     OR (target_type='match' AND target_id IN (SELECT unnest(v_match_ids)::text));
  DELETE FROM support_requests WHERE user_id=p_user_id;
  DELETE FROM user_blocks WHERE blocker_id=p_user_id OR blocked_id=p_user_id;
  DELETE FROM security_events WHERE user_id=p_user_id;
  DELETE FROM audit_events WHERE actor_id=p_user_id;
  DELETE FROM photo_consents WHERE user_id=p_user_id;
  DELETE FROM terms_acceptances WHERE user_id=p_user_id;
  DELETE FROM user_preferences WHERE user_id=p_user_id;
  DELETE FROM user_action_limits WHERE user_id=p_user_id;
  DELETE FROM matching_queue WHERE report_id=ANY(v_report_ids);
  DELETE FROM verification_clue_lookup WHERE report_id=ANY(v_report_ids);
  DELETE FROM report_search_index WHERE report_id=ANY(v_report_ids);
  DELETE FROM matches WHERE id=ANY(v_match_ids);
  DELETE FROM reports WHERE id=ANY(v_report_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('deleted_reports',v_count,'deleted_matches',cardinality(v_match_ids));
END;
$$;

CREATE OR REPLACE FUNCTION public_found_items(
  p_sensitive_categories TEXT[],p_limit INTEGER,p_category TEXT DEFAULT NULL,p_location TEXT DEFAULT NULL
)
RETURNS TABLE(report_id BIGINT,category TEXT,display_title TEXT,public_area TEXT,item_date DATE,photo_thumb_key TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.report_id,r.category,'Found item'::text,'Reported area'::text,
         r.occurred_at::date,r.photo_thumb_key
    FROM report_search_index r
   WHERE r.type='found'
     AND NOT r.is_hidden
     AND NOT (r.category=ANY(COALESCE(p_sensitive_categories,ARRAY[]::text[])))
     AND r.status IN ('open','matched')
     AND NOT EXISTS(SELECT 1 FROM matches m WHERE m.found_report_id=r.report_id AND m.status IN ('verified','recovered'))
     AND (p_category IS NULL OR r.category=p_category)
     AND (p_location IS NULL OR r.location_name=p_location)
   ORDER BY r.created_at DESC
   LIMIT GREATEST(1,LEAST(COALESCE(p_limit,9),30));
$$;

CREATE OR REPLACE FUNCTION list_user_matches(p_user_id TEXT,p_sensitive_categories TEXT[],p_limit INTEGER)
RETURNS TABLE(
  id BIGINT,score NUMERIC,image_score NUMERIC,text_score NUMERIC,location_score NUMERIC,time_score NUMERIC,
  status TEXT,owner_response TEXT,finder_response TEXT,created_at TIMESTAMPTZ,
  lost_report_id BIGINT,lost_title TEXT,lost_category TEXT,lost_location TEXT,
  found_report_id BIGINT,found_title TEXT,found_category TEXT,found_location TEXT,
  role TEXT,handoff_ready BOOLEAN,token_issued BOOLEAN,photo_key TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT m.id,m.score,m.image_score,m.text_score,m.location_score,m.time_score,m.status,m.owner_response,m.finder_response,m.created_at,
         l.report_id,
         CASE WHEN l.reporter_id=p_user_id THEN l.title ELSE 'Potential lost item' END,
         CASE WHEN l.reporter_id=p_user_id THEN l.category ELSE 'Item' END,
         CASE WHEN l.reporter_id=p_user_id THEN l.location_name ELSE 'Reported area' END,
         f.report_id,
         CASE WHEN f.reporter_id=p_user_id OR (l.reporter_id=p_user_id AND m.status IN ('verified','recovered')) THEN f.title ELSE 'Potential found item' END,
         CASE WHEN f.reporter_id=p_user_id OR (l.reporter_id=p_user_id AND m.status IN ('verified','recovered')) THEN f.category ELSE 'Item' END,
         CASE WHEN f.reporter_id=p_user_id OR (l.reporter_id=p_user_id AND m.status IN ('verified','recovered')) THEN f.location_name ELSE 'Reported area' END,
         CASE WHEN l.reporter_id=p_user_id THEN 'owner' ELSE 'finder' END,
         EXISTS(SELECT 1 FROM recovery_tokens rt WHERE rt.match_id=m.id AND rt.used_at IS NOT NULL),
         EXISTS(SELECT 1 FROM recovery_tokens rt WHERE rt.match_id=m.id AND rt.used_at IS NULL AND rt.expires_at>now()),
         CASE
           WHEN f.reporter_id=p_user_id THEN f.photo_key
           WHEN l.reporter_id=p_user_id AND m.status IN ('verified','recovered')
             AND NOT (f.category=ANY(COALESCE(p_sensitive_categories,ARRAY[]::text[]))) THEN f.photo_key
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
