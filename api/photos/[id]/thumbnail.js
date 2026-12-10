import { db, storage, auth } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';
export const access='public';
export const methods=['GET'];
export default async function(req,res){
  await auth.getUser(req);
  const id=Number(req.params.id);if(!Number.isInteger(id))return res.status(400).json({error:'Invalid report.'});
  const categories=await sensitiveCategories();
  const key=(await db.query('SELECT public_thumbnail_key($1,$2::text[]) AS photo_key',[id,categories])).rows[0]?.photo_key;
  if(!key)return res.status(404).json({error:'Thumbnail not found.'});
  return res.json({url:await storage.url(key,{ttl:1800})});
}
