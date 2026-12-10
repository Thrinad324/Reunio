import { db, storage } from 'hatchable';
export const access='scheduler';
export const methods=['POST'];
export default async function(req,res){
  if(req.headers['x-hatchable-trigger']!=='user-deleting')return res.status(403).json({error:'Platform-invoked only.'});
  const user=req.body?.user,mode=req.body?.mode,userId=String(user?.id||'');
  if(!userId||!['delete','anonymize'].includes(mode))return res.status(400).json({error:'Missing deletion subject or mode.'});
  const reports=(await db.query('SELECT id,photo_key,photo_thumb_key FROM reports WHERE user_id=$1',[userId])).rows;
  for(const report of reports)for(const key of [report.photo_key,report.photo_thumb_key].filter(Boolean)){try{await storage.del(key);}catch(error){console.error('user photo cleanup failed',{reportId:report.id});}}
  await db.transaction([
    {sql:'DELETE FROM notification_events WHERE recipient_id=$1 OR report_id IN (SELECT id FROM reports WHERE user_id=$1) OR match_id IN (SELECT id FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=$1) OR found_report_id IN (SELECT id FROM reports WHERE user_id=$1))',params:[userId]},
    {sql:'DELETE FROM karma_awards WHERE beneficiary_id=$1 OR match_id IN (SELECT id FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=$1) OR found_report_id IN (SELECT id FROM reports WHERE user_id=$1))',params:[userId]},
    {sql:'DELETE FROM notifications WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM karma_events WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM verification_attempts WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM private_clues WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM photo_consents WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM terms_acceptances WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM user_preferences WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM user_action_limits WHERE user_id=$1',params:[userId]},
    {sql:'DELETE FROM report_flags WHERE reporter_id=$1 OR report_id IN (SELECT id FROM reports WHERE user_id=$1)',params:[userId]},
    {sql:'DELETE FROM audit_events WHERE actor_id=$1',params:[userId]},
    {sql:'DELETE FROM recovery_tokens WHERE match_id IN (SELECT id FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=$1) OR found_report_id IN (SELECT id FROM reports WHERE user_id=$1))',params:[userId]},
    {sql:'DELETE FROM matches WHERE lost_report_id IN (SELECT id FROM reports WHERE user_id=$1) OR found_report_id IN (SELECT id FROM reports WHERE user_id=$1)',params:[userId]},
    {sql:'DELETE FROM reports WHERE user_id=$1',params:[userId]}
  ]);
  return res.json({ok:true,deleted_reports:reports.length,mode});
}
