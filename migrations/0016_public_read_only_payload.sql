-- Public cache is member-scoped. Keep public payload generation read-only so anonymous requests never write to it.
CREATE OR REPLACE FUNCTION public_home_payload(p_sensitive_categories TEXT[],p_limit INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
DECLARE v_stats JSONB; v_reports JSONB; v_sensitive JSONB;
BEGIN
  WITH cases AS (
    SELECT m.id::text AS case_key,m.status
      FROM matches m
     WHERE m.status IN ('suggested','accepted','verified','recovered')
    UNION ALL
    SELECT 'report:'||r.report_id::text,r.status
      FROM report_search_index r
     WHERE NOT EXISTS (
       SELECT 1 FROM matches m
        WHERE (m.lost_report_id=r.report_id OR m.found_report_id=r.report_id)
          AND m.status IN ('suggested','accepted','verified','recovered')
     )
  )
  SELECT jsonb_build_object(
    'recovered',count(*) FILTER(WHERE status='recovered'),
    'active',count(*) FILTER(WHERE status IN ('open','matched','pending_verification','verified','suggested','accepted')),
    'total',count(*),
    'recovery_rate',CASE WHEN count(*)=0 THEN 0 ELSE round(100.0*count(*) FILTER(WHERE status='recovered')/count(*))::int END,
    'recovery_rate_definition','Recovered cases divided by all active or closed cases. A matched pair counts once.'
  ) INTO v_stats FROM cases;
  SELECT COALESCE(jsonb_agg(to_jsonb(items)),'[]'::jsonb) INTO v_reports
    FROM public_found_items(p_sensitive_categories,p_limit) items;
  SELECT COALESCE(jsonb_agg(to_jsonb(items)),'[]'::jsonb) INTO v_sensitive
    FROM public_sensitive_counts(p_sensitive_categories) items;
  RETURN jsonb_build_object('stats',v_stats,'reports',v_reports,'sensitive_counts',v_sensitive);
END;
$$;
