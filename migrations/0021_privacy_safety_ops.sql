-- Reunio phase 21: cross-account abuse controls, blocks, moderation queue and safe deletion.
-- Additive only: preserve existing reports, accounts and recovery history.

CREATE TABLE IF NOT EXISTS user_blocks (
  id BIGSERIAL PRIMARY KEY,
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'safety',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id),
  CONSTRAINT user_blocks_pair_key UNIQUE (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON user_blocks(blocked_id, blocker_id);

CREATE TABLE IF NOT EXISTS moderation_flags (
  id BIGSERIAL PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('report','user','match')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT
);
CREATE INDEX IF NOT EXISTS moderation_flags_status_idx ON moderation_flags(status, created_at DESC);
CREATE INDEX IF NOT EXISTS moderation_flags_reporter_idx ON moderation_flags(reporter_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS moderation_flags_one_open_lockout
  ON moderation_flags(target_type,target_id,reason)
  WHERE target_type='report' AND reason='verification_lockout' AND status='open';
CREATE UNIQUE INDEX IF NOT EXISTS moderation_flags_one_unclaimed_review
  ON moderation_flags(target_type,target_id,reason)
  WHERE target_type='report' AND reason='unclaimed_review' AND status='open';

CREATE TABLE IF NOT EXISTS support_requests (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('account','report','matching','safety','privacy','other')),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT
);
CREATE INDEX IF NOT EXISTS support_requests_status_created_idx ON support_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS support_requests_user_created_idx ON support_requests(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS backup_runs (
  id BIGSERIAL PRIMARY KEY,
  object_key TEXT,
  status TEXT NOT NULL CHECK (status IN ('skipped','success','failed')),
  record_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS backup_runs_created_idx ON backup_runs(created_at DESC);

CREATE TABLE IF NOT EXISTS security_events (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT current_setting('hatchable.user_id',true),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS security_events_user_created_idx ON security_events(user_id,created_at DESC);

CREATE OR REPLACE FUNCTION found_report_verification_status(p_found_report_id BIGINT)
RETURNS TABLE(attempts_used INTEGER, locked_at TIMESTAMPTZ)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT COALESCE(v.attempts_used,0), v.locked_at
    FROM (SELECT p_found_report_id AS report_id) requested
    LEFT JOIN found_report_verification_limits v ON v.found_report_id=requested.report_id;
$$;

CREATE OR REPLACE FUNCTION block_match_participant(p_match_id BIGINT,p_blocker_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_owner TEXT; v_finder TEXT; v_other TEXT;
BEGIN
  SELECT l.reporter_id,f.reporter_id
    INTO v_owner,v_finder
    FROM matches m
    JOIN report_search_index l ON l.report_id=m.lost_report_id
    JOIN report_search_index f ON f.report_id=m.found_report_id
   WHERE m.id=p_match_id
   FOR UPDATE OF m;
  IF v_owner IS NULL OR p_blocker_id NOT IN (v_owner,v_finder) THEN RETURN NULL; END IF;
  v_other := CASE WHEN p_blocker_id=v_owner THEN v_finder ELSE v_owner END;
  IF v_other IS NULL OR v_other=p_blocker_id THEN RETURN NULL; END IF;
  INSERT INTO user_blocks(blocker_id,blocked_id)
  VALUES(p_blocker_id,v_other)
  ON CONFLICT(blocker_id,blocked_id) DO NOTHING;
  UPDATE matches SET status='rejected',
    owner_response=CASE WHEN p_blocker_id=v_owner THEN 'rejected' ELSE owner_response END,
    finder_response=CASE WHEN p_blocker_id=v_finder THEN 'rejected' ELSE finder_response END
   WHERE id=p_match_id AND status IN ('suggested','accepted');
  RETURN v_other;
END;
$$;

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

CREATE OR REPLACE FUNCTION moderate_report(p_report_id BIGINT,p_action TEXT)
RETURNS TABLE(photo_key TEXT,photo_thumb_key TEXT,ok BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  IF p_action NOT IN ('hide','restore','delete') THEN
    RETURN QUERY SELECT NULL::text,NULL::text,false;
    RETURN;
  END IF;
  IF p_action='delete' THEN
    DELETE FROM reports WHERE id=p_report_id
      RETURNING reports.photo_key,reports.photo_thumb_key,true
       INTO photo_key,photo_thumb_key,ok;
    DELETE FROM matching_queue WHERE report_id=p_report_id;
    DELETE FROM report_search_index WHERE report_id=p_report_id;
  ELSE
    UPDATE reports SET is_hidden=(p_action='hide'),updated_at=now()
      WHERE id=p_report_id
      RETURNING reports.photo_key,reports.photo_thumb_key,true
       INTO photo_key,photo_thumb_key,ok;
    UPDATE report_search_index SET is_hidden=(p_action='hide')
      WHERE report_id=p_report_id;
  END IF;
  IF ok IS NULL THEN RETURN QUERY SELECT NULL::text,NULL::text,false; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION cleanup_operational_data(p_retention_enabled BOOLEAN,p_audit_days INTEGER,p_unclaimed_days INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_tokens INTEGER; v_user_limits INTEGER; v_ip_limits INTEGER; v_audit INTEGER:=0; v_unclaimed INTEGER:=0;
BEGIN
  DELETE FROM recovery_tokens
   WHERE (expires_at < now()-interval '30 days')
      OR (used_at IS NOT NULL AND used_at < now()-interval '30 days');
  GET DIAGNOSTICS v_tokens = ROW_COUNT;

  DELETE FROM user_action_limits WHERE day < CURRENT_DATE-30;
  GET DIAGNOSTICS v_user_limits = ROW_COUNT;
  DELETE FROM ip_action_limits WHERE minute_bucket < now()-interval '30 days';
  GET DIAGNOSTICS v_ip_limits = ROW_COUNT;

  IF COALESCE(p_retention_enabled,false) THEN
    INSERT INTO moderation_flags(reporter_id,target_type,target_id,reason,note)
    SELECT r.user_id,'report',r.id::text,'unclaimed_review',
           'Open report is older than the configured unclaimed-review period.'
      FROM reports r
     WHERE r.status='open'
       AND r.created_at < now()-make_interval(days=>GREATEST(1,LEAST(COALESCE(p_unclaimed_days,90),3650)))
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_unclaimed = ROW_COUNT;

    DELETE FROM audit_events
     WHERE created_at < now()-make_interval(days=>GREATEST(30,LEAST(COALESCE(p_audit_days,365),3650)));
    GET DIAGNOSTICS v_audit = ROW_COUNT;
    DELETE FROM security_events
     WHERE created_at < now()-make_interval(days=>GREATEST(30,LEAST(COALESCE(p_audit_days,365),3650)));
  END IF;

  RETURN jsonb_build_object(
    'expired_tokens_deleted',v_tokens,
    'user_limit_rows_deleted',v_user_limits,
    'ip_limit_rows_deleted',v_ip_limits,
    'unclaimed_reports_flagged',v_unclaimed,
    'audit_events_deleted',v_audit,
    'retention_enabled',COALESCE(p_retention_enabled,false)
  );
END;
$$;

CREATE OR REPLACE FUNCTION retention_photo_candidates(p_days INTEGER)
RETURNS TABLE(report_id BIGINT,photo_key TEXT,photo_thumb_key TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.id,r.photo_key,r.photo_thumb_key
    FROM reports r
   WHERE r.status='recovered'
     AND r.updated_at < now()-make_interval(days=>GREATEST(30,LEAST(COALESCE(p_days,180),3650)))
     AND (r.photo_key IS NOT NULL OR r.photo_thumb_key IS NOT NULL OR EXISTS(SELECT 1 FROM private_clues c WHERE c.report_id=r.id));
$$;

CREATE OR REPLACE FUNCTION apply_photo_retention(p_report_ids BIGINT[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_count INTEGER;
BEGIN
  UPDATE reports SET photo_key=NULL,photo_thumb_key=NULL,visual_description='',photo_ai_status='retention_expired',updated_at=now()
   WHERE id=ANY(COALESCE(p_report_ids,ARRAY[]::bigint[]));
  UPDATE report_search_index SET photo_key=NULL,photo_thumb_key=NULL,visual_description='',photo_ai_status='retention_expired'
   WHERE report_id=ANY(COALESCE(p_report_ids,ARRAY[]::bigint[]));
  DELETE FROM private_clues WHERE report_id=ANY(COALESCE(p_report_ids,ARRAY[]::bigint[]));
  DELETE FROM verification_clue_lookup WHERE report_id=ANY(COALESCE(p_report_ids,ARRAY[]::bigint[]));
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION admin_support_requests()
RETURNS TABLE(id BIGINT,user_id TEXT,category TEXT,message TEXT,status TEXT,created_at TIMESTAMPTZ)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT s.id,s.user_id,s.category,s.message,s.status,s.created_at
    FROM support_requests s
   ORDER BY CASE WHEN s.status='open' THEN 0 ELSE 1 END,s.created_at DESC
   LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION resolve_support_request(p_request_id BIGINT,p_admin_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  UPDATE support_requests
     SET status='resolved',resolved_at=now(),resolved_by=p_admin_id
   WHERE id=p_request_id AND status='open'
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION resolve_moderation_flag(p_flag_id BIGINT,p_admin_id TEXT,p_status TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  UPDATE moderation_flags
     SET status=p_status,resolved_at=now(),resolved_by=p_admin_id
   WHERE id=p_flag_id AND p_status IN ('reviewed','dismissed') AND status='open'
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION admin_moderation_flags()
RETURNS TABLE(id BIGINT,reporter_id TEXT,target_type TEXT,target_id TEXT,reason TEXT,note TEXT,status TEXT,created_at TIMESTAMPTZ)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT f.id,f.reporter_id,f.target_type,f.target_id,f.reason,f.note,f.status,f.created_at
    FROM moderation_flags f
   ORDER BY CASE WHEN f.status='open' THEN 0 ELSE 1 END,f.created_at DESC
   LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public_thumbnail_key(p_report_id BIGINT,p_sensitive_categories TEXT[])
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.photo_thumb_key
    FROM report_search_index r
   WHERE r.report_id=p_report_id AND r.type='found' AND NOT r.is_hidden
     AND r.status IN ('open','matched')
     AND NOT (r.category=ANY(COALESCE(p_sensitive_categories,ARRAY[]::text[])))
     AND NOT EXISTS(SELECT 1 FROM matches m WHERE m.found_report_id=r.report_id AND m.status IN ('verified','recovered'))
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION match_candidates_for_report(
  p_report_id BIGINT,p_user_id TEXT,p_type TEXT,p_category TEXT,p_occurred_at TIMESTAMPTZ
)
RETURNS TABLE(candidate_id BIGINT,reporter_id TEXT,type TEXT,category TEXT,title TEXT,description TEXT,visual_description TEXT,location_name TEXT,occurred_at TIMESTAMPTZ)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.report_id,r.reporter_id,r.type,r.category,r.title,r.description,r.visual_description,r.location_name,r.occurred_at
    FROM report_search_index r
   WHERE r.type=CASE WHEN p_type='lost' THEN 'found' ELSE 'lost' END
     AND r.status IN ('open','matched')
     AND r.report_id<>p_report_id
     AND r.reporter_id<>p_user_id
     AND NOT EXISTS (
       SELECT 1 FROM user_blocks b
        WHERE (b.blocker_id=p_user_id AND b.blocked_id=r.reporter_id)
           OR (b.blocker_id=r.reporter_id AND b.blocked_id=p_user_id)
     )
     AND (r.category=p_category OR r.category='Other' OR p_category='Other')
     AND r.occurred_at BETWEEN p_occurred_at-interval '12 hours' AND p_occurred_at+interval '336 hours'
   ORDER BY r.created_at DESC
   LIMIT 80;
$$;

CREATE OR REPLACE FUNCTION create_match_for_actor(
  p_lost_report_id BIGINT,p_found_report_id BIGINT,p_actor_id TEXT,
  p_score NUMERIC,p_image_score NUMERIC,p_text_score NUMERIC,
  p_location_score NUMERIC,p_time_score NUMERIC
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_id BIGINT;
BEGIN
  INSERT INTO matches(lost_report_id,found_report_id,score,image_score,text_score,location_score,time_score)
  SELECT l.report_id,f.report_id,p_score,p_image_score,p_text_score,p_location_score,p_time_score
    FROM report_search_index l
    JOIN report_search_index f ON f.report_id=p_found_report_id
   WHERE l.report_id=p_lost_report_id
     AND l.type='lost' AND f.type='found'
     AND l.reporter_id<>f.reporter_id
     AND p_actor_id IN (l.reporter_id,f.reporter_id)
     AND NOT EXISTS (
       SELECT 1 FROM user_blocks b
        WHERE (b.blocker_id=l.reporter_id AND b.blocked_id=f.reporter_id)
           OR (b.blocker_id=f.reporter_id AND b.blocked_id=l.reporter_id)
     )
  ON CONFLICT(lost_report_id,found_report_id) DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
