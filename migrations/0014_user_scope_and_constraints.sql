-- Forward-only hardening for user-scoped app routes.
-- The base migration already has CHECK constraints for report type/status and match status;
-- assert the allowed values here without weakening existing constraints.
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_type_check;
ALTER TABLE reports ADD CONSTRAINT reports_type_check CHECK (type IN ('lost','found'));
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE reports ADD CONSTRAINT reports_status_check CHECK (status IN ('open','matched','pending_verification','verified','recovered','closed'));
ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_status_check;
ALTER TABLE matches ADD CONSTRAINT matches_status_check CHECK (status IN ('suggested','accepted','rejected','verified','recovered'));

CREATE OR REPLACE FUNCTION create_owner_recovery_token(p_match_id BIGINT,p_owner_id TEXT,p_token_hash TEXT)
RETURNS TABLE(token_id BIGINT,expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  DELETE FROM recovery_tokens
   WHERE match_id=p_match_id AND used_at IS NULL AND expires_at<=now();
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

CREATE OR REPLACE FUNCTION list_user_reports(p_user_id TEXT)
RETURNS TABLE(id BIGINT,type TEXT,category TEXT,title TEXT,location_name TEXT,occurred_at TIMESTAMPTZ,created_at TIMESTAMPTZ,status TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.id,r.type,r.category,r.title,r.location_name,r.occurred_at,r.created_at,
         report_status_for_owner(r.id,p_user_id)
    FROM reports r
   WHERE r.user_id=p_user_id
   ORDER BY r.created_at DESC
   LIMIT 50;
$$;
