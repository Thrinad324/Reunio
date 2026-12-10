import { db } from 'hatchable';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed } from 'lib/security.js';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  const id=Number(req.body?.match_id);if(!Number.isInteger(id))return res.status(400).json({error:'Choose a valid match.'});
  const closed=(await db.query('SELECT * FROM confirm_owner_receipt($1,$2)',[id,req.user.id])).rows[0];
  if(!closed)return res.status(404).json({error:'Match not found, token not redeemed, or receipt already confirmed.'});
  await sendTransactionalToUsers([closed.finder_id],'Your handoff is complete','The owner confirmed receipt of the item. Your successful handoff earned 25 karma points.');
  return res.json({ok:true,message:'Receipt confirmed. The case is closed and the finder has received 25 karma points.'});
}
