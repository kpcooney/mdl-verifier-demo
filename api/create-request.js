const { v4: uuidv4 } = require('uuid');
const { createSession } = require('../lib/session-store');

/**
 * Creates an OpenID4VP authorization request for mDL verification.
 * 
 * This generates a request that can be encoded in a QR code for the wallet to scan.
 * The wallet will then POST the VP token back to our callback endpoint.
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const baseUrl = process.env.BASE_URL || `https://${req.headers.host}`;
  const clientId = process.env.CLIENT_ID || baseUrl;

  // Generate unique identifiers for this session
  const sessionId = uuidv4();
  const nonce = uuidv4();
  const state = uuidv4();

  // Define what we're requesting from the mDL
  // This follows OpenID4VP presentation definition format
  const presentationDefinition = {
    id: uuidv4(),
    input_descriptors: [
      {
        id: 'ohio_mdl',
        name: 'Ohio Mobile Driver\'s License',
        purpose: 'Verify your identity for demo purposes',
        format: {
          mso_mdoc: {
            alg: ['ES256', 'ES384', 'ES512']
          }
        },
        constraints: {
          limit_disclosure: 'required',
          fields: [
            {
              path: ["$['org.iso.18013.5.1']['family_name']"],
              intent_to_retain: false
            },
            {
              path: ["$['org.iso.18013.5.1']['given_name']"],
              intent_to_retain: false
            },
            {
              path: ["$['org.iso.18013.5.1']['birth_date']"],
              intent_to_retain: false
            },
            {
              path: ["$['org.iso.18013.5.1']['age_over_21']"],
              intent_to_retain: false
            },
            {
              path: ["$['org.iso.18013.5.1']['portrait']"],
              intent_to_retain: false,
              optional: true
            }
          ]
        }
      }
    ]
  };

  // Build the authorization request
  // Note: This is a simplified version. Production would use signed JWTs (JAR)
  const authorizationRequest = {
    response_type: 'vp_token',
    response_mode: 'direct_post',
    client_id: clientId,
    redirect_uri: `${baseUrl}/api/callback`,
    presentation_definition: presentationDefinition,
    nonce: nonce,
    state: state,
    client_metadata: {
      client_name: 'mDL Verifier Demo',
      logo_uri: `${baseUrl}/logo.png`,
      policy_uri: `${baseUrl}/privacy`,
      tos_uri: `${baseUrl}/terms`,
      vp_formats: {
        mso_mdoc: {
          alg: ['ES256', 'ES384', 'ES512']
        }
      }
    }
  };

  // Store session for later correlation
  await createSession(sessionId, {
    nonce,
    state,
    presentationDefinition,
    requestedAt: new Date().toISOString()
  });

  // Create the OpenID4VP request URI
  // The wallet will scan this via QR code
  const requestParams = new URLSearchParams();
  
  // For simplicity, we're passing the request inline
  // Production should use request_uri with a signed JWT
  Object.entries(authorizationRequest).forEach(([key, value]) => {
    if (typeof value === 'object') {
      requestParams.append(key, JSON.stringify(value));
    } else {
      requestParams.append(key, value);
    }
  });

  // OpenID4VP uses the openid4vp:// scheme
  const requestUri = `openid4vp://?${requestParams.toString()}`;

  // Also provide an HTTPS fallback for universal links
  const httpsRequestUri = `${baseUrl}/verify?${requestParams.toString()}`;

  res.status(200).json({
    sessionId,
    requestUri,
    httpsRequestUri,
    expiresIn: 600, // 10 minutes
    presentationDefinition
  });
};
