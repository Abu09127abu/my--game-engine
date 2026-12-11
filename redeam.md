# Hosting IRONCAT ENGINE on Cloudflare Pages

IRONCAT ENGINE is a browser application. Project data is stored in IndexedDB in the visitor's browser; Cloudflare Pages hosts only the static editor application. There is no required database, sign-in, or server.

## Deploy from GitHub

1. Push this project to a GitHub repository.
2. In the Cloudflare dashboard, open **Workers & Pages** and choose **Create application → Pages → Connect to Git**.
3. Select the repository and configure the build:
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Root directory:** leave blank if `package.json` is at the repository root.
4. Choose **Save and Deploy**. Cloudflare installs the dependencies, runs the production build, and publishes `dist`.
5. For later updates, push to the connected branch. Cloudflare automatically creates a new deployment; branch previews are available for other branches.

## Deploy with the Wrangler CLI

From the project directory, install dependencies and create the static production build:

```sh
npm install
npm run build
```

Then authenticate Wrangler and publish the generated directory:

```sh
npx wrangler login
npx wrangler pages deploy dist --project-name ironcat-engine
```

Use the project name you selected in the Cloudflare dashboard if it differs.

## Important local-storage notes

- Each browser profile and device has its own independent project library. Publishing the editor does not upload a visitor's project data to Cloudflare.
- Clearing site data, using private browsing, or browser storage eviction may remove locally stored projects. Export/backup support should be used for important work once available.
- The engine currently uses IndexedDB for project records and scene data. It does not require Cloudflare D1, R2, a remote database, or an account.
- The app uses a relative Vite base path so the static build can be served from a subpath as well as a root domain.
- Do not put Gemini API credentials in this static deployment. Any future AI integration should keep credentials in user-controlled local settings and never bundle secrets into the published app.

## Current implementation scope

This build includes the local project dashboard, starter templates, project creation, search, rename, duplicate and delete actions, local persistence, and an editable Three.js scene with primitive creation, selection, transforms, visibility, and material color. Cloud deployment hosts the application only; it does not provide synchronization between browsers. Additional engine systems such as physics, imported-asset persistence, production game export, and the full horror-game systems are not included yet.
