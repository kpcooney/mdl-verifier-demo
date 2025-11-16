const { getSessionIdByState, updateSessionWithResponse, failSession } = require('../lib/session-store');
const { parseVPToken } = require('../lib/mdoc-parser');

/**
 * Callback endpoint for OpenID4VP direct_post response.
 *
 * The wallet POSTs the VP token here after user consent.
 * This endpoint:
 * 1. Correlates the state parameter to the original session
 * 2. Parses the CBOR-encoded mDOC VP token
 * 3. Extracts disclosed claims
 * 4. Updates the session for frontend polling
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  console.log('=== Received callback from wallet ===');
  console.log('Content-Type:', req.headers['content-type']);
  console.log('Request body:', JSON.stringify(req.body, null, 2));

  try {
    // Parse the response - could be form-urlencoded or JSON
    let vpToken, presentationSubmission, state, error, errorDescription;

    if (req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
      // Form-encoded response
      vpToken = req.body.vp_token;
      presentationSubmission = req.body.presentation_submission
        ? JSON.parse(req.body.presentation_submission)
        : null;
      state = req.body.state;
      error = req.body.error;
      errorDescription = req.body.error_description;
    } else {
      // JSON response
      vpToken = req.body.vp_token;
      presentationSubmission = req.body.presentation_submission;
      state = req.body.state;
      error = req.body.error;
      errorDescription = req.body.error_description;
    }

    // Check for state parameter (required)
    if (!state) {
      console.error('No state parameter in callback');
      return res.status(400).json({ error: 'Missing state parameter' });
    }

    // Find session by state
    const sessionId = await getSessionIdByState(state);
    if (!sessionId) {
      console.error('No session found for state:', state);
      return res.status(400).json({ error: 'Invalid state parameter' });
    }

    console.log('Found session:', sessionId);

    // Handle error responses from wallet (user denied, etc.)
    if (error) {
      console.error('Wallet returned error:', error, errorDescription);
      await failSession(sessionId, `${error}: ${errorDescription || 'No description'}`);

      return res.status(200).json({
        status: 'error_received',
        message: 'Error response acknowledged'
      });
    }

    // Check for VP token
    if (!vpToken) {
      console.error('No vp_token in response');
      await failSession(sessionId, 'Missing vp_token in wallet response');
      return res.status(400).json({ error: 'Missing vp_token' });
    }

    // Parse the CBOR-encoded mDOC VP token
    let parsedData;
    try {
      console.log('Parsing VP token...');
      parsedData = await parseVPToken(vpToken);
      console.log('Parsed mDOC claims:', parsedData.claims.length, 'claims');
    } catch (parseError) {
      console.error('Failed to parse VP token:', parseError);
      await failSession(sessionId, `VP token parsing failed: ${parseError.message}`);

      return res.status(400).json({
        error: 'Invalid VP token format',
        details: parseError.message
      });
    }

    // Prepare response data
    const responseData = {
      docType: parsedData.docType,
      claims: parsedData.claims,
      mso: parsedData.mso,
      presentationSubmission,
      receivedAt: new Date().toISOString(),
      validation: parsedData.validationStatus
    };

    // Update session with parsed response
    await updateSessionWithResponse(sessionId, responseData);

    console.log('=== Session updated successfully ===');
    console.log('SessionId:', sessionId);
    console.log('Claims received:', parsedData.claims.map(c => c.name).join(', '));

    // Return success to the wallet
    // OpenID4VP spec allows redirect_uri or simple acknowledgment
    res.status(200).json({
      status: 'received',
      message: 'Verification response received and processed successfully'
    });

  } catch (error) {
    console.error('Error processing callback:', error);
    res.status(500).json({
      error: 'Failed to process verification response',
      details: error.message
    });
  }
};
