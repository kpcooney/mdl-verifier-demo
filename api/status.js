const { getSession } = require('../lib/session-store');

/**
 * Check the status of a verification session.
 * Frontend polls this to know when wallet has responded.
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { sessionId } = req.query;

  if (!sessionId) {
    return res.status(400).json({ error: 'Missing sessionId parameter' });
  }

  const session = await getSession(sessionId);

  if (!session) {
    return res.status(404).json({
      error: 'Session not found',
      message: 'Session may have expired or never existed'
    });
  }

  // Return session status without sensitive internal data
  const statusResponse = {
    sessionId,
    status: session.status,
    createdAt: new Date(session.createdAt).toISOString(),
    expiresAt: new Date(session.createdAt + 10 * 60 * 1000).toISOString()
  };

  if (session.status === 'completed' && session.response) {
    statusResponse.response = session.response;
    statusResponse.completedAt = new Date(session.completedAt).toISOString();
  }

  if (session.status === 'failed') {
    statusResponse.error = session.error;
  }

  res.status(200).json(statusResponse);
};
