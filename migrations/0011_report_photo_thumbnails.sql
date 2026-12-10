ALTER TABLE reports ADD COLUMN IF NOT EXISTS photo_thumb_key TEXT;
ALTER TABLE report_search_index ADD COLUMN IF NOT EXISTS photo_key TEXT;
ALTER TABLE report_search_index ADD COLUMN IF NOT EXISTS photo_thumb_key TEXT;

UPDATE report_search_index i
SET photo_key=r.photo_key, photo_thumb_key=r.photo_thumb_key
FROM reports r
WHERE r.id=i.report_id;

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
  INSERT INTO report_search_index(report_id,reporter_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at,photo_key,photo_thumb_key)
  VALUES(NEW.id,NEW.user_id,NEW.type,NEW.category,NEW.title,NEW.description,NEW.visual_description,NEW.location_name,NEW.occurred_at,NEW.status,NEW.created_at,NEW.photo_key,NEW.photo_thumb_key)
  ON CONFLICT(report_id) DO UPDATE SET
    reporter_id=EXCLUDED.reporter_id,type=EXCLUDED.type,category=EXCLUDED.category,title=EXCLUDED.title,
    description=EXCLUDED.description,visual_description=EXCLUDED.visual_description,
    location_name=EXCLUDED.location_name,occurred_at=EXCLUDED.occurred_at,status=EXCLUDED.status,
    created_at=EXCLUDED.created_at,photo_key=EXCLUDED.photo_key,photo_thumb_key=EXCLUDED.photo_thumb_key;
  RETURN NEW;
END;
$$;
