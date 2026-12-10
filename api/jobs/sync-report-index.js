import { db, scheduler } from 'hatchable';

export const access = 'scheduler';
export const methods = ['POST'];

export default async function (req, res) {
  const reportId = Number(req.body?.report_id || 0);
  let rows;
  if (reportId) {
    rows = (await db.query(
      'SELECT id,user_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at,photo_key,photo_thumb_key,photo_ai_status,is_hidden FROM reports WHERE id=$1',
      [reportId]
    )).rows;
  } else {
    rows = (await db.query(
      "SELECT r.id,r.user_id,r.type,r.category,r.title,r.description,r.visual_description,r.location_name,r.occurred_at,r.status,r.created_at,r.photo_key,r.photo_thumb_key,r.photo_ai_status,r.is_hidden FROM reports r LEFT JOIN report_search_index i ON i.report_id=r.id WHERE i.report_id IS NULL OR (r.type='found' AND NOT EXISTS(SELECT 1 FROM verification_clue_lookup v WHERE v.report_id=r.id)) ORDER BY r.created_at LIMIT 20"
    )).rows;
  }

  let synced = 0;
  for (const report of rows) {
    await db.query(
      'INSERT INTO report_search_index(report_id,reporter_id,type,category,title,description,visual_description,location_name,occurred_at,status,created_at,photo_key,photo_thumb_key,photo_ai_status,is_hidden) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT(report_id) DO UPDATE SET reporter_id=EXCLUDED.reporter_id,type=EXCLUDED.type,category=EXCLUDED.category,title=EXCLUDED.title,description=EXCLUDED.description,visual_description=EXCLUDED.visual_description,location_name=EXCLUDED.location_name,occurred_at=EXCLUDED.occurred_at,status=EXCLUDED.status,created_at=EXCLUDED.created_at,photo_key=EXCLUDED.photo_key,photo_thumb_key=EXCLUDED.photo_thumb_key,photo_ai_status=EXCLUDED.photo_ai_status,is_hidden=EXCLUDED.is_hidden',
      [report.id,report.user_id,report.type,report.category,report.title,report.description,report.visual_description,report.location_name,report.occurred_at,report.status,report.created_at,report.photo_key,report.photo_thumb_key,report.photo_ai_status,report.is_hidden]
    );
    if (report.type === 'found') {
      const clue = (await db.query(
        'SELECT clue_one,clue_two,clue_three FROM private_clues WHERE report_id=$1',
        [report.id]
      )).rows[0];
      if (clue) {
        await db.query(
          'INSERT INTO verification_clue_lookup(report_id,contributor_id,clue_one,clue_two,clue_three) VALUES($1,$2,$3,$4,$5) ON CONFLICT(report_id) DO UPDATE SET contributor_id=EXCLUDED.contributor_id,clue_one=EXCLUDED.clue_one,clue_two=EXCLUDED.clue_two,clue_three=EXCLUDED.clue_three',
          [report.id,report.user_id,clue.clue_one,clue.clue_two,clue.clue_three]
        );
      }
    }
    await db.query(
      'INSERT INTO matching_queue(report_id) VALUES($1) ON CONFLICT(report_id) DO NOTHING',
      [report.id]
    );
    synced++;
  }
  if (synced) await scheduler.now('/api/jobs/match-queue');
  return res.json({ synced, more: rows.length === 20 });
}
