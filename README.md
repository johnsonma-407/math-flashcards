# Sumspace — Math Flashcards

A password-protected home for shared, interactive math flashcards. People with the group's shared password can add a title, description, and one self-contained HTML file, then open cards in an isolated sandbox. The backend persists cards and sessions on disk.

## Run locally

Requires Node.js 20+.

```sh
cp .env.example .env
# Edit .env and set a strong SHARED_PASSWORD and a random SESSION_SECRET.
npm install
npm start
```

Open <http://localhost:3000>. Keep `.env` secret; it is ignored by git. Anyone who knows the shared password has permission to upload and view cards, so share it only with people you trust.

## Deploy with Docker

Install Docker and Docker Compose on a server you control, then:

```sh
cp .env.example .env
# Edit .env: use a strong shared password and generate SESSION_SECRET with `openssl rand -hex 32`.
docker compose up --build -d
```

The app listens on port 3000. Put it behind a trusted HTTPS reverse proxy (for example Caddy or a managed hosting platform with TLS) before sharing it publicly. Production cookies are marked `Secure`; do not serve the site over plain HTTP in production. Keep the `.env` file private. The named Docker volume `flashcard-data` stores the card database and sessions; back it up regularly. Restrict server and backup access because uploaded HTML may contain private study material.

To update after changing the code, run `docker compose up --build -d` again. To stop the service, run `docker compose down` (the named data volume is preserved).

## Security notes

- The shared password is configured server-side and never sent to the browser. Login attempts are rate-limited; authenticated sessions use HTTP-only, same-site cookies and are persisted in SQLite.
- Uploads are limited to one HTML document up to 1 MB. User-provided titles and descriptions are rendered as text.
- Cards run in an iframe with `sandbox="allow-scripts"` and **without** same-origin access, forms, popups, downloads, or top-level navigation. This allows self-contained JavaScript games while isolating the card from the app. A restrictive Content Security Policy on the card blocks network requests and external resources. Use only cards from people you trust and keep browsers up to date; sandboxing is a defense-in-depth measure, not a guarantee that arbitrary code is harmless.
- The current storage is a simple JSON file suitable for a small shared collection and a single app instance. For concurrent or larger deployments, use a managed database and object storage with backups.

## Limits and expectations

- HTML must be self-contained. External scripts, stylesheets, fonts, images, network requests, and server-side code are not supported in cards. Put the CSS, JavaScript, and any small assets directly in the HTML (data URLs work for images).
- The service is not deployed by this repository. You need to run it on a server or hosting provider that supports a persistent disk/volume, configure HTTPS, and keep it running. GitHub Pages cannot run this backend.
- The app includes no card deletion or password-reset interface. To rotate the shared password, update `SHARED_PASSWORD` in `.env` and restart the service; existing sessions remain active until they expire or are removed from the sessions database.
