import { db, storage, config } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
  const categories=await sensitiveCategories();
  const rows=await db.query('SELECT * FROM list_user_matches($1,$2::text[],$3)',[req.user.id,categories,50]);
  const matches=await Promise.all(rows.rows.map(async item=>{
    const {photo_key,...safe}=item;
    return {...safe,photo_url:photo_key?await storage.url(photo_key,{ttl:30}):null};
  }));
  return res.json({matches});
}
