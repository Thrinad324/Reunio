import { db, auth } from 'hatchable';
export const access = 'public';
export const methods = ['GET'];
export default async function (req, res) {
  await auth.getUser(req);
  const result = await db.query('SELECT id,name FROM campus_locations ORDER BY name');
  return res.json({ locations: result.rows });
}
