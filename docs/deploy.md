# Deploy

CI runs on every PR (`.github/workflows/ci.yml`): install, lint, typecheck, test, build via Turborepo, plus a Docker build of each app.
After CI passes on `main`, `.github/workflows/deploy.yml` (also runnable manually) builds three images, pushes them to Artifact Registry and deploys three Cloud Run services (`kcom-web-staging`, `kcom-api-staging`, `kcom-admin-staging`, min instances 0). GitHub authenticates to GCP with Workload Identity Federation (no keys). The deploy job skips cleanly until the repo variables below are set.

Images: `apps/<app>/Dockerfile`, built from the repo root (`docker build -f apps/web/Dockerfile .`). All listen on `$PORT` (Cloud Run sets 8080).

## One-time GCP setup

Replace the values below, then run in a terminal logged in with `gcloud auth login`.

```bash
export PROJECT_ID=kcom-staging          # globally unique
export REGION=europe-west1
export REPO=kcom
export GH_REPO=ZoewoxTechnologies/kcom-v2
export SA=github-deployer

gcloud projects create $PROJECT_ID
gcloud billing projects link $PROJECT_ID --billing-account=<BILLING_ACCOUNT_ID>
gcloud config set project $PROJECT_ID

gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com \
  secretmanager.googleapis.com

gcloud artifacts repositories create $REPO --repository-format=docker --location=$REGION

# Runtime service account (what the services run as) and deployer service account
gcloud iam service-accounts create kcom-run
gcloud iam service-accounts create $SA
SA_EMAIL=$SA@$PROJECT_ID.iam.gserviceaccount.com
RUN_SA=kcom-run@$PROJECT_ID.iam.gserviceaccount.com

gcloud projects add-iam-policy-binding $PROJECT_ID --member=serviceAccount:$SA_EMAIL \
  --role=roles/artifactregistry.writer
# run.admin only on services named kcom-*
gcloud projects add-iam-policy-binding $PROJECT_ID --member=serviceAccount:$SA_EMAIL \
  --role=roles/run.admin \
  --condition="title=kcom-services-only,expression=resource.name.startsWith('projects/$PROJECT_ID/locations/$REGION/services/kcom-')"
# act-as only the runtime service account
gcloud iam service-accounts add-iam-policy-binding $RUN_SA \
  --member=serviceAccount:$SA_EMAIL --role=roles/iam.serviceAccountUser

# Workload Identity Federation, restricted to this repo's main branch
gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc github-oidc \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository=='$GH_REPO' && assertion.ref=='refs/heads/main'"

PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')
gcloud iam service-accounts add-iam-policy-binding $SA_EMAIL \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$GH_REPO"

# Value for the GCP_WORKLOAD_IDENTITY_PROVIDER secret
echo "projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github-oidc"
echo $SA_EMAIL
```

If the org blocks public services (domain-restricted sharing), the deploy step's `allUsers` binding fails; relax the org policy for this project.

## GitHub settings

Repo → Settings → Secrets and variables → Actions.

| Kind     | Name                             | Value                                  |
| -------- | -------------------------------- | -------------------------------------- |
| Secret   | `GCP_WORKLOAD_IDENTITY_PROVIDER` | provider path printed above            |
| Secret   | `GCP_SERVICE_ACCOUNT`            | `$SA_EMAIL`                            |
| Variable | `GCP_PROJECT_ID`                 | `$PROJECT_ID`                          |
| Variable | `GCP_REGION`                     | `europe-west1`                         |
| Variable | `GCP_ARTIFACT_REPO`              | `kcom`                                 |

Or: `gh variable set GCP_PROJECT_ID --repo $GH_REPO` / `gh secret set ... --repo $GH_REPO`.

Also set these repository variables (plain values, not secret). Suggested staging values assume the first `*.run.app` URLs; update them when the custom subdomains exist.

| Variable                      | Used by         | Suggested value / note                                                             |
| ----------------------------- | --------------- | ---------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`             | web, api, admin | web service URL, e.g. `https://kcom-web-staging-<hash>.europe-west1.run.app`       |
| `PUBLIC_API_URL`              | web, api, admin | api service URL (also used as `BETTER_AUTH_URL`)                                   |
| `CORS_ORIGINS`                | api             | comma-separated web and admin URLs                                                 |
| `COOKIE_DOMAIN`               | api             | empty on run.app; `.staging.kingdomcapstone.org` once on custom subdomains         |
| `EMAIL_FROM`                  | api             | `Kingdom Capstone Outreach Ministries <noreply@kingdomcapstone.org>`               |
| `CONTACT_NOTIFICATION_EMAIL`  | api             | inbox that receives contact alerts                                                 |
| `PUBLIC_TURNSTILE_SITE_KEY`   | web (build)     | `0x4AAAAAAGXL-OwcfZHq4XWw`                                                         |
| `CLOUDINARY_CLOUD_NAME`       | api             | Cloudinary cloud name                                                              |
| `CLOUDINARY_API_KEY`          | api             | Cloudinary API key (the secret is in Secret Manager)                               |
| `CLOUDINARY_UPLOAD_PRESET`    | api             | optional                                                                           |
| `CLOUDINARY_DOCUMENT_UPLOAD_PRESET` | api         | optional; signed preset for PDF uploads (without it, PDF uploads are off)          |
| `PUBLIC_POSTHOG_KEY`, `PUBLIC_POSTHOG_HOST` | web (build) | optional; empty disables analytics                                           |
| `SENTRY_DSN`                  | api, web        | optional; empty is a no-op                                                         |
| `PUBLIC_SENTRY_DSN`, `PUBLIC_SENTRY_ENVIRONMENT` | web (build) | optional browser error reporting                                      |
| `VITE_SENTRY_DSN`, `VITE_SENTRY_ENVIRONMENT` | admin (build) | optional                                                               |

