import { auth } from 'hatchable';

export const access = 'public';
export const methods = ['GET'];

/** Handoff guidance shown on the Help page. */
export default async function help(req, res) {
  // Intentionally public: the session is read only so signed-in and anonymous visitors are handled explicitly.
  await auth.getUser(req);
  return res.json({
    handoff_mode: 'direct',
    desk_required: false,
    message: 'This demo has no staffed pickup desk. Participants arrange a return at a public place they both consider safe and confirm receipt in the app.'
  });
}
