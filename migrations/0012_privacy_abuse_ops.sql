-- Privacy, abuse controls, background matching and server-side access helpers.
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS photo_thumb_key TEXT,
  ADD COLUMN IF NOT EXISTS photo_ai_status TEXT NOT NULL DEFAULT 'not_requested',
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE report_search_index
  ADD COLUMN IF NOT EXISTS photo_key TEXT,
  ADD COLUMN IF NOT EXISTS photo_thumb_key TEXT,
  ADD COLUMN IF NOT EXISTS photo_ai_status TEXT NOT NULL DEFAULT 'not_requested',
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false;

UPDATE report_search_index i
SET photo_key=r.photo_key,
    photo_thumb_key=r.photo_thumb_key,
    photo_ai_status=r.photo_ai_status,
    is_hidden=r.is_hidden
FROM reports r
WHERE r.id=i.report_id;

CREATE TABLE IF NOT EXISTS photo_consents (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  report_id BIGINT REFERENCES reports(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  storage_consent BOOLEAN NOT NULL,
  ai_consent BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photo_consents_user_created_idx ON photo_consents(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS terms_acceptances (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, version)
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY,
  email_matches BOOLEAN NOT NULL DEFAULT true,
  email_status BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_action_limits (
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  request_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, action, day)
);
CREATE INDEX IF NOT EXISTS user_action_limits_day_idx ON user_action_limits(day);

CREATE TABLE IF NOT EXISTS ip_action_limits (
  ip_hash TEXT NOT NULL,
  action TEXT NOT NULL,
  minute_bucket TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(ip_hash, action, minute_bucket)
);
CREATE INDEX IF NOT EXISTS ip_action_limits_bucket_idx ON ip_action_limits(minute_bucket);

CREATE TABLE IF NOT EXISTS found_report_verification_limits (
  found_report_id BIGINT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  attempts_used INTEGER NOT NULL DEFAULT 0 CHECK (attempts_used BETWEEN 0 AND 4),
  locked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS report_flags (
  id BIGSERIAL PRIMARY KEY,
  report_id BIGINT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT
);
CREATE INDEX IF NOT EXISTS report_flags_status_created_idx ON report_flags(status, created_at DESC);
CREATE INDEX IF NOT EXISTS report_flags_reporter_idx ON report_flags(reporter_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_created_idx ON audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_actor_idx ON audit_events(actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS matching_queue (
  report_id BIGINT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS matching_queue_queued_idx ON matching_queue(queued_at, report_id);

CREATE TABLE IF NOT EXISTS public_home_cache (
  cache_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS recovery_tokens_one_unspent_per_match
  ON recovery_tokens(match_id) WHERE used_at IS NULL;
CREATE INDEX IF NOT EXISTS matches_found_idx ON matches(found_report_id, status);
CREATE INDEX IF NOT EXISTS matches_status_created_idx ON matches(status, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_read_created_idx ON notifications(user_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS report_search_match_candidates_idx
  ON report_search_index(type, status, category, occurred_at DESC);
CREATE INDEX IF NOT EXISTS report_search_user_created_idx
  ON report_search_index(reporter_id, created_at DESC);

ALTER TABLE verification_attempts
  ADD COLUMN IF NOT EXISTS found_report_id BIGINT REFERENCES reports(id) ON DELETE CASCADE;
UPDATE verification_attempts v
SET found_report_id=m.found_report_id
FROM matches m
WHERE m.id=v.match_id AND v.found_report_id IS NULL;
CREATE INDEX IF NOT EXISTS verification_attempts_found_idx
  ON verification_attempts(found_report_id, created_at DESC);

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
  INSERT INTO report_search_index(
    report_id, reporter_id, type, category, title, description, visual_description,
    location_name, occurred_at, status, created_at, photo_key, photo_thumb_key,
    photo_ai_status, is_hidden
  ) VALUES (
    NEW.id, NEW.user_id, NEW.type, NEW.category, NEW.title, NEW.description, NEW.visual_description,
    NEW.location_name, NEW.occurred_at, NEW.status, NEW.created_at, NEW.photo_key, NEW.photo_thumb_key,
    NEW.photo_ai_status, NEW.is_hidden
  )
  ON CONFLICT(report_id) DO UPDATE SET
    reporter_id=EXCLUDED.reporter_id, type=EXCLUDED.type, category=EXCLUDED.category,
    title=EXCLUDED.title, description=EXCLUDED.description, visual_description=EXCLUDED.visual_description,
    location_name=EXCLUDED.location_name, occurred_at=EXCLUDED.occurred_at, status=EXCLUDED.status,
    created_at=EXCLUDED.created_at, photo_key=EXCLUDED.photo_key,
    photo_thumb_key=EXCLUDED.photo_thumb_key, photo_ai_status=EXCLUDED.photo_ai_status,
    is_hidden=EXCLUDED.is_hidden;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS reports_sync_search_index ON reports;
CREATE TRIGGER reports_sync_search_index
AFTER INSERT OR UPDATE OR DELETE ON reports
FOR EACH ROW EXECUTE FUNCTION sync_report_search_index();

CREATE OR REPLACE FUNCTION public_found_items(
  p_sensitive_categories TEXT[], p_limit INTEGER, p_category TEXT DEFAULT NULL, p_location TEXT DEFAULT NULL
)
RETURNS TABLE(report_id BIGINT, category TEXT, display_title TEXT, public_area TEXT, item_date DATE, photo_thumb_key TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.report_id,
         r.category,
         'Found item'::text,
         CASE
           WHEN lower(r.location_name) LIKE '%library%' THEN 'Library area'
           WHEN lower(r.location_name) LIKE '%canteen%' OR lower(r.location_name) LIKE '%cafe%' THEN 'Food court area'
           WHEN lower(r.location_name) LIKE '%hostel%' THEN 'Hostel area'
           WHEN lower(r.location_name) LIKE '%sport%' OR lower(r.location_name) LIKE '%gym%' THEN 'Sports area'
           WHEN lower(r.location_name) LIKE '%block%' OR lower(r.location_name) LIKE '%lab%' OR lower(r.location_name) LIKE '%seminar%' THEN 'Academic area'
           ELSE 'Campus common area'
         END,
         r.occurred_at::date,
         r.photo_thumb_key
    FROM report_search_index r
   WHERE r.type='found'
     AND NOT r.is_hidden
     AND NOT (r.category = ANY(COALESCE(p_sensitive_categories, ARRAY[]::text[])))
     AND r.status IN ('open','matched')
     AND (p_category IS NULL OR r.category=p_category)
     AND (p_location IS NULL OR r.location_name=p_location)
   ORDER BY r.created_at DESC
   LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 9), 30));
$$;

CREATE OR REPLACE FUNCTION public_sensitive_counts(p_sensitive_categories TEXT[])
RETURNS TABLE(category TEXT, item_count BIGINT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.category, count(*)::bigint
    FROM report_search_index r
   WHERE r.type='found'
     AND NOT r.is_hidden
     AND r.category = ANY(COALESCE(p_sensitive_categories, ARRAY[]::text[]))
     AND r.status IN ('open','matched')
   GROUP BY r.category
   ORDER BY r.category;
$$;

CREATE OR REPLACE FUNCTION public_home_payload(p_sensitive_categories TEXT[], p_limit INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE
  v_key TEXT := 'home:' || md5(array_to_string(COALESCE(p_sensitive_categories, ARRAY[]::text[]), '|'));
  v_payload JSONB;
  v_stats JSONB;
  v_reports JSONB;
  v_sensitive JSONB;
BEGIN
  SELECT payload INTO v_payload FROM public_home_cache
   WHERE cache_key=v_key AND expires_at>now();
  IF v_payload IS NOT NULL THEN RETURN v_payload; END IF;

  WITH cases AS (
    SELECT m.id::text AS case_key, m.status
      FROM matches m
     WHERE m.status IN ('suggested','accepted','verified','recovered')
    UNION ALL
    SELECT 'report:' || r.report_id::text, r.status
      FROM report_search_index r
     WHERE NOT EXISTS (
       SELECT 1 FROM matches m
        WHERE (m.lost_report_id=r.report_id OR m.found_report_id=r.report_id)
          AND m.status IN ('suggested','accepted','verified','recovered')
     )
  )
  SELECT jsonb_build_object(
    'recovered', count(*) FILTER (WHERE status='recovered'),
    'active', count(*) FILTER (WHERE status IN ('open','matched','pending_verification','verified','suggested','accepted')),
    'total', count(*),
    'recovery_rate', CASE WHEN count(*)=0 THEN 0 ELSE round(100.0 * count(*) FILTER (WHERE status='recovered') / count(*))::int END,
    'recovery_rate_definition', 'Recovered cases divided by all active or recovered cases. A matched pair counts once.'
  ) INTO v_stats FROM cases;

  SELECT COALESCE(jsonb_agg(to_jsonb(items)), '[]'::jsonb) INTO v_reports
    FROM public_found_items(p_sensitive_categories, p_limit) items;

  SELECT COALESCE(jsonb_agg(to_jsonb(counts)), '[]'::jsonb) INTO v_sensitive
    FROM public_sensitive_counts(p_sensitive_categories) counts;

  v_payload := jsonb_build_object('stats', v_stats, 'reports', v_reports, 'sensitive_counts', v_sensitive);
  INSERT INTO public_home_cache(cache_key,payload,expires_at,updated_at)
  VALUES(v_key,v_payload,now()+interval '30 seconds',now())
  ON CONFLICT(cache_key) DO UPDATE SET payload=EXCLUDED.payload,expires_at=EXCLUDED.expires_at,updated_at=now();
  RETURN v_payload;
END;
$$;

CREATE OR REPLACE FUNCTION match_candidates_for_report(
  p_report_id BIGINT, p_user_id TEXT, p_type TEXT, p_category TEXT, p_occurred_at TIMESTAMPTZ
)
RETURNS TABLE(
  candidate_id BIGINT, reporter_id TEXT, type TEXT, category TEXT, title TEXT,
  description TEXT, visual_description TEXT, location_name TEXT, occurred_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.report_id, r.reporter_id, r.type, r.category, r.title, r.description,
         r.visual_description, r.location_name, r.occurred_at
    FROM report_search_index r
   WHERE r.type = CASE WHEN p_type='lost' THEN 'found' ELSE 'lost' END
     AND r.status IN ('open','matched')
     AND r.report_id<>p_report_id
     AND r.reporter_id<>p_user_id
     AND (r.category=p_category OR r.category='Other' OR p_category='Other')
     AND r.occurred_at BETWEEN p_occurred_at - interval '12 hours' AND p_occurred_at + interval '336 hours'
   ORDER BY r.created_at DESC
   LIMIT 80;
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
         l.title,
         l.category,
         l.location_name,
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

CREATE OR REPLACE FUNCTION get_match_parties(p_match_id BIGINT, p_user_id TEXT)
RETURNS TABLE(
  id BIGINT, status TEXT, owner_id TEXT, finder_id TEXT,
  lost_report_id BIGINT, found_report_id BIGINT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT m.id,m.status,l.reporter_id,f.reporter_id,l.report_id,f.report_id
    FROM matches m
    JOIN report_search_index l ON l.report_id=m.lost_report_id
    JOIN report_search_index f ON f.report_id=m.found_report_id
   WHERE m.id=p_match_id AND p_user_id IN (l.reporter_id,f.reporter_id);
$$;

CREATE OR REPLACE FUNCTION respond_to_match(p_match_id BIGINT,p_user_id TEXT,p_decision TEXT)
RETURNS TABLE(status TEXT, owner_response TEXT, finder_response TEXT, other_user_id TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_owner TEXT; v_finder TEXT; v_status TEXT; v_owner_response TEXT; v_finder_response TEXT; v_role TEXT;
BEGIN
  SELECT l.reporter_id,f.reporter_id,m.status,m.owner_response,m.finder_response
    INTO v_owner,v_finder,v_status,v_owner_response,v_finder_response
    FROM matches m
    JOIN report_search_index l ON l.report_id=m.lost_report_id
    JOIN report_search_index f ON f.report_id=m.found_report_id
   WHERE m.id=p_match_id
   FOR UPDATE OF m;
  IF v_owner IS NULL OR p_user_id NOT IN (v_owner,v_finder) THEN RETURN; END IF;
  IF v_status NOT IN ('suggested','accepted') OR p_decision NOT IN ('accept','reject') THEN RETURN; END IF;
  v_role := CASE WHEN p_user_id=v_owner THEN 'owner' ELSE 'finder' END;
  IF p_decision='reject' THEN
    UPDATE matches SET status='rejected',
      owner_response=CASE WHEN v_role='owner' THEN 'rejected' ELSE owner_response END,
      finder_response=CASE WHEN v_role='finder' THEN 'rejected' ELSE finder_response END
    WHERE id=p_match_id
    RETURNING matches.status,matches.owner_response,matches.finder_response
      INTO v_status,v_owner_response,v_finder_response;
  ELSE
    UPDATE matches SET
      owner_response=CASE WHEN v_role='owner' THEN 'accepted' ELSE owner_response END,
      finder_response=CASE WHEN v_role='finder' THEN 'accepted' ELSE finder_response END,
      status=CASE
        WHEN (CASE WHEN v_role='owner' THEN 'accepted' ELSE owner_response END)='accepted'
         AND (CASE WHEN v_role='finder' THEN 'accepted' ELSE finder_response END)='accepted'
        THEN 'accepted' ELSE 'suggested' END
    WHERE id=p_match_id
    RETURNING matches.status,matches.owner_response,matches.finder_response
      INTO v_status,v_owner_response,v_finder_response;
  END IF;
  RETURN QUERY SELECT v_status,v_owner_response,v_finder_response,
    CASE WHEN v_role='owner' THEN v_finder ELSE v_owner END;
END;
$$;

CREATE OR REPLACE FUNCTION mark_match_verified(p_match_id BIGINT,p_owner_id TEXT)
RETURNS TABLE(found_report_id BIGINT,finder_id TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  RETURN QUERY
  UPDATE matches m SET status='verified'
   FROM report_search_index l, report_search_index f
   WHERE m.id=p_match_id
     AND m.lost_report_id=l.report_id AND m.found_report_id=f.report_id
     AND l.reporter_id=p_owner_id AND m.status='accepted'
  RETURNING m.found_report_id,f.reporter_id;
END;
$$;

CREATE OR REPLACE FUNCTION create_owner_recovery_token(p_match_id BIGINT,p_owner_id TEXT,p_token_hash TEXT)
RETURNS TABLE(token_id BIGINT,expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO recovery_tokens(match_id,token_hash,expires_at)
  SELECT m.id,p_token_hash,now()+interval '72 hours'
    FROM matches m
    JOIN report_search_index l ON l.report_id=m.lost_report_id
   WHERE m.id=p_match_id AND l.reporter_id=p_owner_id AND m.status='verified'
  ON CONFLICT (match_id) WHERE used_at IS NULL DO NOTHING
  RETURNING recovery_tokens.id,recovery_tokens.expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION redeem_recovery_token(p_token_hash TEXT,p_finder_id TEXT)
RETURNS TABLE(match_id BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  RETURN QUERY
  UPDATE recovery_tokens rt SET used_at=now()
   WHERE rt.token_hash=p_token_hash
     AND rt.used_at IS NULL
     AND rt.expires_at>now()
     AND EXISTS (
       SELECT 1 FROM matches m
       JOIN report_search_index f ON f.report_id=m.found_report_id
       WHERE m.id=rt.match_id AND m.status='verified' AND f.reporter_id=p_finder_id
     )
  RETURNING rt.match_id;
END;
$$;

CREATE OR REPLACE FUNCTION confirm_owner_receipt(p_match_id BIGINT,p_owner_id TEXT)
RETURNS TABLE(finder_id TEXT,found_report_id BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  RETURN QUERY
  UPDATE matches m SET status='recovered'
    FROM report_search_index l, report_search_index f
   WHERE m.id=p_match_id AND m.status='verified'
     AND m.lost_report_id=l.report_id AND m.found_report_id=f.report_id
     AND l.reporter_id=p_owner_id
     AND EXISTS (SELECT 1 FROM recovery_tokens rt WHERE rt.match_id=m.id AND rt.used_at IS NOT NULL)
  RETURNING f.reporter_id,f.report_id;
END;
$$;

CREATE OR REPLACE FUNCTION full_photo_key_for_user(p_report_id BIGINT,p_user_id TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT f.photo_key
    FROM report_search_index f
   WHERE f.report_id=p_report_id AND f.type='found'
     AND (
       f.reporter_id=p_user_id OR EXISTS (
         SELECT 1 FROM matches m
         JOIN report_search_index l ON l.report_id=m.lost_report_id
        WHERE m.found_report_id=f.report_id AND l.reporter_id=p_user_id
          AND m.status IN ('verified','recovered')
       )
     )
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public_thumbnail_key(p_report_id BIGINT,p_sensitive_categories TEXT[])
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.photo_thumb_key FROM report_search_index r
   WHERE r.report_id=p_report_id AND r.type='found' AND NOT r.is_hidden
     AND NOT (r.category=ANY(COALESCE(p_sensitive_categories,ARRAY[]::text[])))
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION reserve_found_verification_attempt(p_found_report_id BIGINT,p_limit INTEGER)
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO found_report_verification_limits(found_report_id,attempts_used)
  VALUES(p_found_report_id,1)
  ON CONFLICT(found_report_id) DO UPDATE
    SET attempts_used=found_report_verification_limits.attempts_used+1,
        updated_at=now()
    WHERE found_report_verification_limits.attempts_used < p_limit
      AND found_report_verification_limits.locked_at IS NULL
  RETURNING attempts_used;
$$;

CREATE OR REPLACE FUNCTION record_user_action(p_user_id TEXT,p_action TEXT,p_limit INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO user_action_limits(user_id,action,day,request_count)
  VALUES(p_user_id,p_action,CURRENT_DATE,1)
  ON CONFLICT(user_id,action,day) DO UPDATE
    SET request_count=user_action_limits.request_count+1,updated_at=now()
    WHERE user_action_limits.request_count < p_limit
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION record_ip_action(p_ip_hash TEXT,p_action TEXT,p_limit INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO ip_action_limits(ip_hash,action,minute_bucket,request_count)
  VALUES(p_ip_hash,p_action,date_trunc('minute',now()),1)
  ON CONFLICT(ip_hash,action,minute_bucket) DO UPDATE
    SET request_count=ip_action_limits.request_count+1
    WHERE ip_action_limits.request_count < p_limit
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION enqueue_report_match(p_report_id BIGINT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO matching_queue(report_id) VALUES(p_report_id)
  ON CONFLICT(report_id) DO NOTHING
  RETURNING true;
$$;

CREATE OR REPLACE FUNCTION insert_notification_event(
  p_recipient_id TEXT,p_report_id BIGINT,p_match_id BIGINT,p_kind TEXT,p_message TEXT
)
RETURNS BIGINT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO notification_events(recipient_id,report_id,match_id,kind,message)
  VALUES(p_recipient_id,p_report_id,p_match_id,p_kind,p_message)
  RETURNING id;
$$;

CREATE OR REPLACE FUNCTION report_status_for_owner(p_report_id BIGINT,p_user_id TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT CASE
    WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=p_report_id OR m.found_report_id=p_report_id) AND m.status='recovered') THEN 'recovered'
    WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=p_report_id OR m.found_report_id=p_report_id) AND m.status='verified') THEN 'verified'
    WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=p_report_id OR m.found_report_id=p_report_id) AND m.status IN ('suggested','accepted')) THEN 'matched'
    ELSE (SELECT r.status FROM reports r WHERE r.id=p_report_id AND r.user_id=p_user_id)
  END;
$$;

CREATE OR REPLACE FUNCTION find_owner_preferences(p_user_id TEXT)
RETURNS TABLE(email_matches BOOLEAN,email_status BOOLEAN)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT COALESCE(p.email_matches,true),COALESCE(p.email_status,true)
    FROM (SELECT p_user_id AS user_id) u
    LEFT JOIN user_preferences p ON p.user_id=u.user_id;
$$;

CREATE OR REPLACE FUNCTION log_audit_event(
  p_actor_id TEXT,p_action TEXT,p_target_type TEXT,p_target_id TEXT,p_ip_hash TEXT,p_user_agent TEXT
)
RETURNS BIGINT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  INSERT INTO audit_events(actor_id,action,target_type,target_id,ip_hash,user_agent)
  VALUES(p_actor_id,p_action,p_target_type,p_target_id,p_ip_hash,left(p_user_agent,300))
  RETURNING id;
$$;

CREATE OR REPLACE FUNCTION sync_reports_from_match()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_status TEXT;
BEGIN
  IF TG_OP='UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
  FOREACH v_status IN ARRAY ARRAY['open','matched','verified','recovered'] LOOP
    -- no-op placeholder to keep function side effects isolated below
    EXIT;
  END LOOP;
  UPDATE reports r SET status=CASE
    WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status='recovered') THEN 'recovered'
    WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status='verified') THEN 'verified'
    WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status IN ('suggested','accepted')) THEN 'matched'
    WHEN r.status IN ('matched','verified','recovered') THEN 'open'
    ELSE r.status
  END, updated_at=now()
  WHERE r.id IN (NEW.lost_report_id,NEW.found_report_id);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS matches_sync_report_status ON matches;
CREATE TRIGGER matches_sync_report_status
AFTER INSERT OR UPDATE OF status ON matches
FOR EACH ROW EXECUTE FUNCTION sync_reports_from_match();

CREATE OR REPLACE FUNCTION karma_user_summary(p_user_id TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT jsonb_build_object(
    'total',COALESCE((SELECT sum(points)::int FROM karma_events WHERE user_id=p_user_id),0)
         + COALESCE((SELECT sum(points)::int FROM karma_awards WHERE beneficiary_id=p_user_id),0),
    'history',COALESCE((SELECT jsonb_agg(row_to_json(h)) FROM (
      SELECT points,reason,created_at FROM (
        SELECT points,reason,created_at FROM karma_events WHERE user_id=p_user_id
        UNION ALL
        SELECT points,reason,created_at FROM karma_awards WHERE beneficiary_id=p_user_id
      ) x ORDER BY created_at DESC LIMIT 20
    ) h),'[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION karma_leaderboard()
RETURNS TABLE(rank BIGINT,points INTEGER)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT row_number() OVER(ORDER BY sum(points) DESC),sum(points)::int
    FROM karma_awards GROUP BY beneficiary_id ORDER BY sum(points) DESC LIMIT 10;
$$;

CREATE OR REPLACE FUNCTION admin_report_flags()
RETURNS TABLE(id BIGINT,report_id BIGINT,reason TEXT,note TEXT,status TEXT,created_at TIMESTAMPTZ,report_title TEXT,category TEXT,location_name TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT f.id,f.report_id,f.reason,f.note,f.status,f.created_at,r.title,r.category,r.location_name
    FROM report_flags f JOIN reports r ON r.id=f.report_id
   ORDER BY f.created_at DESC LIMIT 100;
$$;
