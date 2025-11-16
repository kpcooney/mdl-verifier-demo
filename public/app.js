/**
 * mDL Verifier Demo - Frontend Application
 * 
 * Handles UI interaction, QR code generation, and status polling.
 */

// State management
let currentSession = null;
let pollingInterval = null;

// DOM Elements
const requestSection = document.getElementById('request-section');
const qrSection = document.getElementById('qr-section');
const resultsSection = document.getElementById('results-section');
const errorSection = document.getElementById('error-section');

const createRequestBtn = document.getElementById('create-request-btn');
const cancelBtn = document.getElementById('cancel-btn');
const newRequestBtn = document.getElementById('new-request-btn');
const retryBtn = document.getElementById('retry-btn');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  createRequestBtn.addEventListener('click', createVerificationRequest);
  cancelBtn.addEventListener('click', resetToStart);
  newRequestBtn.addEventListener('click', resetToStart);
  retryBtn.addEventListener('click', resetToStart);
});

/**
 * Create a new verification request
 */
async function createVerificationRequest() {
  try {
    showLoading(createRequestBtn, 'Generating...');
    
    const response = await fetch('/api/create-request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    currentSession = data;

    console.log('Created verification request:', data);

    // Display QR code
    await displayQRCode(data.requestUri);
    
    // Update UI
    document.getElementById('session-id').textContent = data.sessionId;
    document.getElementById('openid4vp-link').href = data.requestUri;
    document.getElementById('https-link').href = data.httpsRequestUri;
    
    const expiresAt = new Date(Date.now() + data.expiresIn * 1000);
    document.getElementById('expires-at').textContent = expiresAt.toLocaleTimeString();

    // Switch to QR display
    hideAllSections();
    qrSection.classList.remove('hidden');

    // Start polling for response
    startPolling(data.sessionId);

    hideLoading(createRequestBtn, 'Generate Verification Request');

  } catch (error) {
    console.error('Error creating request:', error);
    showError(`Failed to create verification request: ${error.message}`);
    hideLoading(createRequestBtn, 'Generate Verification Request');
  }
}

/**
 * Generate and display QR code
 */
async function displayQRCode(data) {
  const canvas = document.getElementById('qr-code');
  
  try {
    await QRCode.toCanvas(canvas, data, {
      width: 300,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff'
      },
      errorCorrectionLevel: 'M'
    });
  } catch (error) {
    console.error('QR Code generation failed:', error);
    throw new Error('Failed to generate QR code');
  }
}

/**
 * Poll for verification status
 */
function startPolling(sessionId) {
  // Clear any existing polling
  if (pollingInterval) {
    clearInterval(pollingInterval);
  }

  let pollCount = 0;
  const maxPolls = 120; // 10 minutes at 5-second intervals

  pollingInterval = setInterval(async () => {
    pollCount++;

    if (pollCount > maxPolls) {
      clearInterval(pollingInterval);
      showError('Verification request timed out. Please try again.');
      return;
    }

    try {
      const response = await fetch(`/api/status?sessionId=${sessionId}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          clearInterval(pollingInterval);
          showError('Session expired or not found.');
          return;
        }
        throw new Error(`Status check failed: ${response.status}`);
      }

      const status = await response.json();
      console.log('Status update:', status);

      updateStatusIndicator(status.status);

      if (status.status === 'completed') {
        clearInterval(pollingInterval);
        displayResults(status);
      } else if (status.status === 'failed') {
        clearInterval(pollingInterval);
        showError(status.error || 'Verification failed');
      }

    } catch (error) {
      console.error('Polling error:', error);
      // Don't stop polling on transient errors
    }

  }, 5000); // Poll every 5 seconds
}

/**
 * Update the status indicator
 */
function updateStatusIndicator(status) {
  const indicator = document.getElementById('status-indicator');
  indicator.className = `status-${status}`;
  
  const statusText = {
    pending: 'Waiting for response...',
    completed: 'Response received!',
    failed: 'Verification failed'
  };
  
  indicator.textContent = statusText[status] || status;
}

/**
 * Display verification results
 */
function displayResults(statusData) {
  hideAllSections();
  resultsSection.classList.remove('hidden');

  const statusDiv = document.getElementById('verification-status');
  const claimsDiv = document.getElementById('disclosed-claims');
  const rawResponsePre = document.getElementById('raw-response');

  // Status indicator
  statusDiv.innerHTML = `
    <div class="status-success">
      <span class="status-icon">✓</span>
      <span>Verification Response Received</span>
    </div>
    <p class="validation-note">
      <strong>Note:</strong> Cryptographic signature validation not performed in this demo.
      Production systems must validate issuer and device signatures.
    </p>
  `;

  // Parse and display claims if available
  if (statusData.response && statusData.response.claims) {
    const claims = statusData.response.claims;

    if (Array.isArray(claims) && claims.length > 0) {
      let claimsHtml = '<h3>Disclosed Attributes</h3><dl>';

      for (const claim of claims) {
        // Handle portrait images specially
        if (claim.name === 'portrait' && claim.value.startsWith('data:image')) {
          claimsHtml += `<dt>${claim.label}</dt><dd><img src="${claim.value}" alt="Portrait" style="max-width: 200px; border-radius: 8px;"></dd>`;
        } else {
          claimsHtml += `<dt>${claim.label}</dt><dd>${claim.value}</dd>`;
        }
      }

      claimsHtml += '</dl>';
      claimsDiv.innerHTML = claimsHtml;

      // Add document type
      if (statusData.response.docType) {
        claimsHtml = `<p class="doc-type"><strong>Document Type:</strong> ${statusData.response.docType}</p>` + claimsHtml;
        claimsDiv.innerHTML = claimsHtml;
      }
    } else {
      claimsDiv.innerHTML = `
        <h3>Disclosed Attributes</h3>
        <p>No claims were disclosed. See raw response below.</p>
      `;
    }
  } else {
    claimsDiv.innerHTML = `
      <h3>Disclosed Attributes</h3>
      <p>Claims parsing not implemented in this demo. See raw response below.</p>
    `;
  }

  // Raw response for inspection
  rawResponsePre.textContent = JSON.stringify(statusData, null, 2);
}

/**
 * Format claim names for display
 */
function formatClaimName(key) {
  const nameMap = {
    'family_name': 'Family Name',
    'given_name': 'Given Name',
    'birth_date': 'Birth Date',
    'age_over_21': 'Age Over 21',
    'portrait': 'Portrait'
  };
  return nameMap[key] || key;
}

/**
 * Show error message
 */
function showError(message) {
  hideAllSections();
  errorSection.classList.remove('hidden');
  document.getElementById('error-message').textContent = message;
}

/**
 * Reset to initial state
 */
function resetToStart() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
  currentSession = null;
  
  hideAllSections();
  requestSection.classList.remove('hidden');
}

/**
 * Hide all sections
 */
function hideAllSections() {
  requestSection.classList.add('hidden');
  qrSection.classList.add('hidden');
  resultsSection.classList.add('hidden');
  errorSection.classList.add('hidden');
}

/**
 * Show loading state on button
 */
function showLoading(button, text) {
  button.disabled = true;
  button.textContent = text;
  button.classList.add('loading');
}

/**
 * Hide loading state on button
 */
function hideLoading(button, text) {
  button.disabled = false;
  button.textContent = text;
  button.classList.remove('loading');
}
