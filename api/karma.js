import { db } from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
  const summary=(await db.query('SELECT karma_user_summary($1) AS summary',[req.user.id])).rows[0]?.summary||{total:0,history:[]};
  const board=await db.query('SELECT * FROM karma_leaderboard()');
  const position=(await db.query('SELECT karma_rank_for_user($1) AS rank',[req.user.id])).rows[0]?.rank||null;
  return res.json({total:Number(summary.total||0),history:summary.history||[],leaderboard:board.rows,rank:position});
}
