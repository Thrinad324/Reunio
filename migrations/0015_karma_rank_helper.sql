CREATE OR REPLACE FUNCTION karma_rank_for_user(p_user_id TEXT)
RETURNS BIGINT
LANGUAGE sql
SECURITY DEFINER
SET search_path = app_65b30c43bfc96c5d
AS $$
  SELECT rank FROM (
    SELECT beneficiary_id,row_number() OVER(ORDER BY sum(points) DESC) AS rank
      FROM karma_awards GROUP BY beneficiary_id
  ) ranked WHERE beneficiary_id=p_user_id;
$$;
