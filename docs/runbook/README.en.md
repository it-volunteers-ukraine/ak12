# AK-12 Runbook

Operational guide for developers and operators who configure, run, and maintain the project.

## Runtime profiles

| Profile | Database | Storage / infrastructure | Command |
| --- | --- | --- | --- |
| `dev` | Supabase | Cloudinary | `npm run dev` or `podman compose --profile dev up dev` |
| `prod` (Compose) | Local PostgreSQL 17 | Storage from `.env` or local MinIO | `podman compose up --build prod` |
| `local-storage` | — | Local MinIO for testing | `podman compose --profile local-storage up -d minio minio-init` |

Compose is for local change testing. The `prod` service runs the production build of the app, but it does not represent a production deployment: Compose can also run a local database and test MinIO. For production, build/run the app with the `Dockerfile` separately from the manually configured PostgreSQL and MinIO (or other storage provider). Do not use local Compose credentials in production. `.env.example` is dev-oriented (Supabase + Cloudinary); local Compose `prod` switches the database to PostgreSQL, and set `STORAGE_CLIENT=minio` separately when testing with local MinIO.

## Requirements and setup

- Node.js 24 LTS;
- npm;
- Podman Desktop or Docker Desktop;
- access to Supabase, Cloudinary, MinIO, and PostgreSQL credentials.

```bash
git clone <repository-url>
cd ak12
cp .env.example .env
npm ci
```

On Windows, copy `.env.example` to `.env` manually. Docker Compose can be used by replacing `podman compose` with `docker compose`.

## Environment variables

The `.env` file is local-only. Compose passes it to the local application service through `env_file`; it is not copied into the Docker image. Pass production runtime settings when starting the container. The Compose `database` service receives local PostgreSQL settings, `CLOUDINARY_CLOUD_NAME` for seed substitution, and the `SEED_SAMPLE_DATA` flag.

### Database

| Variable | Purpose |
| --- | --- |
| `POSTGRES_HOST` | PostgreSQL host; local Compose overrides it to `database` for its `prod` service. |
| `POSTGRES_PORT` | PostgreSQL port, normally `5432`. |
| `POSTGRES_USER` | Database user. |
| `POSTGRES_PASSWORD` | Database password. |
| `POSTGRES_DB` | Database name, normally `ak12`. |
| `DB_CLIENT` | `supabase` for dev or `postgres` when using PostgreSQL; local Compose `prod` sets `postgres`. |

### Supabase — dev

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY`, and the server-only `SUPABASE_SERVICE_ROLE_KEY`.

### Cloudinary — dev

`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `CLOUDINARY_MEDIA_FOLDER`.

### Storage provider

`STORAGE_ENDPOINT` (the S3-compatible endpoint, e.g. `http://minio:9000` on the Compose network), `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_BUCKET`, `STORAGE_MEDIA_FOLDER`, and `STORAGE_CLIENT` (`minio` for S3-compatible storage or `cloudinary`).

Compose passes the `STORAGE_*` values from `.env` to the application without overriding them. `.env.example` selects Cloudinary for dev. To test with local MinIO, set `STORAGE_CLIENT=minio`, `STORAGE_ENDPOINT=http://minio:9000`, `STORAGE_ACCESS_KEY=minioadmin`, and `STORAGE_SECRET_KEY=minioadmin` in `.env` (or use matching custom keys for MinIO and the app), then start the `local-storage` profile. These default keys are for local testing only. Without that profile, the app uses the configured external endpoint or Cloudinary.

Local MinIO binds its API and console to `127.0.0.1` and creates the bucket through `minio-init`. Its image is pinned by digest; review its provenance before using it outside local testing.

### SMTP email service

| Variable | Purpose |
| --- | --- |
| `SMTP_HOST` | SMTP server host (e.g., `smtp.example.com`). |
| `SMTP_PORT` | SMTP port, normally `587` (STARTTLS) or `465` (TLS). |
| `SMTP_USER` | SMTP username / account for authentication. |
| `SMTP_PASSWORD` | SMTP password / app password for authentication. |
| `SMTP_TO` | Recipient email address for feedback form submissions. |
| `SMTP_SECURE` | Set to `true` for TLS (port 465) or `false` for STARTTLS / non-SSL (port 587). |

### Admin panel

`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_2FA_SECRET`, and `SESSION_SECRET_KEY`.

Bcrypt hashes contain `$`; keep them literal in single quotes:

```env
ADMIN_PASSWORD_HASH='$2b$10$...'
```

Generate a session key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Generate a bcrypt hash:

```bash
node -e "require('bcryptjs').hash('PUT_PASSWORD_HERE', 10).then(console.log)"
```

