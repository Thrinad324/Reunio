import { db, scheduler, config } from 'hatchable';
import { matchingAgent } from 'lib/agents.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
export const access='scheduler';
export const methods=['POST'];
export default async function(req,res){
  const queued=(await db.query('SELECT q.report_id,r.reporter_id,r.type,r.category,r.title,r.description,r.visual_description,r.location_name,r.occurred_at FROM matching_queue q JOIN report_search_index r ON r.report_id=q.report_id ORDER BY q.queued_at LIMIT 5')).rows;
  const threshold=Math.max(1,Math.min(100,Number(await config.get('matching_threshold'))||50));
  let processed=0,created=0;
  for(const report of queued){
    const candidates=(await db.query('SELECT * FROM match_candidates_for_report($1,$2,$3,$4,$5)',[report.report_id,report.reporter_id,report.type,report.category,report.occurred_at])).rows;
    const scored=candidates.map(candidate=>{
      const lost=report.type==='lost'?report:candidate;
      const found=report.type==='found'?report:candidate;
      return {lost,found,score:matchingAgent(lost,found)};
    }).filter(item=>item.score.score>=threshold).sort((a,b)=>b.score.score-a.score.score).slice(0,3);
    for(const item of scored){
      const result=await db.query('SELECT create_match_for_actor($1,$2,$3,$4,$5,$6,$7,$8) AS match_id',[
        item.lost.report_id||item.lost.candidate_id,item.found.report_id||item.found.candidate_id,
        report.reporter_id,item.score.score,item.score.image_score,item.score.text_score,
        item.score.location_score,item.score.time_score
      ]);
      const matchId=result.rows[0]?.match_id;
      if(matchId){
        created++;
        const parties=(await db.query('SELECT * FROM get_match_parties($1,$2)',[matchId,report.reporter_id])).rows[0];
        if(parties)await sendTransactionalToUsers([parties.owner_id,parties.finder_id],'A possible Reunio match was found','A possible match was found for one of your reports. Sign in to review the lead and respond. Private ownership clues are never included in email.');
      }
    }
    await db.query('DELETE FROM matching_queue WHERE report_id=$1',[report.report_id]);
    processed++;
  }
  if(queued.length===5)await scheduler.now('/api/jobs/match-queue');
  return res.json({processed,matches_created:created,more:queued.length===5});
}
