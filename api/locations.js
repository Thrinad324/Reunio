import { db, auth } from 'hatchable';

export const access = 'public';
export const methods = ['GET'];

/** Saved place/area suggestions used by report forms and filters. */
export default async function locations(req, res) {
  // Intentionally public: the session is read only so signed-in and anonymous visitors are handled explicitly.
  await auth.getUser(req);
  const result = await db.query(
    "SELECT id,name FROM campus_locations WHERE lower(name) NOT IN (" +
    "'main library','central canteen','block a','block b','block c','computer lab 1','computer lab 2'," +
    "'auditorium','sports ground','gym','boys hostel','girls hostel','parking lot','main gate','admin block','seminar hall','bus stop'" +
    ") ORDER BY name"
  );
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.json({ locations: result.rows });
}
