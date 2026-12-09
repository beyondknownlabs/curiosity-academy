# Deployment

Run `npm ci` and `npm run build` to produce `dist/`. Serve that directory over HTTPS, preserving the application’s folder path and trailing slash. Vite and the PWA manifest use relative URLs for root or a repository subpath.

For the GitHub repository, open **Settings → Pages → Build and deployment**, select **GitHub Actions**, then run **Verify and deploy GitHub Pages** on `main`. The workflow verifies the locked dependencies, types, lint, unit tests, build, and browser journeys. It uploads and deploys the artifact when Pages is configured. Use the URL printed by the deployment job.

Use Safari on iPhone to install. On an initial online visit, wait for the offline-ready message. Afterward, test reopening the installed app offline. The installed app, a different browser profile, and any other site origin can have separate local data. Export a full backup to transfer your library.

Use a separate site origin for any other app that requires data isolation beyond this app’s IndexedDB name, cache ID, manifest, and worker scope.
