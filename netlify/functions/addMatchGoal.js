import { neon } from '@netlify/neon';
import { validateAdmin } from './validateAdmin.js';
import { recomputeMatchResult } from './recomputeMatchResult.js';

const sql = neon();

export const handler = async (event) => {
  if (!validateAdmin(event)) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: 'Unauthorized' }),
      headers: { 'Access-Control-Allow-Origin': '*' },
    };
  }

  try {
    const { match_id, team_id, player_id } = JSON.parse(event.body);

    if (!match_id || !team_id || !player_id) {
      return {
        statusCode: 400,
        body: 'Missing match_id, team_id or player_id',
      };
    }

    const insertedGoal = await sql`
      INSERT INTO match_goals (match_id, team_id, player_id)
      VALUES (${match_id}, ${team_id}, ${player_id})
      RETURNING id;
    `;
    // Increment the goals count for the player
    await sql`
      UPDATE players
      SET goals = goals + 1
      WHERE id = ${player_id};
    `;

    const result = await recomputeMatchResult(sql, match_id);

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Goal added and player goals updated successfully',
        goal_id: insertedGoal[0]?.id,
        result,
      }),
      headers: { 'Access-Control-Allow-Origin': '*' },
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
      headers: { 'Access-Control-Allow-Origin': '*' },
    };
  }
};