Intentionally unset on staging:

| Variable                                   | Why                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `COOKIE_SECURE`                            | defaults to true; only set false for local http development              |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `EDITOR_EMAIL`, `EDITOR_PASSWORD` | used only by the `seed:users` script, run by hand         |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | source map upload is not set on staging yet (needs a build secret, not a build arg) |
| `SENTRY_RELEASE`, `PUBLIC_SENTRY_RELEASE`, `VITE_SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE` | not set on staging yet |
| `DEV_PORT`, `PORT`                          | local dev only; Cloud Run sets `PORT`                                     |

`PUBLIC_API_URL` and `PUBLIC_SITE_URL` are baked into the web and admin images, and the run.app URLs are only known after the first deploy. Deploy once, read the URLs from `gcloud run services list`, set the variables, then run "Deploy staging" again.

## Runtime secrets (Secret Manager)

The API reads these secrets; web and admin need none. Create each secret once, typing the value yourself (it is read from stdin, never put in shell history or a file):

```bash
for name in database-url better-auth-secret resend-api-key turnstile-secret-key internal-job-token cloudinary-api-secret; do
  gcloud secrets create $name --replication-policy=automatic --project=$PROJECT_ID
done

# Add a value (paste, then Ctrl-D). Repeat per secret.
gcloud secrets versions add database-url          --data-file=- --project=$PROJECT_ID  # Neon staging connection string (pooled, sslmode=require)
gcloud secrets versions add better-auth-secret    --data-file=- --project=$PROJECT_ID  # openssl rand -base64 32
gcloud secrets versions add resend-api-key        --data-file=- --project=$PROJECT_ID  # Resend API key
gcloud secrets versions add turnstile-secret-key  --data-file=- --project=$PROJECT_ID  # Turnstile secret for the site key above
gcloud secrets versions add internal-job-token    --data-file=- --project=$PROJECT_ID  # openssl rand -base64 32
gcloud secrets versions add cloudinary-api-secret --data-file=- --project=$PROJECT_ID  # Cloudinary API secret
```

Grant access. The runtime service account reads all of them; the deployer reads only `database-url`, to run migrations from CI:

```bash
for name in database-url better-auth-secret resend-api-key turnstile-secret-key internal-job-token cloudinary-api-secret; do
  gcloud secrets add-iam-policy-binding $name --project=$PROJECT_ID \
    --member=serviceAccount:kcom-run@$PROJECT_ID.iam.gserviceaccount.com \
    --role=roles/secretmanager.secretAccessor
done
gcloud secrets add-iam-policy-binding database-url --project=$PROJECT_ID \
  --member=serviceAccount:$SA@$PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/secretmanager.secretAccessor
```

Services are mapped with `--set-secrets` using `latest`; rotate by adding a new version and redeploying.

## Migrations

The `migrate` job in `deploy.yml` runs `pnpm --filter @kcom/db db:migrate` on the runner against `database-url` before any service deploys, so a failed migration stops the deploy and leaves running revisions untouched. Keep migrations backwards compatible with the previous revision (add first, remove in a later deploy). The Neon database must accept connections from GitHub-hosted runners.

Services are labelled `ministry=kcom`.

## First deploy

Merge to `main` (or run "Deploy staging" manually from the Actions tab). Then get the service URLs:

```bash
gcloud run services list --region=$REGION
```

## Cloudflare (staging subdomain)

Prerequisite: the domain's zone is on Cloudflare (free plan, nameservers switched).

Cloud Run domain mappings are not available in every region; `europe-west1` supports them.

1. Map custom domains (verifies domain ownership first time via Search Console):
   ```bash
   gcloud domains verify kingdomcapstone.org   # once
   gcloud beta run domain-mappings create --service=kcom-web-staging   --domain=staging.kingdomcapstone.org       --region=$REGION
   gcloud beta run domain-mappings create --service=kcom-api-staging   --domain=api.staging.kingdomcapstone.org   --region=$REGION
   gcloud beta run domain-mappings create --service=kcom-admin-staging --domain=admin.staging.kingdomcapstone.org --region=$REGION
   ```
   Each prints the DNS target (usually `CNAME ghs.googlehosted.com`).
2. Cloudflare → DNS: add a `CNAME` for each host to `ghs.googlehosted.com`, **Proxied** (orange cloud).
3. SSL/TLS → set mode to **Full (strict)**. (Google issues the origin cert; it can take ~15 min. Keep the record DNS-only until the mapping shows a certificate, then enable the proxy.)
4. Caching → Cache Rules (in this order):
   1. **Bypass**: hostname is `api.staging.kingdomcapstone.org` or `admin.staging.kingdomcapstone.org` → Bypass cache.
   2. **Cache public HTML**: hostname is `staging.kingdomcapstone.org` and the request is a GET and the URI path does not start with `/api` → Eligible for cache; Edge TTL: ignore origin, 5 minutes; Browser TTL: respect origin.
   3. Static assets (`/_astro/*`) are fingerprinted: Edge TTL 1 year.
5. Optional: Cache Reserve/Tiered Cache are not needed. A rule that keeps cached pages warm reduces cold starts for visitors.

Purge cache after a deploy if HTML looks stale: Cloudflare → Caching → Purge Everything.
