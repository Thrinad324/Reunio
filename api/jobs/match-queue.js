import { db, scheduler } from 'hatchable';
import { rankCandidates, MATCH_THRESHOLD, MATCH_WINDOW_HOURS } from 'lib/agents.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { numericSetting, sensitiveCategories, isSensitiveCategory } from 'lib/security.js';
import { REVIEW_BAND, MAX_REVIEWS_PER_RUN, needsReview, blendScores, reviewAllowed, reviewMatch } from 'lib/review.js';

export const access = 'scheduler';
export const methods = ['POST'];

const BATCH_SIZE = 5;

const QUEUE_SQL =
  'SELECT q.report_id,r.reporter_id,r.type,r.category,r.title,r.description,r.visual_description,r.location_name,r.occurred_at ' +
  'FROM matching_queue q JOIN report_search_index r ON r.report_id=q.report_id ORDER BY q.queued_at LIMIT $1';

async function matchingSettings() {
  return {
    threshold: await numericSetting('matching_threshold', MATCH_THRESHOLD),
    windowHours: await numericSetting('matching_window_hours', MATCH_WINDOW_HOURS, { max: 8760 })
  };
}

async function createMatch(report, { lost, found, score }) {
  const result = await db.query('SELECT create_match_for_actor($1,$2,$3,$4,$5,$6,$7,$8) AS match_id', [
    lost.report_id || lost.candidate_id,
    found.report_id || found.candidate_id,
    report.reporter_id,
    score.score, score.image_score, score.text_score, score.location_score, score.time_score
  ]);
  const matchId = result.rows[0]?.match_id;
  if (!matchId) return false;
  const parties = (await db.query('SELECT * FROM get_match_parties($1,$2)', [matchId, report.reporter_id])).rows[0];
  if (parties) {
    await sendTransactionalToUsers(
      [parties.owner_id, parties.finder_id],
      'A possible Reunio match was found',
      'A possible match was found for one of your reports. Sign in to review the lead and respond. Private ownership clues are never included in email.'
    );
  }
  return true;
}

/**
 * Multi-agent step: the rule-based matcher scores every pair; pairs near the threshold get a
 * second opinion from the Gemini reviewer agent, whose probability is blended into the score.
 */
async function reviewBorderline(pairs, threshold, budget, isSensitive) {
  for (const pair of pairs) {
    if (budget.left <= 0 || !needsReview(pair.score.score, threshold)) continue;
    if (!await reviewAllowed(pair.lost, pair.found, isSensitive)) continue;
    budget.left--;
    const probability = await reviewMatch(pair.lost, pair.found);
    if (probability === null) continue;
    budget.reviewed++;
    pair.score = { ...pair.score, score: blendScores(pair.score.score, probability), ai_probability: probability };
  }
  return pairs.filter(pair => pair.score.score >= threshold);
}

/** Scheduler job: scores queued reports against opposite-type candidates and suggests up to three matches each. */
export default async function matchQueue(req, res) {
  const queued = (await db.query(QUEUE_SQL, [BATCH_SIZE])).rows;
  const settings = await matchingSettings();
  const categories = await sensitiveCategories();
  const isSensitive = category => isSensitiveCategory(category, categories);
  const budget = { left: MAX_REVIEWS_PER_RUN, reviewed: 0 };
  let created = 0;
  for (const report of queued) {
    const candidates = (await db.query(
      'SELECT * FROM match_candidates_for_report($1,$2,$3,$4,$5)',
      [report.report_id, report.reporter_id, report.type, report.category, report.occurred_at]
    )).rows;
    const ranked = rankCandidates(report, candidates, { ...settings, threshold: settings.threshold - REVIEW_BAND });
    for (const candidate of await reviewBorderline(ranked, settings.threshold, budget, isSensitive)) {
      if (await createMatch(report, candidate)) created++;
    }
    await db.query('DELETE FROM matching_queue WHERE report_id=$1', [report.report_id]);
  }
  const more = queued.length === BATCH_SIZE;
  if (more) await scheduler.now('/api/jobs/match-queue');
  return res.json({ processed: queued.length, matches_created: created, ai_reviews: budget.reviewed, more });
}