## Local development

For the dev profile:

```env
DB_CLIENT=supabase
```

```bash
npm run dev
```

Open <http://localhost:3000>. To use local PostgreSQL instead:

```env
DB_CLIENT=postgres
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
```

## Local integration testing with Compose

```bash
podman compose up --build prod
podman compose up -d --build prod
podman compose ps
```

This command starts local `database` and `prod` containers for testing. The `prod` service is built from the production Dockerfile, but this stack is not a production deployment. To test with local MinIO, start it first:

```bash
podman compose --profile local-storage up -d minio minio-init
```

Set `STORAGE_CLIENT=minio`, `STORAGE_ENDPOINT=http://minio:9000`, the bucket, and matching local keys in `.env`. Wait for `minio-init` to complete successfully before starting `prod`. View logs with:

```bash
podman compose logs -f prod
podman compose logs -f database
podman compose logs -f minio
```

After changing `.env`, recreate the application container:

```bash
podman compose up -d --force-recreate prod
```

Stop without deleting data:

```bash
podman compose down
```

Do not use `down -v` without approval: it removes volumes, including `postgres_data`.

Check a secret without printing it:

```bash
podman compose exec prod sh -c 'test -n "$ADMIN_PASSWORD_HASH" && echo "hash is set" || echo "hash is missing"'
```

## Database operations

The local Compose PostgreSQL uses the `postgres_data` volume. Scripts in `postgres-init/` run automatically only when an empty data directory is initialized.

```bash
podman compose ps database
podman compose logs database
```

Important files:

- `postgres-init/01-init.sql` — main schema;
- `postgres-init/02-seed-data.sql.template` — initial site content and optional sample vacancies and subdivisions;
- `postgres-init/02-seed-data.sh` — substitutes the Cloudinary cloud name and pipes the template to `psql`.

Compose passes `CLOUDINARY_CLOUD_NAME` to the local PostgreSQL container. Seeding runs even when this variable is unset: seeded Cloudinary image URLs are removed while text and other fields are preserved. When configured, the Cloudinary name is substituted into those URLs. `.env.example` enables sample vacancies and subdivisions with `SEED_SAMPLE_DATA=true`; set it to `false` to omit them during the database's first initialization. If the variable is unset, Compose defaults it to `false`. PostgreSQL initialization scripts do not run again for an existing data volume.

Changing an initialization SQL file does not migrate an existing database. Use an approved migration or explicitly reviewed SQL operation.

For production, run the application image built from `Dockerfile` separately and pass runtime configuration for your manually configured PostgreSQL and MinIO/S3 services. Do not use the Compose stack, local volumes, or credentials for production.

For a separately installed local PostgreSQL:

```bash
psql -h localhost -U <user> -d <database> -f postgres-init/01-init.sql
```

## Admin panel and 2FA

The admin panel is available at `/management-console-12ak/`. Authentication uses the admin email/password followed by a six-digit TOTP code.

Generate a TOTP secret:

```bash
node -e "console.log(require('otplib').generateSecret())"
```

Store it as `ADMIN_2FA_SECRET` in `.env`. A QR code contains the same secret and must be protected like `.env`.

Never commit or log passwords, hashes, TOTP codes, tokens, cookies, API keys, service-role keys, QR codes, or form payloads. Rotate a secret immediately after compromise.

## Validation commands

```bash
npm run lint
npm test -- --runInBand
npm run build
```

Run production without containers:

```bash
npm run build
npm run start:prod
```

## Troubleshooting

### An environment variable is empty

1. Confirm that it is active in `.env`, not commented out.
2. Use `ADMIN_PASSWORD_HASH='$2b$10$...'` for bcrypt hashes.
3. Inspect `prod`, not `database`.
4. Recreate the container with `--force-recreate`.
5. Keep server secrets in runtime environment lookups, not build-time configuration.

### PostgreSQL is unavailable

Inside Compose, the host must be `database`, not `localhost`. Check `podman compose ps`, the database healthcheck, and `podman compose logs database`.

### Admin login fails

Verify `ADMIN_EMAIL`, the bcrypt hash, a 32-character minimum `SESSION_SECRET_KEY`, and clock synchronization for TOTP.

### Image upload fails

For dev, verify the Cloudinary variables. For prod, verify the configured storage provider, endpoint, and credentials; the bundled MinIO is started only with the `local-storage` profile.

### Email delivery fails

Verify that `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_TO` are configured in `.env`. Check that `SMTP_SECURE` matches the port (`true` for 465, `false` for 587) and that the SMTP provider allows connections with the provided credentials.
