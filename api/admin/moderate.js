import { db, storage } from 'hatchable';
import { audit, mutationAllowed } from 'lib/security.js';
export const access='admin';
export const methods=['POST','DELETE'];
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  if(req.method==='DELETE'){
    const id=Number(req.body?.report_id);if(!Number.isInteger(id))return res.status(400).json({error:'Choose a report.'});
    const row=(await db.query('DELETE FROM reports WHERE id=$1 RETURNING id,user_id,photo_key,photo_thumb_key',[id])).rows[0];
    if(!row)return res.status(404).json({error:'Report not found.'});
    for(const key of [row.photo_key,row.photo_thumb_key].filter(Boolean)){try{await storage.del(key);}catch(error){}}
    await audit(req,req.member?.id,'admin_delete_report','report',id);
    return res.json({ok:true});
  }
  const id=Number(req.body?.match_id),action=String(req.body?.action||'');
  if(!Number.isInteger(id)||!['unmatch','force_close'].includes(action))return res.status(400).json({error:'Choose a valid moderation action.'});
  const pair=(await db.query("UPDATE matches SET status='rejected',owner_response='rejected',finder_response='rejected' WHERE id=$1 AND status IN ('suggested','accepted','verified') RETURNING lost_report_id,found_report_id",[id])).rows[0];
  if(!pair)return res.status(404).json({error:'Active match not found.'});
  if(action==='force_close'){
    await db.query("UPDATE reports SET status='closed',updated_at=now() WHERE id IN ($1,$2) AND NOT EXISTS(SELECT 1 FROM matches m WHERE (m.lost_report_id=reports.id OR m.found_report_id=reports.id) AND m.status IN ('suggested','accepted','verified'))",[pair.lost_report_id,pair.found_report_id]);
  }
  await audit(req,req.member?.id,'admin_'+action,'match',id);
  return res.json({ok:true,message:action==='force_close'?'Match force-closed without awarding recovery karma.':'Match removed; reports can be matched again.'});
}
