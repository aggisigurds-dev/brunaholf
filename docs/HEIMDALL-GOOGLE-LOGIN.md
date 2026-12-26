# Heimdall Google sign-in (initial admin rollout)
 
This adds an optional sign-in method through the current `hub_user` session. It is intentionally off until a separate Google OAuth web client is registered and tested. It does not create accounts, alter roles, bypass a disabled or locked account, or touch the existing Google Drive/Gmail integration. Only one explicitly configured, already existing active Admin with a unique authoritative Google email is eligible.
 
## Setup
1. In Google Cloud Auth Platform, create a dedicated **Web application** OAuth client for the login. Do not repurpose or overwrite the existing Drive/Gmail client.
2. Use the redirect URI exactly: `https://brunaholf.netlify.app/api/hub-adgangar`. This uses the current production function and a dedicated state prefix. Only the production hostname is accepted. Set OAuth branding and test audience as appropriate; grant only identity scopes.
3. In the Brunahólf Netlify site, Functions/production environment, set:
   - `HEIMDALL_GOOGLE_CLIENT_ID` (new client)
   - `HEIMDALL_GOOGLE_CLIENT_SECRET` (secret, never commit or send in chat)
   - `HEIMDALL_GOOGLE_ADMIN_EMAIL` (exact existing authorized Admin email, not a new account)
   - `HEIMDALL_GOOGLE_LOGIN_ENABLED=true` only when ready for live testing. The default is off.
4. Deploy. The optional button appears at `/adgangar.html?next=%2Fheimdall%2F` only if enabled. Visit in a fresh browser and test with the configured admin and a different Google account. Check that the correct user can access Heimdall and that the unconfigured account cannot; check that password login still works. Do not upload or modify any financial documents as part of sign-in testing.
5. The feature can be disabled by removing or setting its enable switch to false and redeploying. It does not invalidate existing sessions.
 
## Security
- Authorization code flow; state cookie is signed by the existing server session key, expires after ten minutes, and is Secure + HttpOnly + SameSite=Lax. PKCE S256, nonce, fixed destination and fixed Google HTTPS endpoints.
- Google ID token RSA signature is verified with Google JWKS; issuer, audience, expiry, issuance age, nonce, email_verified and authoritative email are checked. Gmail or a Workspace-managed email matching its hosted domain is required; an unverified external alias cannot sign in. No Drive/Gmail scopes, access token storage or refresh tokens.
- The configured email must match exactly one existing unlocked, active Admin. No authorization changes. Existing session signing is used and all existing authorization checks remain.
- This initial rollout is restricted to a single admin. For additional accounts or non-authoritative Google aliases, implement verified identity linking with stable Google `sub` before broad rollout.
 
Tests: `node --test test/heimdall-google-login.test.js` (mocked Google exchange / signed test tokens, state, role and fallback). Real account testing requires the OAuth client. See [Google OIDC documentation](https://developers.google.com/identity/openid-connect/openid-connect).
