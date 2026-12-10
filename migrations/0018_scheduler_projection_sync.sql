-- User-created reports are owner-scoped. Their internal projection is maintained by the scheduler,
-- not by a user-context trigger that cannot write to the collaborator-only projection table.
DROP TRIGGER IF EXISTS reports_sync_search_index ON reports;

CREATE OR REPLACE FUNCTION public_found_items(
  p_sensitive_categories TEXT[],p_limit INTEGER,p_category TEXT DEFAULT NULL,p_location TEXT DEFAULT NULL
)
RETURNS TABLE(report_id BIGINT,category TEXT,display_title TEXT,public_area TEXT,item_date DATE,photo_thumb_key TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT r.report_id,r.category,'Found item'::text,
    CASE
      WHEN lower(r.location_name) LIKE '%library%' THEN 'Library area'
      WHEN lower(r.location_name) LIKE '%canteen%' OR lower(r.location_name) LIKE '%cafe%' THEN 'Food court area'
      WHEN lower(r.location_name) LIKE '%hostel%' THEN 'Hostel area'
      WHEN lower(r.location_name) LIKE '%sport%' OR lower(r.location_name) LIKE '%gym%' THEN 'Sports area'
      WHEN lower(r.location_name) LIKE '%block%' OR lower(r.location_name) LIKE '%lab%' OR lower(r.location_name) LIKE '%seminar%' THEN 'Academic area'
      ELSE 'Campus common area'
    END,
    r.occurred_at::date,r.photo_thumb_key
  FROM report_search_index r
  WHERE r.type='found' AND NOT r.is_hidden
    AND NOT (r.category=ANY(COALESCE(p_sensitive_categories,ARRAY[]::text[])))
    AND r.status IN ('open','matched')
    AND NOT EXISTS(SELECT 1 FROM matches m WHERE m.found_report_id=r.report_id AND m.status IN ('verified','recovered'))
    AND (p_category IS NULL OR r.category=p_category)
    AND (p_location IS NULL OR r.location_name=p_location)
  ORDER BY r.created_at DESC
  LIMIT GREATEST(1,LEAST(COALESCE(p_limit,9),30));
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
     AND NOT EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.report_id OR m.found_report_id=r.report_id) AND m.status IN ('verified','recovered'))
     AND (r.category=p_category OR r.category='Other' OR p_category='Other')
     AND r.occurred_at BETWEEN p_occurred_at-interval '12 hours' AND p_occurred_at+interval '336 hours'
   ORDER BY r.created_at DESC
   LIMIT 80;
$$;
