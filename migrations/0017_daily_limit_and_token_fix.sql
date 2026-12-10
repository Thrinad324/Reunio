CREATE OR REPLACE FUNCTION create_owner_recovery_token(p_match_id BIGINT,p_owner_id TEXT,p_token_hash TEXT)
RETURNS TABLE(token_id BIGINT,expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
BEGIN
  DELETE FROM recovery_tokens rt
   WHERE rt.match_id=p_match_id AND rt.used_at IS NULL AND rt.expires_at<=now();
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
