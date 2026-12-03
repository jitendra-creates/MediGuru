# Medi Guru authentication setup

## What is included
- Email + password registration and sign-in. Passwords are hashed with Node.js `scrypt`; raw passwords are never stored.
- Google sign-in using Google Identity Services. The ID token is verified by the backend with Google's token verification endpoint.
- Random, HTTP-only session cookies. Session tokens are stored as SHA-256 hashes in MongoDB and expire after 7 days.
- Per-account report ownership. Listing, preview, analysis and deletion are restricted to the signed-in owner.
- Rate limiting on authentication routes and same-origin checks on state-changing requests.

## 1. Environment variables
Keep your real `.env` file private and out of Git. Set:

```env
PORT=5050
NODE_ENV=development
MONGODB_URI=your_existing_mongodb_atlas_uri
CLIENT_URL=http://localhost:5050
GOOGLE_CLIENT_ID=your_google_oauth_web_client_id.apps.googleusercontent.com
GEOAPIFY_API_KEY=your_geoapify_key
```

Email/password login works without a Google Client ID. Google sign-in remains disabled until `GOOGLE_CLIENT_ID` is configured.

## 2. Configure Google sign-in
1. Open Google Cloud Console and choose/create a project.
2. Configure the OAuth consent screen with the app name and support email.
3. Create an OAuth Client ID of type **Web application**.
4. Add `http://localhost:5050` under **Authorized JavaScript origins**.
5. For a deployed app, add its exact HTTPS origin too (for example `https://your-domain.example`).
6. Copy the Web Client ID into `.env` as `GOOGLE_CLIENT_ID`.
7. Restart the server. A Google Client Secret is not used by this Google Identity Services ID-token flow.

## 3. Start the app
```bash
npm install
npm run dev
```
Open `http://localhost:5050`.

## 4. Existing reports (important)
Reports that existed before authentication are intentionally left unassigned and are not visible to any new account. Do not run a migration unless you have confirmed that every ownerless report belongs to the account you name.

After creating/signing into the correct account, you may assign only the currently ownerless reports with:

```bash
npm run migrate:legacy-reports -- your-account@email.com
```

This script does not delete reports. It assigns records with no `userId` to the exact existing account email supplied. Do not run it for an account that should not own those old reports.

## 5. Before using real patient information
This adds account-level access control; it does not by itself establish legal/regulatory compliance or clinical-grade security. Before a public launch, configure HTTPS, production `CLIENT_URL`, persistent private file storage and backups, a privacy notice/retention policy, email verification and account recovery, monitoring, and review applicable Indian data-protection requirements. Make sure users understand that report content is sent to Google Gemini when they request AI analysis. Do not upload real patient records to a public deployment until these deployment controls and the complete login/ownership tests have been verified.
