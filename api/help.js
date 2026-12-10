import { auth } from 'hatchable';
export const access = 'public';
export const methods = ['GET'];
export default async function (req, res) {
  await auth.getUser(req);
  return res.json({
    handoff_mode: 'direct',
    desk_required: false,
    message: 'This hackathon demo does not require a campus desk. Participants coordinate the return directly and confirm receipt in the app.'
  });
}
