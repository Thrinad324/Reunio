import { db } from 'hatchable';
import { mutationAllowed } from 'lib/security.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  const id=Number(req.body?.match_id),decision=String(req.body?.response||'');
  if(!Number.isInteger(id)||!['accept','reject'].includes(decision))return res.status(400).json({error:'Choose a match and accept or reject it.'});
  const result=(await db.query('SELECT * FROM respond_to_match($1,$2,$3)',[id,req.user.id,decision])).rows[0];
  if(!result)return res.status(404).json({error:'Match not found or no longer available.'});
  const message=decision==='reject'?'A possible match was declined. This suggestion is now closed.':result.status==='accepted'?'Both people accepted this possible match. The owner can now verify ownership.':'The other participant accepted this possible match. Review it from your dashboard.';
  await db.query('SELECT insert_notification_event($1,NULL,$2,$3,$4)',[result.other_user_id,id,decision==='reject'?'match_rejected':'match_accepted',message]);
  if(decision==='accept')await sendTransactionalToUsers([result.other_user_id],'A possible match was accepted','A participant accepted a possible item match. Sign in to review it and continue the secure verification process.');
  return res.json({ok:true,status:result.status,owner_response:result.owner_response,finder_response:result.finder_response,message});
}
