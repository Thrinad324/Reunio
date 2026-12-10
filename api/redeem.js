import { db } from 'hatchable';
import crypto from 'node:crypto';
import { mutationAllowed } from 'lib/security.js';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  const raw=String(req.body?.token||'').trim();
  if(raw.length<30||raw.length>200)return res.status(400).json({error:'Enter a valid pickup token.'});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
  const hash=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
  const redeemed=(await db.query('SELECT * FROM redeem_recovery_token($1,$2)',[hash,req.user.id])).rows[0];
  if(!redeemed)return res.status(404).json({error:'Token is invalid, expired or not assigned to your account.'});
  return res.json({ok:true,match_id:redeemed.match_id,awaiting_owner_confirmation:true,message:'Token accepted. The owner must confirm receipt before the case closes.'});
}
