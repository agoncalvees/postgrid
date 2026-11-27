#!/bin/sh
set -eu

# The application expects configuration in its process environment.
DATABASE_URL=$(cat /run/secrets/database_url)
export DATABASE_URL

if [ -r /run/secrets/auth_secret ]; then
    BETTER_AUTH_SECRET=$(cat /run/secrets/auth_secret)
    export BETTER_AUTH_SECRET
fi

if [ -r /run/secrets/admin_password ]; then
    POSTGRID_ADMIN_EMAIL=$(cat /run/secrets/admin_email)
    POSTGRID_ADMIN_PASSWORD=$(cat /run/secrets/admin_password)
    export POSTGRID_ADMIN_EMAIL POSTGRID_ADMIN_PASSWORD
fi

exec "$@"
