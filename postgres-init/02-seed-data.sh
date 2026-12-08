#!/bin/sh
# Seeds initial site content and optional sample data from 02-seed-data.sql.template.
#
# The Cloudinary cloud name is injected from the CLOUDINARY_CLOUD_NAME environment
# variable at init time instead of being hardcoded in committed SQL. When it is
# absent, the SQL removes seeded image URLs so the content can be used without
# Cloudinary (for example, with production MinIO).
#
# Postgres only auto-runs *.sql files, so the data lives in a *.sql.template file
# that this script substitutes and pipes into psql. No `exit` is used so the script
# behaves correctly whether the entrypoint executes or sources it.

template="/docker-entrypoint-initdb.d/02-seed-data.sql.template"
cloudinary_enabled=false

if [ -z "${CLOUDINARY_CLOUD_NAME:-}" ]; then
  echo "02-seed-data.sh: CLOUDINARY_CLOUD_NAME is not set — seeding without Cloudinary image URLs."
else
  cloudinary_enabled=true
  echo "02-seed-data.sh: seeding content with Cloudinary image URLs."
fi

seed_samples="${SEED_SAMPLE_DATA:-false}"
case "$seed_samples" in
  true|false) ;;
  *)
    echo "02-seed-data.sh: SEED_SAMPLE_DATA must be true or false." >&2
    return 1 2>/dev/null || exit 1
    ;;
esac

echo "02-seed-data.sh: sample data enabled: ${seed_samples}."

if [ "$cloudinary_enabled" = true ]; then
  # Escape characters that are special in a sed replacement (\, | delimiter, &).
  escaped_cloud_name=$(printf '%s' "$CLOUDINARY_CLOUD_NAME" | sed 's/[\\|&]/\\&/g')
  sed "s|__CLOUDINARY_CLOUD_NAME__|${escaped_cloud_name}|g" "$template"
else
  cat "$template"
fi | psql -v ON_ERROR_STOP=1 \
    -v "cloudinary_enabled=${cloudinary_enabled}" \
    -v "seed_sample_data=${seed_samples}" \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB"
