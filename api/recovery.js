import { db } from 'hatchable';
import crypto from 'node:crypto';
import { recoveryAgent } from 'lib/agents.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed } from 'lib/security.js';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  const id=Number(req.body?.match_id);if(!Number.isInteger(id))return res.status(400).json({error:'Choose a valid match.'});
  const raw=crypto.randomUUID()+crypto.randomUUID();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
  const hash=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
  const saved=(await db.query('SELECT * FROM create_owner_recovery_token($1,$2,$3)',[id,req.user.id,hash])).rows[0];
  if(!saved)return res.status(404).json({error:'Verified match not found, or an active pickup token already exists.'});
  const finder=(await db.query('SELECT * FROM get_match_parties($1,$2)',[id,req.user.id])).rows[0];
  if(finder?.finder_id){
    await db.query('SELECT insert_notification_event($1,$2,$3,$4,$5)',[finder.finder_id,finder.found_report_id,id,'token_created','The owner created a one-time pickup token. Present it at the agreed return point.']);
    await sendTransactionalToUsers([finder.finder_id],'Pickup token created','The owner created a one-time pickup token. They will share it with you; present it at the agreed return point, then wait for the owner to confirm receipt.');
  }
  const policy=recoveryAgent();
  return res.status(201).json({token:raw,expires_at:saved.expires_at,token_id:saved.token_id,policy:{expires_hours:policy.expiresHours,karma_points:policy.karmaPoints},instruction:'Give this one-time token to the finder. The finder presents it at the agreed return point; you confirm receipt afterwards.'});
}
