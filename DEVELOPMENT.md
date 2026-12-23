> For the product overview, see the [README](README.md).

# HasanAra deployment

This repository builds and deploys [HasanAra](https://hasanara.tv), a searchable archive of HasanAbi broadcasts. It owns HasanAra's web frontend. The backend is [Rekolekt](https://github.com/subculture-collective/rekolekt) (formerly transcript-create), a headless core pinned here as the `core` submodule, and runs from that project's released, digest-pinned backend images.

| Path | Purpose |
| --- | --- |
| `core/` | Rekolekt at the deployed release's `source_commit` |
| `frontend/`, `e2e/` | HasanAra's web frontend and its browser tests, imported from Rekolekt `19124a7` ([provenance](frontend/SOURCE.md)) |
| `docker-compose.client.yml` | HasanAra overlay for the core `hasanara` project: origins, OAuth callback requirements, production-server private-address port bindings, `management` and `dev` networks, HasanAbi VOD channels, and brand mounts. Its `frontend` entry is an inert stub (`scale: 0`) that the core `19124a7` preflight requires |
| `docker-compose.web.yml` | HasanAra's web container in its own Compose project, `hasanara-web`: container `hasanara-web` on the `management` network, a private-address binding on port 5173, brand mounts |
| `branding/brand.json`, `branding/assets/` | Public brand profile and Piker Broadcasting Service artwork (`logo.svg`, `favicon.svg`, `badge.svg`, `social-card.svg`) |
| `branding/social-card.source.svg` | Editable social card with live text. `branding/assets/social-card.svg` is its outlined export |
| `release-images.json` | The deployed core release manifest, copied unchanged when a core release is adopted. Backend images come from here |
| `web-image.json` | HasanAra's web image: digest, source commit and `frontend/` tree. Written by the web image workflow |
| `bin/compose-prod` | Runs the core's guarded production helper for this directory; `web-preflight`, `deploy-web` and `web` manage the web project |
| `bin/compose-aws`, `deploy/aws/` | Prepared [AWS split hosting](docs/aws-hosting.md): site and database on EC2, GPU worker on the production server. Not deployed |
| `deploy/offsite-backup/` | Hourly copy of the database backups from the production server to Cloudflare R2. See [off-site backups](docs/offsite-backups.md) |
| `scripts/operational-alerts.py` | [Operator email alerts](docs/operational-email.md) for availability and recovery |
| `scripts/validate.py` | Validates the profile, overlay and web project against the pinned core without secrets |

## Where changes go

- The web frontend belongs here: pages, styles, client code, the nginx serving config and the web image. The owner decided that Rekolekt becomes a headless core and each archive owns its whole frontend.
- Backend behavior, shared production services, backend release tooling and the preflight contract belong in Rekolekt. Merge them there, cut a release, then adopt it here.
- HasanAra identity, domains, channel sources, host bindings and artwork belong here.
- Secrets stay in the ignored `.env.prod` and diarization env file on the host. Both repositories are public.

Apart from the frontend import, do not copy core files into this repository or apply backend fixes here.

## Frontend

```bash
npm ci --prefix frontend && npm ci --prefix e2e
npm --prefix frontend run dev            # proxies /api to VITE_API_PROXY_TARGET (default http://localhost:41177)
npm --prefix frontend run api:check      # generated types match core/docs/api/openapi.json
npm --prefix frontend run lint && npm --prefix frontend run type-check && npm --prefix frontend run test:coverage
npm --prefix frontend run build && npm --prefix frontend run bundle:check && npm --prefix frontend run security:check
(cd e2e && npx playwright test tests/archive-smoke.spec.ts --project=chromium)
```

The development server also serves `branding/assets/` at `/branding/`, the path nginx mounts in production, so the profile's logo and favicon render locally.

`security:check` fails on any high or critical npm advisory, including development dependencies. An advisory with no patched release reachable from the dependency tree may be listed in `frontend/security/npm-advisory-exceptions.json` with the package, the GHSA id, a written reason and an `expires_on` date; the gate fails when an entry expires or no longer matches an advisory, so upgrade the dependency or renew the entry deliberately.

The app reads the brand profile from `/api/site` at runtime. When the container starts, `frontend/scripts/render-site-metadata.py` writes the crawler title, description and social tags into `index.html` and rasterizes `/social-preview.png` from the profile's `social_image_url` and a 180×180 `/apple-touch-icon.png` from a local SVG `favicon_url`. After adopting a core release, run `npm --prefix frontend run api:generate` if the core's OpenAPI document changed.

Pull request CI (`.github/workflows/mirror-ci.yml`, on the GitHub copy) builds the image and smoke-tests it with `scripts/web_image_smoke.sh`. A merge to `main` that changes `frontend/` runs the gated publisher in `.gitea/workflows/validate.yaml`: it builds, scans, pushes `git.subcult.tv/subculture-collective/hasanara-web:web-<commit>`, signs the digest with this repository's Cosign key, attests provenance and SBOM, and uploads `web-image.json`.

Every mirrored push to `main` runs the deployment planner, including documentation changes. A newer merge can supersede an image before it activates. Before skipping publication, the planner checks the [live revision](https://hasanara.tv/build-info.json) for outstanding web changes and includes them in the latest run. If it cannot establish that revision, the check fails visibly.

After successful publication, the deployment job pulls that exact digest and sends it to the production server through the app-specific forced-command SSH receiver from the private `subculture-collective/fleet-deploy` repository. Its host profile selects only the existing `hasanara-web` container and retains its runtime settings, brand mounts, port, and network. The receiver refuses stale main revisions, verifies the public `/build-info.json` against the image, and restores the previous image if activation or readiness fails. Backend services and data keep their separate release procedure. PRs cannot activate production.

The homelab operator owns the `HOMELAB_DEPLOY_KEY` and pinned `HOMELAB_KNOWN_HOSTS` secrets; the initial key rotation deadline is 2027-02-03. Register and test the receiver and secrets before merging the pipeline. Private host receipts retain the receiver revision, key fingerprint, previous image IDs, and exact rollback commands. Keep those release files and images for recovery, and inspect subsequent deployments before using a recorded rollback.

The workflow's web image evidence and the host activation receipt identify the automated release. For an operator-managed deployment with `bin/compose-prod deploy-web`, first record the published manifest in a pull request:

```bash
python3 scripts/web_manifest.py record git.subcult.tv/subculture-collective/hasanara-web@sha256:<digest> <built commit>
```

The deploy checks refuse a `web-image.json` whose `frontend_tree` differs from the checked-out `frontend/`.

The [clip export flow](docs/clip-exports.md) requires an enabled Rekolekt clip worker; the web app starts downloads automatically and saves ranges independently of cached media. Completed exports also offer the producer's versioned provenance/caption JSON and a manual handoff to clpr's reviewed draft importer. The same guide records the required frontend checks and generated-fixture qualification.

### Refresh the Explore trends index

Trends loads [a dated snapshot](frontend/data/explore.json) only when a reader opens that view. Discover and Then & now still query the live API. Refresh the snapshot after a month closes, after a transcript backfill, or when a recording or chapter is withdrawn. The web build never connects to the archive database.

From the repository root, run the [read-only export](frontend/scripts/explore-index.sql) against the HasanAra archive using a configured PostgreSQL connection. Review the diff and ship the snapshot with the web frontend.

```sh
psql -XAtq -v ON_ERROR_STOP=1 -f frontend/scripts/explore-index.sql > frontend/data/explore.json.new &&
  jq -e 'type == "array" and length > 0' frontend/data/explore.json.new &&
  mv frontend/data/explore.json.new frontend/data/explore.json
npm --prefix frontend run test -- --run src/tests/exploreTrends.test.ts
```

The export uses dated recordings with transcripts and known durations through the last complete UTC month. It filters published topic mentions to whole terms, then counts distinct recording minutes by segment start time. Repeated words and overlapping captions in the same minute count once. The denominator includes all eligible recorded hours, including recordings without a match. Gaps in coverage stay absent. A citation points to the first match in the most densely matched ten-minute block for that month. Chapter titles come from published chapters. No transcript text goes into the snapshot.

[Curated collections](frontend/src/features/archive/exploreCollections.ts) are edited separately. Check each pick against the source transcript and the Watch timestamp before publishing. Descriptions are editorial summaries.

## Social card

The frontend image rasterizes `social-card.svg` with only DejaVu fonts installed, so the served file has its text converted to outlines. Edit `branding/social-card.source.svg`, then export it with the HasanAra pack fonts from SUBCULT Studio (Newsreader, Inter Tight; `branding/2026-10-01-packs/brands/hasanara/fonts`):

```bash
printf '<?xml version="1.0"?><fontconfig><dir>%s</dir><cachedir>/tmp/hasanara-fc</cachedir></fontconfig>' \
  /path/to/subcult-studio/branding/2026-10-01-packs/brands/hasanara/fonts > /tmp/hasanara-fonts.conf
FONTCONFIG_FILE=/tmp/hasanara-fonts.conf inkscape --export-text-to-path --export-plain-svg \
  --export-filename=branding/assets/social-card.svg branding/social-card.source.svg
```

Check the result with `rsvg-convert --width 1200 --height 630`, then restart the frontend so `/social-preview.png` is regenerated.

## Checkout

```bash
git clone --recurse-submodules <this repository>
git submodule update --init   # for an existing clone
```

## Validate

```bash
python3 -m venv .validate-venv
.validate-venv/bin/pip install -c core/constraints.txt pydantic
.validate-venv/bin/python scripts/validate.py
```

The validator renders the full production Compose model with inert values and applies the core preflight's service, diarization and network checks. It also checks `web-image.json`, renders the web project, and reports when `frontend/` has changed since the recorded web image was built. Pull request CI runs it, `scripts/web_manifest.test.py` and the frontend checks; see `docs/ci.md`.

## Adopt a core release

1. Merge the change in Rekolekt and publish a release candidate there. Keep its verified `release-images.json`.
2. Here, check out that release's `source_commit` in `core`, save its manifest unchanged as `release-images.json`, and run `npm --prefix frontend run api:check` (regenerate the types with `api:generate` if the API changed). Commit the submodule pointer with the manifest, and open a pull request.
3. After merge, on the host: `git pull --recurse-submodules`, then `bin/compose-prod preflight` and `bin/compose-prod deploy`.

For the first backend-only release, follow [the prepared adoption steps](docs/backend-only-core-adoption.md) instead: they keep the stopped production-server worker stopped and replace the October 3 incident API image.

The core preflight fails unless both trees are clean, the core checkout matches the manifest's `source_commit`, and every rendered image matches the manifest. It covers the `hasanara` project only; the web container is outside it. See the core [client branding guide](core/docs/deployment/client-branding.md#production-deployment-layout) for the layout contract, and [the production-server cutover runbook](docs/production-server-cutover.md) for moving the running installation to this layout.

## Search index maintenance

On HasanAra, PostgreSQL flushes pending updates to the two main full-text indexes at 512 KiB. This limits how much extra data each search reads during transcript backfills. The tradeoff is more frequent index writes. After recreating either index, restore its setting in the archive database.

```sql
ALTER INDEX segments_text_tsv_idx SET (gin_pending_list_limit = 512);
ALTER INDEX youtube_segments_caption_only_tsv_idx SET (gin_pending_list_limit = 512);
```

To return to the database default, use `RESET (gin_pending_list_limit)` in place of each `SET` clause.

## Search under host load

The client overlay gives PostgreSQL and the API 4096 CPU shares each. Shares affect scheduling only when processes compete for CPU. The memory ceilings are 16 GiB for PostgreSQL and 8 GiB for the API, more than twice their observed peaks on the production server when these limits were set. Each combined memory and swap limit matches its memory ceiling so the kernel cannot swap out more pages. Pages already in swap return as the services access them.

Check each container's `memory.current`, `memory.peak` and `memory.events` under its cgroup after a large backfill or a change to database concurrency. Hitting a ceiling can cause an out-of-memory kill. To raise a ceiling without restarting, change both limits together with `docker update --memory` and `--memory-swap`, then match them in the overlay. To restore host defaults, remove the three resource settings from each service and recreate those services in a maintenance window.

## Deploy the web image

The web container runs in its own Compose project, `hasanara-web`, outside the core `hasanara` project that the core release preflight validates. Core is headless: from Rekolekt `5d71685` on, its preflight accepts only the services in its manifest. Caddy proxies `hasanara.tv` to `hasanara-web:80` on the `management` network (through `umami-site-proxy`) and strips `/api` before proxying to `hasanara-api:8000`; the container name, network and host port stay as they were.

```bash
git pull --recurse-submodules
bin/compose-prod web-preflight
bin/compose-prod deploy-web
```

`web-preflight` checks that `web-image.json` names a `hasanara-web` digest built from the checked-out `frontend/` tree, that the web inputs are committed, that the web project renders that image with the container name `hasanara-web`, that its external network exists, and that the project has no other containers. `deploy-web` runs it and the core preflight, pulls the image, removes a `hasanara-web` container that belongs to another Compose project (the core `frontend` service before this layout), starts the web project and waits for the container to report healthy. It does not touch the database, API, worker or other services. The image comes from `web-image.json`; `.env.prod` is not read. The container regenerates `/social-preview.png` when it starts. `bin/compose-prod web ps|logs|images|config` inspects the project.

https://www2.onnwee.me
