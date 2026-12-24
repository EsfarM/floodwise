#!/usr/bin/env bash
set -euo pipefail

# FloodWise Google Cloud Run Deployment Script
# Deploys the single-container FloodWise app to Cloud Run in us-central1
# with min-instances=0 to keep idle compute costs at $0.

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${GCP_REGION:-us-central1}"
SERVICE_NAME="${CLOUD_RUN_SERVICE:-floodwise}"
REPO_NAME="${ARTIFACT_REPO:-floodwise}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Error: GCP_PROJECT_ID is not set and no active gcloud project was found." >&2
  echo "Run: export GCP_PROJECT_ID=your-project-id" >&2
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" && -z "${INSTANCE_CONNECTION_NAME:-}" ]]; then
  echo "Error: Set either DATABASE_URL (for Neon/Supabase/external Postgres) or INSTANCE_CONNECTION_NAME (for Cloud SQL)." >&2
  exit 1
fi

if [[ -z "${JWT_SECRET:-}" ]]; then
  echo "Error: JWT_SECRET must be set before deploying to production." >&2
  exit 1
fi

IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/${SERVICE_NAME}:${IMAGE_TAG}"

echo "==> Enabling required GCP services..."
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  --project="${PROJECT_ID}"

echo "==> Ensuring Artifact Registry repository exists..."
if ! gcloud artifacts repositories describe "${REPO_NAME}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud artifacts repositories create "${REPO_NAME}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="FloodWise container images" \
    --project="${PROJECT_ID}"
fi

echo "==> Building container image via Cloud Build: ${IMAGE_URI}"
gcloud builds submit \
  --tag "${IMAGE_URI}" \
  --project="${PROJECT_ID}" \
  .

ENV_VARS="NODE_ENV=production,COOKIE_SECURE=true,JWT_SECRET=${JWT_SECRET}"
CLOUD_SQL_ARGS=()

if [[ -n "${DATABASE_URL:-}" ]]; then
  ENV_VARS="${ENV_VARS},DATABASE_URL=${DATABASE_URL}"
fi

if [[ -n "${INSTANCE_CONNECTION_NAME:-}" ]]; then
  ENV_VARS="${ENV_VARS},INSTANCE_CONNECTION_NAME=${INSTANCE_CONNECTION_NAME},DB_USER=${DB_USER:-floodwise},DB_PASSWORD=${DB_PASSWORD:-},DB_NAME=${DB_NAME:-floodwise}"
  CLOUD_SQL_ARGS+=(--add-cloudsql-instances="${INSTANCE_CONNECTION_NAME}")
fi

echo "==> Deploying ${SERVICE_NAME} to Cloud Run (${REGION})..."
gcloud run deploy "${SERVICE_NAME}" \
  --image="${IMAGE_URI}" \
  --region="${REGION}" \
  --platform=managed \
  --allow-unauthenticated \
  --port=8080 \
  --memory=512Mi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=3 \
  --concurrency=80 \
  --timeout=60 \
  --set-env-vars="${ENV_VARS}" \
  "${CLOUD_SQL_ARGS[@]}" \
  --project="${PROJECT_ID}"

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --region="${REGION}" --project="${PROJECT_ID}" --format='value(status.url)')"
echo "==> Deployment complete!"
echo "    Live URL: ${SERVICE_URL}"
echo "    Health check: ${SERVICE_URL}/api/health"
