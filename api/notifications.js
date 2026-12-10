import { db } from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
  const rows=await db.query('SELECT * FROM user_notifications($1)',[req.user.id]);
  const notifications=rows.rows;
  return res.json({notifications,unread_count:notifications.filter(item=>!item.read_at).length});
}
