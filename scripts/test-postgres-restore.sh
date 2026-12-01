#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Keep the source, the archive and the restored database in one disposable container.
POSTGRES_PASSWORD=$(openssl rand -hex 24)
export POSTGRES_PASSWORD
container=$(docker run --detach --rm --publish 127.0.0.1::5432 \
    --env POSTGRES_PASSWORD --env POSTGRES_USER=wasantha --env POSTGRES_DB=shop_tests postgres:17-alpine)
trap 'docker stop "$container" > /dev/null' EXIT

pg() {
    MSYS_NO_PATHCONV=1 docker exec --user postgres "$container" "$@"
}
for ((attempt = 0; attempt < 60; attempt++)); do
    if pg pg_isready -q -h 127.0.0.1 -U wasantha -d shop_tests; then break; fi
    sleep 1
done
pg pg_isready -h 127.0.0.1 -U wasantha -d shop_tests

address=$(docker port "$container" 5432/tcp)
export TEST_DB_USER=wasantha TEST_DB_PASSWORD="$POSTGRES_PASSWORD"
export TEST_DATABASE_URL="jdbc:postgresql://${address}/shop_tests"
mvn -B -f backend/pom.xml '-Dtest=AccessIntegrationTest#photoRequestBecomesPrivateCustomerQuoteThenABookedDelivery' test

# Record the original order, booking date and photo checksum before taking the backup.
witness=$(pg psql -XAt -v ON_ERROR_STOP=1 -U wasantha -d shop_tests -c \
    "SELECT request_id, reference_number, delivery_day, encode(sha256(jpeg), 'hex')
     FROM list_photo JOIN delivery USING (request_id) JOIN quote_request ON id = request_id")
if [[ -z "$witness" || "$witness" == *$'\n'* ]]; then
    echo "Expected one booked photo request in the test database." >&2
    exit 1
fi
IFS='|' read -r RESTORE_REQUEST_ID RESTORE_REFERENCE_NUMBER RESTORE_DELIVERY_DAY RESTORE_PHOTO_SHA256 <<< "$witness"
export RESTORE_REQUEST_ID RESTORE_REFERENCE_NUMBER RESTORE_DELIVERY_DAY RESTORE_PHOTO_SHA256

pg pg_dump -U wasantha --format=custom --file=/tmp/shop.dump shop_tests
pg createdb -U wasantha --template=template0 shop_restored
pg pg_restore -U wasantha --single-transaction --dbname=shop_restored /tmp/shop.dump

export TEST_DATABASE_URL="jdbc:postgresql://${address}/shop_restored"
mvn -B -f backend/pom.xml -Dtest=RestoredQuoteIT test
