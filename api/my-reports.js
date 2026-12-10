import { db } from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
  const [reports,summary]=await Promise.all([
    db.query('SELECT * FROM list_user_reports($1)',[req.user.id]),
    db.query('SELECT karma_user_summary($1) AS summary',[req.user.id])
  ]);
  return res.json({reports:reports.rows,karma:Number(summary.rows[0]?.summary?.total||0)});
}
