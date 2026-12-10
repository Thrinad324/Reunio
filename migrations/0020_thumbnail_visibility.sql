CREATE OR REPLACE FUNCTION public_thumbnail_key(p_report_id BIGINT,p_sensitive_categories TEXT[])
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.photo_thumb_key
    FROM report_search_index r
   WHERE r.report_id=p_report_id
     AND r.type='found'
     AND r.status IN ('open','matched')
     AND NOT r.is_hidden
     AND NOT (r.category=ANY(COALESCE(p_sensitive_categories,ARRAY[]::text[])))
     AND NOT EXISTS(SELECT 1 FROM matches m WHERE m.found_report_id=r.report_id AND m.status IN ('verified','recovered'))
   LIMIT 1;
$$;
