import { neon } from '@netlify/neon';
import { validateAdmin } from './validateAdmin.js';

const sql = neon();
const CORS_HEADERS = { 'Access-Control-Allow-Origin': '*' };

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Token',
      },
      body: '',
    };
  }

  if (event.httpMethod === 'GET') {
    const month = event.queryStringParameters?.month;
    if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'month must be in YYYY-MM format' }),
      };
    }

    try {
      const rows = await sql`
        WITH selected_award AS (
          SELECT month, player_id, award_name
          FROM monthly_ballon_dor
          WHERE month = COALESCE(
            ${month || null},
            (SELECT MAX(month) FROM monthly_ballon_dor)
          )
          LIMIT 1
        )
        SELECT
          award.month,
          award.award_name AS "awardName",
          p.id,
          p.name,
          p.position,
          p.photo,
          COALESCE((
            SELECT COUNT(*)::int
            FROM match_goals mg
            JOIN matches m ON m.id = mg.match_id
            WHERE mg.player_id = p.id
              AND m.home_team_id IS NOT NULL
              AND m.away_team_id IS NOT NULL
              AND TO_CHAR(m.date::date, 'YYYY-MM') = award.month
          ), 0) AS goals,
          COALESCE((
            SELECT SUM(pms.assists)::int
            FROM player_match_stats pms
            JOIN matches m ON m.id = pms.match_id
            WHERE pms.player_id = p.id
              AND m.home_team_id IS NOT NULL
              AND m.away_team_id IS NOT NULL
              AND TO_CHAR(m.date::date, 'YYYY-MM') = award.month
          ), 0) AS assists,
          COALESCE((
            SELECT SUM(pms.saves)::int
            FROM player_match_stats pms
            JOIN matches m ON m.id = pms.match_id
            WHERE pms.player_id = p.id
              AND m.home_team_id IS NOT NULL
              AND m.away_team_id IS NOT NULL
              AND TO_CHAR(m.date::date, 'YYYY-MM') = award.month
          ), 0) AS saves,
          COALESCE((
            SELECT SUM(pms.defenses)::int
            FROM player_match_stats pms
            JOIN matches m ON m.id = pms.match_id
            WHERE pms.player_id = p.id
              AND m.home_team_id IS NOT NULL
              AND m.away_team_id IS NOT NULL
              AND TO_CHAR(m.date::date, 'YYYY-MM') = award.month
          ), 0) AS defenses
        FROM selected_award award
        JOIN players p ON p.id = award.player_id
        LIMIT 1
      `;

      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify(rows[0] || null),
      };
    } catch (error) {
      console.error('Error fetching monthly Ballon d’Or winner:', error);
      return {
        statusCode: 500,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: error.message }),
      };
    }
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  if (!validateAdmin(event)) {
    return {
      statusCode: 401,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Unauthorized' }),
    };
  }

  try {
    const { month, playerId, awardName = '' } = JSON.parse(event.body || '{}');
    const parsedPlayerId = Number(playerId);
    const normalizedAwardName = typeof awardName === 'string' ? awardName.trim() : null;
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') ||
      !Number.isInteger(parsedPlayerId) ||
      parsedPlayerId < 1 ||
      normalizedAwardName === null ||
      normalizedAwardName.length > 80
    ) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          error: 'A valid month, playerId, and award name (up to 80 characters) are required',
        }),
      };
    }

    const player = await sql`SELECT id FROM players WHERE id = ${parsedPlayerId} LIMIT 1`;
    if (player.length === 0) {
      return {
        statusCode: 404,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Player not found' }),
      };
    }

    await sql`
      INSERT INTO monthly_ballon_dor (month, player_id, award_name)
      VALUES (${month}, ${parsedPlayerId}, ${normalizedAwardName || null})
      ON CONFLICT (month)
      DO UPDATE SET
        player_id = EXCLUDED.player_id,
        award_name = EXCLUDED.award_name,
        updated_at = NOW()
    `;

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: true }),
    };
  } catch (error) {
    console.error('Error saving monthly Ballon d’Or winner:', error);
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
