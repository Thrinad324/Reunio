import { db } from 'hatchable';
import { mutationAllowed } from 'lib/security.js';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  const source=String(req.body?.source||''),id=Number(req.body?.id);
  if(!Number.isInteger(id)||!['event','notification'].includes(source))return res.status(400).json({error:'Choose a valid notification.'});
  const result=(await db.query('SELECT mark_notification_read($1,$2,$3) AS updated',[req.user.id,source,id])).rows[0];
  if(!result?.updated)return res.status(404).json({error:'Notification not found.'});
  return res.json({ok:true});
}
