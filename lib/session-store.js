/**
 * Simple in-memory session store for demo purposes.
 * 
 * WARNING: This resets on each deployment and doesn't scale across
 * multiple serverless instances. For production, use Redis, DynamoDB, etc.
 */

const sessions = new Map();

// Session TTL: 10 minutes
const SESSION_TTL_MS = 10 * 60 * 1000;

/**
 * Create a new verification session
 * @param {string} sessionId - Unique session identifier
 * @param {object} data - Session data (request details, nonce, etc.)
 */
function createSession(sessionId, data) {
  sessions.set(sessionId, {
    ...data,
    status: 'pending',
    createdAt: Date.now(),
    response: null
  });
  
  // Auto-cleanup after TTL
  setTimeout(() => {
    sessions.delete(sessionId);
  }, SESSION_TTL_MS);
}

/**
 * Get session by ID
 * @param {string} sessionId 
 * @returns {object|null}
 */
function getSession(sessionId) {
  return sessions.get(sessionId) || null;
}

/**
 * Update session with verification response
 * @param {string} sessionId 
 * @param {object} response - Parsed VP token data
 */
function updateSessionWithResponse(sessionId, response) {
  const session = sessions.get(sessionId);
  if (session) {
    session.status = 'completed';
    session.response = response;
    session.completedAt = Date.now();
  }
}

/**
 * Mark session as failed
 * @param {string} sessionId 
 * @param {string} error - Error message
 */
function failSession(sessionId, error) {
  const session = sessions.get(sessionId);
  if (session) {
    session.status = 'failed';
    session.error = error;
  }
}

module.exports = {
  createSession,
  getSession,
  updateSessionWithResponse,
  failSession
};
