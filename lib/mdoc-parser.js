/**
 * mDOC (Mobile Document) Parser
 *
 * Parses ISO 18013-5 mDOC responses in CBOR format.
 * Extracts claims from DeviceResponse → Documents → IssuerSigned → NameSpaces.
 */

const cbor = require('cbor-web');

/**
 * Human-readable labels for mDL claim names
 */
const CLAIM_LABELS = {
  'family_name': 'Last Name',
  'given_name': 'First Name',
  'birth_date': 'Date of Birth',
  'issue_date': 'Issue Date',
  'expiry_date': 'Expiration Date',
  'issuing_country': 'Issuing Country',
  'issuing_authority': 'Issuing Authority',
  'document_number': 'Document Number',
  'portrait': 'Portrait Photo',
  'driving_privileges': 'Driving Privileges',
  'un_distinguishing_sign': 'Country Code',
  'administrative_number': 'Administrative Number',
  'sex': 'Sex',
  'height': 'Height',
  'weight': 'Weight',
  'eye_colour': 'Eye Color',
  'hair_colour': 'Hair Color',
  'birth_place': 'Place of Birth',
  'resident_address': 'Address',
  'portrait_capture_date': 'Photo Date',
  'age_in_years': 'Age (Years)',
  'age_birth_year': 'Birth Year',
  'age_over_18': 'Over 18',
  'age_over_21': 'Over 21',
  'issuing_jurisdiction': 'Issuing Jurisdiction',
  'nationality': 'Nationality',
  'resident_city': 'City',
  'resident_state': 'State',
  'resident_postal_code': 'Postal Code',
  'resident_country': 'Country'
};

/**
 * Parse VP token (base64-encoded CBOR)
 * @param {string} vpToken - Base64-encoded CBOR DeviceResponse
 * @returns {Promise<object>} Parsed claims and metadata
 */
async function parseVPToken(vpToken) {
  try {
    // Decode base64 to bytes
    const cborBytes = Buffer.from(vpToken, 'base64');

    // Parse CBOR
    const deviceResponse = await cbor.decodeFirst(cborBytes);

    console.log('Decoded DeviceResponse structure:', JSON.stringify(deviceResponse, null, 2));

    // Extract documents
    if (!deviceResponse || !deviceResponse.documents) {
      throw new Error('Invalid DeviceResponse: missing documents');
    }

    const documents = deviceResponse.documents;
    if (documents.length === 0) {
      throw new Error('No documents in DeviceResponse');
    }

    // For mDL, we typically have one document
    const document = documents[0];

    // Extract issuer-signed data
    const issuerSigned = document.issuerSigned;
    if (!issuerSigned) {
      throw new Error('Missing issuerSigned in document');
    }

    // Parse namespaces
    const namespaces = issuerSigned.nameSpaces || issuerSigned.namespaces;
    if (!namespaces) {
      throw new Error('Missing nameSpaces in issuerSigned');
    }

    // Extract claims from org.iso.18013.5.1 namespace (standard mDL namespace)
    const mdlNamespace = namespaces['org.iso.18013.5.1'];
    if (!mdlNamespace) {
      console.warn('Standard mDL namespace not found, available namespaces:', Object.keys(namespaces));
      // Return all available namespaces
      return parseAllNamespaces(namespaces);
    }

    // Parse mDL namespace
    const claims = parseMdlNamespace(mdlNamespace);

    // Extract MSO (Mobile Security Object) for validation metadata
    const issuerAuth = issuerSigned.issuerAuth;
    const mso = extractMSO(issuerAuth);

    return {
      docType: document.docType || 'org.iso.18013.5.1.mDL',
      claims,
      mso,
      validationStatus: {
        issuerSignature: 'NOT_VALIDATED',
        deviceSignature: 'NOT_VALIDATED',
        certificateChain: 'NOT_VALIDATED'
      }
    };

  } catch (error) {
    console.error('Error parsing VP token:', error);
    throw new Error(`Failed to parse mDOC: ${error.message}`);
  }
}

/**
 * Parse mDL namespace claims
 * @param {Array} namespaceData - Array of IssuerSignedItem elements
 * @returns {Array<object>} Parsed claims with labels
 */
