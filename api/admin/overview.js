import { db } from 'hatchable';
export const access='admin';
export const methods=['GET'];
export default async function(req,res){
  const [counts,recent,matches,top]=await Promise.all([
    db.query("SELECT count(*)::int AS reports,count(*) FILTER(WHERE status='open')::int AS open,count(*) FILTER(WHERE status='matched')::int AS matched,count(*) FILTER(WHERE status='verified')::int AS verified,count(*) FILTER(WHERE status='recovered')::int AS recovered FROM reports"),
    db.query("SELECT r.id,r.type,r.title,r.category,r.location_name,CASE WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status='recovered') THEN 'recovered' WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status='verified') THEN 'verified' WHEN EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status IN ('suggested','accepted')) THEN 'matched' ELSE r.status END AS status,r.created_at FROM reports r ORDER BY r.created_at DESC LIMIT 20"),
    db.query("SELECT m.id,m.status,m.score,l.title AS lost_title,f.title AS found_title,m.created_at FROM matches m JOIN reports l ON l.id=m.lost_report_id JOIN reports f ON f.id=m.found_report_id ORDER BY m.created_at DESC LIMIT 20"),
    db.query("SELECT row_number() OVER(ORDER BY points DESC) AS rank,points FROM (SELECT beneficiary_id,sum(points)::int AS points FROM karma_awards GROUP BY beneficiary_id ORDER BY points DESC LIMIT 10) top_helpers ORDER BY points DESC")
  ]);
  return res.json({counts:counts.rows[0],recent:recent.rows,matches:matches.rows,karma:top.rows});
}
