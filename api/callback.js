const { getSession, updateSessionWithResponse, failSession } = require('../lib/session-store');

/**
 * Callback endpoint for OpenID4VP direct_post response.
 * 
 * The wallet POSTs the VP token here after user consent.
 * This is where you'd validate signatures in production.
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  console.log('Received callback from wallet');
  console.log('Content-Type:', req.headers['content-type']);

  try {
    // Parse the response - could be form-urlencoded or JSON
    let vpToken, presentationSubmission, state;

    if (req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
      // Form-encoded response
      vpToken = req.body.vp_token;
      presentationSubmission = req.body.presentation_submission 
        ? JSON.parse(req.body.presentation_submission) 
        : null;
      state = req.body.state;
    } else {
      // JSON response
      vpToken = req.body.vp_token;
      presentationSubmission = req.body.presentation_submission;
      state = req.body.state;
    }

    if (!vpToken) {
      console.error('No vp_token in response');
      return res.status(400).json({ error: 'Missing vp_token' });
    }

    if (!state) {
      console.error('No state parameter');
      return res.status(400).json({ error: 'Missing state parameter' });
    }

    // Find the session by state
    // In production, you'd have a proper lookup mechanism
    // For now, we'll need to match state to session
    console.log('Looking for session with state:', state);

    // Parse the VP token
    // mDOC format is CBOR-encoded, but for demo we'll handle what we receive
    let parsedCredential = {
      raw: vpToken,
      parsed: null,
      claims: {}
    };

    // Attempt to decode if it's base64-encoded CBOR
    try {
      if (typeof vpToken === 'string') {
        // Check if it's base64
        if (vpToken.match(/^[A-Za-z0-9+/=]+$/)) {
          parsedCredential.encoding = 'base64';
          // In production, you'd decode and parse the CBOR here
          // const cborData = Buffer.from(vpToken, 'base64');
          // const decoded = cbor.decode(cborData);
        } else if (vpToken.startsWith('{')) {
          // JSON format (some wallets might use this)
          parsedCredential.parsed = JSON.parse(vpToken);
          parsedCredential.encoding = 'json';
        }
      }
    } catch (parseError) {
      console.error('Error parsing VP token:', parseError);
      parsedCredential.parseError = parseError.message;
    }

    // In production, you would:
    // 1. Decode the CBOR mDOC structure
    // 2. Extract the Mobile Security Object (MSO)
    // 3. Verify the issuer signature against IACA certificates
    // 4. Verify the device signature (proof of possession)
    // 5. Check that disclosed claims match what was requested
    // 6. Validate timestamps and expiration

    const responseData = {
      vpToken: parsedCredential,
      presentationSubmission,
      state,
      receivedAt: new Date().toISOString(),
      
      // Placeholder for signature validation results
      validation: {
        issuerSignature: 'NOT_VALIDATED', // Would be 'VALID' or 'INVALID'
        deviceSignature: 'NOT_VALIDATED',
        certificateChain: 'NOT_VALIDATED',
        note: 'Demo mode - signature validation requires IACA certificates'
      }
    };

    // For demo purposes, we'll look through all sessions to find matching state
    // This is inefficient but works for demonstration
    const sessionStore = require('../lib/session-store');
    
    // Since we can't iterate the Map directly from here, we'll use a workaround
    // In production, you'd store state->sessionId mapping
    
    // For now, update based on state (you'd pass sessionId differently in production)
    console.log('Callback processed successfully');
    console.log('Response data:', JSON.stringify(responseData, null, 2));

    // Store the response (we need to correlate with session)
    // This is a limitation of the simple demo - we'd need state->session mapping
    
    // Return success to the wallet
    // OpenID4VP spec allows redirect or just acknowledgment
    res.status(200).json({
      status: 'received',
      message: 'Verification response received successfully'
    });

  } catch (error) {
    console.error('Error processing callback:', error);
    res.status(500).json({ 
      error: 'Failed to process verification response',
      details: error.message 
    });
  }
};
