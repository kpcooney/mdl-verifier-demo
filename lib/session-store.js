/**
 * Session store using Vercel KV (Redis) for persistence across serverless instances.
 *
 * Stores sessions with automatic expiration and bidirectional state-to-sessionId mapping.
 */

const { kv } = require('@vercel/kv');

// Session TTL: 10 minutes (in seconds for Redis)
const SESSION_TTL_SECONDS = 10 * 60;

/**
 * Create a new verification session
 * @param {string} sessionId - Unique session identifier
 * @param {object} data - Session data (request details, nonce, state, etc.)
 */
async function createSession(sessionId, data) {
  const sessionData = {
    ...data,
    status: 'pending',
    createdAt: Date.now(),
    response: null
  };

  // Store session data with TTL
  await kv.set(`session:${sessionId}`, sessionData, { ex: SESSION_TTL_SECONDS });

  // Store reverse lookup: state -> sessionId (if state exists)
  if (data.state) {
    await kv.set(`state:${data.state}`, sessionId, { ex: SESSION_TTL_SECONDS });
  }
}

/**
 * Get session by ID
 * @param {string} sessionId
 * @returns {Promise<object|null>}
 */
async function getSession(sessionId) {
  return await kv.get(`session:${sessionId}`);
}

/**
 * Get sessionId by state parameter (for callback correlation)
 * @param {string} state - State parameter from OAuth callback
 * @returns {Promise<string|null>}
 */
async function getSessionIdByState(state) {
  return await kv.get(`state:${state}`);
}

/**
 * Update session with verification response
 * @param {string} sessionId
 * @param {object} response - Parsed VP token data
 */
async function updateSessionWithResponse(sessionId, response) {
  const session = await kv.get(`session:${sessionId}`);
  if (session) {
    session.status = 'completed';
    session.response = response;
    session.completedAt = Date.now();

    // Update with same TTL
    await kv.set(`session:${sessionId}`, session, { ex: SESSION_TTL_SECONDS });
  }
}

/**
 * Mark session as failed
 * @param {string} sessionId
 * @param {string} error - Error message
 */
async function failSession(sessionId, error) {
  const session = await kv.get(`session:${sessionId}`);
  if (session) {
    session.status = 'failed';
    session.error = error;

    // Update with same TTL
    await kv.set(`session:${sessionId}`, session, { ex: SESSION_TTL_SECONDS });
  }
}

module.exports = {
  createSession,
  getSession,
  getSessionIdByState,
  updateSessionWithResponse,
  failSession
};
