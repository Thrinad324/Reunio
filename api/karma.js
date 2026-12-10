import { db } from 'hatchable';
import { requirePolicyAcceptance } from 'lib/security.js';

export const access = 'user';
export const methods = ['GET'];

/** The user's karma total, history, rank and the anonymous leaderboard. */
export default async function karma(req, res) {
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const [summaryResult, board, rankResult] = await Promise.all([
    db.query('SELECT karma_user_summary($1) AS summary', [req.user.id]),
    db.query('SELECT * FROM karma_leaderboard()'),
    db.query('SELECT karma_rank_for_user($1) AS rank', [req.user.id])
  ]);
  const summary = summaryResult.rows[0]?.summary || { total: 0, history: [] };
  return res.json({
    total: Number(summary.total || 0),
    history: summary.history || [],
    leaderboard: board.rows,
    rank: rankResult.rows[0]?.rank || null
  });
}
