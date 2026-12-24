# Deploying FloodWise to Google Cloud Run

FloodWise is packaged as a single production container (`Dockerfile`) that serves both the Express REST API (`/api/*`) and the compiled React Vite static bundle (`client/dist`) on `$PORT` (default `8080`).

## Cost-Protection Settings

The included deployment script configures Cloud Run with:

- Region: `us-central1`
- `--min-instances=0` (scales to zero when idle so compute costs $0)
- `--max-instances=3` (caps unexpected traffic spikes)
- `--memory=512Mi` and `--cpu=1` (fits comfortably inside Google Cloud Run's monthly free tier)

## Database Options

### Option 1: Serverless PostgreSQL (Recommended for $0 Idle Cost)

Use a free-tier managed PostgreSQL database such as [Neon](https://neon.tech) or [Supabase](https://supabase.com):

1. Create a PostgreSQL database and copy its SSL connection string (`postgresql://user:pass@host/dbname?sslmode=require`).
2. Export your environment variables and run the deploy script:

```bash
export GCP_PROJECT_ID="your-gcp-project-id"
export DATABASE_URL="postgresql://user:pass@host/dbname?sslmode=require"
export JWT_SECRET="$(openssl rand -hex 32)"

chmod +x deploy/gcp-deploy.sh
./deploy/gcp-deploy.sh
```

### Option 2: Google Cloud SQL for PostgreSQL

FloodWise supports Cloud SQL Unix socket connections automatically when `INSTANCE_CONNECTION_NAME` is set.

1. Create a Cloud SQL PostgreSQL 16 instance (e.g., `db-f1-micro` in `us-central1`).
2. Create a database `floodwise` and user `floodwise`.
3. Grant the Cloud Run runtime service account the `roles/cloudsql.client` IAM role.
4. Deploy with the Cloud SQL environment variables:

```bash
export GCP_PROJECT_ID="your-gcp-project-id"
export INSTANCE_CONNECTION_NAME="your-gcp-project-id:us-central1:floodwise-pg"
export DB_USER="floodwise"
export DB_PASSWORD="your-strong-db-password"
export DB_NAME="floodwise"
export JWT_SECRET="$(openssl rand -hex 32)"

./deploy/gcp-deploy.sh
```

Note: Unlike serverless PostgreSQL, a running Cloud SQL instance incurs hourly compute charges even when Cloud Run is scaled to zero. Stop the instance when not demoing, or use Option 1 for $0 idle cost.

## Storing Secrets with Secret Manager (Recommended for Production)

For long-lived production deployments, store `DATABASE_URL` and `JWT_SECRET` in Google Cloud Secret Manager and pass them via `--set-secrets`:

```bash
printf "%s" "$JWT_SECRET" | gcloud secrets create floodwise-jwt-secret --data-file=-
printf "%s" "$DATABASE_URL" | gcloud secrets create floodwise-database-url --data-file=-

gcloud run services update floodwise \
  --region=us-central1 \
  --set-secrets="JWT_SECRET=floodwise-jwt-secret:latest,DATABASE_URL=floodwise-database-url:latest"
```

## Setting Billing Budget Alerts

To protect your GCP trial credits or personal billing account:

1. Open **Billing -> Budgets & alerts** in the Google Cloud Console.
2. Click **Create budget** scoped to your FloodWise project.
3. Set a monthly target amount (for example, $5 or $10).
4. Configure email alerts at 50%, 90%, and 100% of actual and forecasted spend.

## Post-Deployment Verification

```bash
SERVICE_URL="$(gcloud run services describe floodwise --region=us-central1 --format='value(status.url)')"
curl -s "${SERVICE_URL}/api/health"
```

You should see `{"status":"ok","database":"connected",...}` and the interactive map UI at `${SERVICE_URL}`.
