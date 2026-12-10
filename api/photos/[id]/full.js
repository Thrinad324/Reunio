import { db, storage } from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
  const id=Number(req.params.id);if(!Number.isInteger(id))return res.status(400).json({error:'Invalid report.'});
  const key=(await db.query('SELECT full_photo_key_for_user($1,$2) AS photo_key',[id,req.user.id])).rows[0]?.photo_key;
  if(!key)return res.status(404).json({error:'Photo not found.'});
  return res.json({url:await storage.url(key,{ttl:30})});
}
