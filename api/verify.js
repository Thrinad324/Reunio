import { db } from 'hatchable';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed } from 'lib/security.js';
export const access = 'user';
export const methods = ['POST'];
function normalize(value) {
  return String(value || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function editDistance(a,b) {
  const row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){let diagonal=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const above=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));diagonal=above;}}
  return row[b.length];
}
function clueMatches(answer,expected) {
  const a=normalize(answer),e=normalize(expected); if(!a||!e)return false;if(a===e)return true;
  const at=new Set(a.split(' ')),et=new Set(e.split(' '));
  if([...at].filter(x=>et.has(x)).length/Math.max(at.size,et.size)>=0.6)return true;
  const x=a.replace(/ /g,''),y=e.replace(/ /g,'');
  return Math.max(x.length,y.length)>0&&editDistance(x,y)<=Math.min(3,Math.max(1,Math.floor(Math.max(x.length,y.length)*0.15)));
}
export default async function(req,res){
  if(!await mutationAllowed(req,res))return;
  const id=Number(req.body?.match_id),answers=req.body?.answers;
  if(!Number.isInteger(id)||!Array.isArray(answers)||answers.length!==3||answers.some(x=>typeof x!=='string'||!x.trim()||x.length>120))return res.status(400).json({error:'Answer all three verification questions.'});
  const match=(await db.query('SELECT * FROM owner_verification_clues($1,$2)',[id,req.user.id])).rows[0];
  if(!match)return res.status(404).json({error:'Match not found.'});
  if(['verified','recovered'].includes(match.match_status))return res.status(409).json({error:'This match is already verified.'});
  if(match.match_status!=='accepted')return res.status(409).json({error:'Both people must accept the match before ownership can be verified.'});
  const used=(await db.query('SELECT count(*)::int AS total FROM verification_attempts WHERE match_id=$1 AND user_id=$2',[id,req.user.id])).rows[0].total;
  if(used>=2)return res.status(429).json({error:'Maximum verification attempts reached.'});
  const expected=[match.clue_one,match.clue_two,match.clue_three];
  const correct=answers.reduce((n,a,i)=>n+(clueMatches(a,expected[i])?1:0),0);
  const attempt=await db.query('INSERT INTO verification_attempts(match_id,user_id,found_report_id,answers,score,passed,attempt_number) VALUES($1,$2,(SELECT found_report_id FROM matches WHERE id=$1),$3::jsonb,$4,$5,$6) ON CONFLICT(match_id,user_id,attempt_number) DO NOTHING RETURNING id',[id,req.user.id,JSON.stringify(answers.map(x=>x.slice(0,120))),correct/3,correct>=2,used+1]);
  if(!attempt.rows[0])return res.status(429).json({error:'Verification attempt already used. Refresh to check remaining attempts.'});
  if(correct>=2){
    const verified=await db.query('SELECT * FROM mark_match_verified($1,$2)',[id,req.user.id]);
    if(!verified.rows[0])return res.status(409).json({error:'This match changed. Refresh your dashboard.'});
    const finder=verified.rows[0].finder_id;
    await db.query('SELECT insert_notification_event($1,$2,$3,$4,$5)',[finder,verified.rows[0].found_report_id,id,'verified','The owner passed the private ownership check. Arrange the secure pickup from your dashboard.']);
    await sendTransactionalToUsers([finder],'Ownership verified','The owner passed the private ownership check. Arrange a secure pickup from your dashboard.');
  }
  return res.json({passed:correct>=2,attempts_remaining:correct>=2?0:Math.max(0,2-used-1),message:correct>=2?'Ownership verified. The finder can now arrange a secure handoff.':'Those details did not match. Check what you know about the item and try once more.'});
}
