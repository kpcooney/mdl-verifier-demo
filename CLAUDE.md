# CLAUDE.md - mDL Verifier Demo Project

## Project Overview

This is a web application demonstrating mobile Driver's License (mDL) verification using OpenID4VP (ISO 18013-7). The goal is to create a working demo where a real Ohio mDL in Apple Wallet can be presented to this web-based verifier.

## Current State

**Implemented (Scaffolding):**
- Basic Vercel serverless function structure
- OpenID4VP authorization request generation
- QR code display for wallet scanning
- Callback endpoint stub for receiving VP tokens
- Session management (in-memory)
- Frontend UI with polling

**Not Yet Working:**
- Apple Wallet compatibility (request format may need adjustment)
- State-to-session correlation in callback
- CBOR/mDOC parsing of VP tokens
- Issuer signature validation (requires IACA certificates)
- Device signature validation

## Tech Stack

- **Hosting:** Vercel (serverless functions + static hosting)
- **Backend:** Node.js serverless functions
- **Frontend:** Vanilla HTML/CSS/JS
- **Key Libraries:** 
  - `cbor-web` for CBOR decoding
  - `qrcode` (CDN) for QR generation
  - `uuid` for session IDs

## Key Files

```
api/
  create-request.js   # Generates OpenID4VP authorization requests
  callback.js         # Receives wallet responses (needs work)
  status.js          # Session status polling

public/
  index.html         # Main UI
  app.js            # Frontend logic
  styles.css        # Styling

lib/
  session-store.js   # In-memory session management
```

## Critical Technical Challenges

### 1. Apple Wallet Compatibility
Apple's mDL implementation may have specific requirements for:
- Presentation definition format
- Client metadata structure
- Request URI encoding
- Response format

**Research needed:** Apple's Wallet identity verification documentation

### 2. mDOC Response Parsing
The VP token from Apple Wallet will be CBOR-encoded following ISO 18013-5 mDOC structure:
- DeviceResponse contains Documents
- Each Document has IssuerSigned and DeviceSigned
- IssuerSigned contains IssuerAuth (COSE_Sign1) and NameSpaces
- DeviceSigned contains DeviceAuth (COSE_Sign1 or COSE_Mac0)

**Implementation needed:** Parse CBOR, extract MSO, validate signatures

### 3. Cryptographic Validation
For production:
- Verify issuer signature against IACA certificate chain
- Verify device signature proves possession
- Check certificate validity and revocation

**For demo:** Can skip validation but should display what WOULD be validated

## Development Priorities

1. **Get Apple Wallet to recognize the request**
   - May need to adjust presentation_definition format
   - Might require signed JWT request (JAR) instead of inline params
   - Test with actual device

2. **Handle the callback properly**
   - Parse incoming Content-Type correctly
   - Correlate state parameter to session
   - Decode CBOR VP token
   - Extract disclosed attributes

3. **Display meaningful results**
   - Show which attributes were disclosed
   - Explain validation status
   - Present in user-friendly format

## Useful Commands

```bash
# Install dependencies
npm install

# Local development (limited without public URL)
npm run dev

# Deploy to Vercel
npx vercel

# View Vercel logs
npx vercel logs

# Add environment variable
npx vercel env add BASE_URL
```

## Environment Variables

```
BASE_URL=https://your-app.vercel.app
CLIENT_ID=https://your-app.vercel.app
```

## Testing Approach

Since we're working with a real mDL:
1. Deploy to Vercel first (need public URL)
2. Open app on laptop browser
3. Generate verification request
4. Scan QR with iPhone
5. Check Vercel logs for what Apple Wallet sends
6. Iterate based on actual responses/errors

## Reference Documentation

- **OpenID4VP:** https://openid.net/specs/openid-4-verifiable-presentations-1_0.html
- **ISO 18013-5:** mDL data model and security mechanisms
- **ISO 18013-7:** mDL online presentation (OpenID4VP profile)
- **COSE (RFC 8152):** CBOR Object Signing and Encryption
- **mDOC Structure:** https://www.iso.org/standard/69084.html

## Known Issues & TODOs

- [ ] State parameter not properly linked to sessionId in callback
- [ ] CBOR parsing not implemented
- [ ] No error handling for malformed requests
- [ ] Session store doesn't persist across Vercel function instances
- [ ] No rate limiting or security hardening
- [ ] Portrait (image) attribute handling not implemented
- [ ] No support for error responses from wallet

## Questions to Investigate

1. Does Apple Wallet support `openid4vp://` scheme or require HTTPS universal links?
2. What exact presentation_definition format does Apple expect?
3. Does Apple require the request to be a signed JWT?
4. What Content-Type does Apple Wallet POST to the callback?
5. Is the VP token base64-encoded CBOR or raw bytes?

## Code Style

- ES6+ JavaScript
- Async/await for promises
- Descriptive error messages
- Console logging for debugging
- Comments explaining "why" not just "what"

## Security Notes (Demo Context)

This is a demonstration app, NOT production-ready:
- No HTTPS certificate pinning
- No request signing (JAR)
- No signature validation without IACA certs
- In-memory sessions (not distributed)
- No audit logging
- No fraud detection

For educational purposes only. Real verifier implementations must follow full ISO 18013-5/7 security requirements.