function parseMdlNamespace(namespaceData) {
  if (!Array.isArray(namespaceData)) {
    console.warn('Namespace data is not an array:', namespaceData);
    return [];
  }

  const claims = [];

  for (const item of namespaceData) {
    try {
      // IssuerSignedItem structure: { digestID, random, elementIdentifier, elementValue }
      const elementId = item.elementIdentifier;
      const elementValue = item.elementValue;

      // Format value based on type
      let formattedValue = formatClaimValue(elementId, elementValue);

      claims.push({
        name: elementId,
        label: CLAIM_LABELS[elementId] || elementId,
        value: formattedValue,
        rawValue: elementValue
      });
    } catch (err) {
      console.error('Error parsing claim item:', err, item);
    }
  }

  return claims;
}

/**
 * Parse all namespaces when standard mDL namespace is not found
 * @param {object} namespaces - All available namespaces
 * @returns {object} Parsed data
 */
function parseAllNamespaces(namespaces) {
  const claims = [];

  for (const [namespace, data] of Object.entries(namespaces)) {
    if (Array.isArray(data)) {
      for (const item of data) {
        claims.push({
          namespace,
          name: item.elementIdentifier,
          label: CLAIM_LABELS[item.elementIdentifier] || item.elementIdentifier,
          value: formatClaimValue(item.elementIdentifier, item.elementValue),
          rawValue: item.elementValue
        });
      }
    }
  }

  return {
    docType: 'unknown',
    claims,
    mso: null,
    validationStatus: {
      issuerSignature: 'NOT_VALIDATED',
      deviceSignature: 'NOT_VALIDATED',
      certificateChain: 'NOT_VALIDATED'
    }
  };
}

/**
 * Format claim value for display
 * @param {string} claimName - Claim identifier
 * @param {any} value - Raw claim value
 * @returns {string} Formatted value
 */
function formatClaimValue(claimName, value) {
  if (value === null || value === undefined) {
    return 'N/A';
  }

  // Handle dates (stored as CBOR tdate or full-date string)
  if (claimName.includes('date') || claimName.includes('Date')) {
    if (value instanceof Date) {
      return value.toISOString().split('T')[0];
    }
    if (typeof value === 'string') {
      return value; // Already formatted as YYYY-MM-DD
    }
  }

  // Handle portrait image (binary data)
  if (claimName === 'portrait') {
    if (value instanceof Uint8Array || Buffer.isBuffer(value)) {
      // Convert to base64 data URI
      const base64 = Buffer.from(value).toString('base64');
      return `data:image/jpeg;base64,${base64}`;
    }
    return '[Image data]';
  }

  // Handle driving privileges (array of objects)
  if (claimName === 'driving_privileges') {
    if (Array.isArray(value)) {
      return value.map(priv => {
        return `${priv.vehicle_category_code} (issued: ${priv.issue_date}, expires: ${priv.expiry_date})`;
      }).join('; ');
    }
  }

  // Handle boolean
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  // Handle numbers
  if (typeof value === 'number') {
    return value.toString();
  }

  // Default: convert to string
  return String(value);
}

/**
 * Extract MSO (Mobile Security Object) from IssuerAuth COSE_Sign1
 * @param {any} issuerAuth - COSE_Sign1 structure
 * @returns {object|null} MSO data
 */
function extractMSO(issuerAuth) {
  try {
    // IssuerAuth is a COSE_Sign1 structure
    // Format: [protected headers, unprotected headers, payload, signature]
    if (!Array.isArray(issuerAuth) || issuerAuth.length < 3) {
      console.warn('Invalid IssuerAuth structure');
      return null;
    }

    const payload = issuerAuth[2]; // MSO is the payload

    if (payload instanceof Uint8Array || Buffer.isBuffer(payload)) {
      // Payload is CBOR-encoded MSO
      const mso = cbor.decodeFirstSync(payload);

      return {
        version: mso.version,
        digestAlgorithm: mso.digestAlgorithm,
        docType: mso.docType,
        validityInfo: mso.validityInfo
      };
    }

    return null;
  } catch (err) {
    console.error('Error extracting MSO:', err);
    return null;
  }
}

module.exports = {
  parseVPToken,
  CLAIM_LABELS
};