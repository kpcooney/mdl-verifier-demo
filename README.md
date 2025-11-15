# mDL Verifier Demo

A web application demonstrating mobile Driver's License (mDL) verification using OpenID4VP.

## Project Structure

```
mdl-verifier-demo/
├── api/                    # Vercel serverless functions
│   ├── create-request.js   # Generates OpenID4VP authorization request
│   ├── callback.js         # Receives wallet response
│   └── status.js           # Check verification status
├── public/                 # Static frontend assets
│   ├── index.html          # Main demo UI
│   ├── app.js              # Frontend logic
│   └── styles.css          # Styling
├── lib/                    # Shared utilities
│   ├── session-store.js    # In-memory session management
│   └── mdoc-parser.js      # CBOR/mDOC parsing utilities
├── package.json
├── vercel.json             # Vercel configuration
└── README.md
```

## Quick Start

1. **Clone and install:**
   ```bash
   git clone <your-repo>
   cd mdl-verifier-demo
   npm install
   ```

2. **Local development:**
   ```bash
   npm run dev
   ```
   Opens at http://localhost:3000

3. **Deploy to Vercel:**
   ```bash
   npx vercel
   ```
   Or connect your GitHub repo to Vercel for auto-deploy.

## How It Works

1. User clicks "Request mDL Verification"
2. Backend generates OpenID4VP authorization request with unique session
3. QR code displayed containing the request URI
4. User scans with Apple Wallet
5. Wallet prompts for consent
6. Wallet POSTs VP token to callback endpoint
7. Frontend polls for status and displays results

## Important Notes

- **Issuer signature validation** requires IACA certificates from AAMVA DTS
- This demo focuses on the **flow demonstration**, not production security
- Session storage is in-memory (resets on redeploy)
- For production, implement proper session persistence and certificate validation

## Environment Variables

```
BASE_URL=https://your-app.vercel.app
CLIENT_ID=https://your-app.vercel.app
```

## Dependencies

- `cbor-web` - CBOR decoding for mDOC parsing
- `qrcode` - QR code generation
- `uuid` - Session identifiers
