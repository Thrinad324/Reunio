import { db, auth } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';
export const access='public';
export const methods=['GET'];
export default async function(req,res){
  await auth.getUser(req);
  const categories=await sensitiveCategories();
  const payload=(await db.query('SELECT public_home_payload($1::text[],$2) AS payload',[categories,9])).rows[0]?.payload||{};
  return res.json(payload.stats||{recovered:0,active:0,recovery_rate:0});
}
