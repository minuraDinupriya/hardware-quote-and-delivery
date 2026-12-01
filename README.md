# Wasantha Hardware

A customer can photograph a mason’s list or select materials, request a delivered price, and accept a private quote from the shop. The owner prices the request, shares the quote by WhatsApp, and books the shop’s lorry. The storefront follows the supplied modern Figma Make design.

## Run on Windows

Start Docker Desktop with Linux containers, open PowerShell in this repository, and run:

```powershell
.\scripts\start-local.ps1
```

Open [the storefront](http://127.0.0.1:8080/) or [the staff workspace](http://127.0.0.1:8080/staff/). The script creates a private `.env` on first run and prints the URL after the catalogue responds. Use the `STAFF_USER` and `STAFF_PASSWORD` values in that file to sign in. The first build downloads the required images and packages.

On other platforms, copy `.env.example` to `.env`, fill the three blank secrets with independent random values (at least 32 random bytes for the link signing key), then run `docker compose up --build -d`. Run `docker compose stop` to stop the services. The named PostgreSQL volume retains requests and bookings.

### Portable interview demo

Extract the demo ZIP and run `.\start-demo.ps1` in PowerShell with Java 21 or newer installed. Open [the local demo](http://127.0.0.1:8081/). The script generates private credentials on first use and prints their file location. Fictional requests persist in the adjacent `demo-data` folder across restarts. This build binds to loopback and uses a file-backed H2 database. A customer link from this build opens on the same computer.

To reproduce the demo package, build `web/` first, then run `mvn -f backend/pom.xml -Plocal-demo clean verify`. Copy the resulting jar as `WasanthaHardware-demo.jar` beside `scripts/start-demo.ps1`. The default Maven build and Docker image use the PostgreSQL runtime driver.

## Try a fictional order

1. Request **800 red clay bricks** for a future date using fictional contact details. Keep the generated reference.
2. In the staff workspace, open the request. Price each brick at **LKR 50** and set the lorry charge to **LKR 4,000**. Preview the **LKR 44,000** total and issue the quote.
3. Select **Get customer link**. For a local demo, open it in another browser window on the same computer. For a hosted shop, staff can share the HTTPS link using WhatsApp.
4. Accept the delivered price in the customer window. At the counter, refresh the request, confirm a time window, and open the lorry diary for that date. Advance the delivery through loading, on the way, and delivered.

The sample figures are for this demonstration. New installations start with an empty inbox. Production prices and delivery fees are entered by staff. English is the initial interface language. The starter catalogue uses pieces for bricks, bags for cement, and cubes for sand. Confirm these terms with the owner before inviting customers. A real phone number and Maps URL can be set using the public contact variables in `.env` and rebuilding the frontend.

## Engineering decisions

| Decision | Reason |
| --- | --- |
| Next.js, React and TypeScript, exported as static pages | The storefront and staff screens share one origin with the API. Spring serves the built pages. A separate Node server is unnecessary in production. |
| Java 21, Spring Boot, Spring Security and JDBC | The API owns validation, permissions and state changes. Explicit SQL makes the transaction and single-lorry locking behaviour inspectable. |
| PostgreSQL and Flyway | A versioned schema stores original requests, issued line items, and bookings. Decimal prices are rounded per line to cents. Later catalogue changes preserve issued quotes. |
| Private JPEGs in the database | One transaction stores the request and its handwritten list. The server decodes, bounds and re-encodes JPEG/PNG photos, strips camera metadata, and serves images only to signed-in staff. This avoids a separate object-storage account for the first shop. |
| Expiring customer links | Only staff can obtain a signed link. It carries a seven-day access window. The browser reads the secret from the URL fragment and supplies it in a request header. Customers see their quoted items and delivery times. |
| Database-enforced coordination | The request key and payload fingerprint make retries safe. Staff transitions lock the request row. Scheduling also locks the single lorry row, checks the interval, and writes the booking in the same transaction. Adjacent slots may touch. |

Quote acceptance and scheduling are separate. The customer agrees to a price. The owner reserves the vehicle. Windows use Sri Lanka local time.

## Development and verification

The `web/` directory contains the storefront. The `backend/` directory contains the API and migrations. For separate development servers, set the database and staff variables from `.env.example` in the backend process, start PostgreSQL at the configured JDBC URL, and run `mvn -f backend/pom.xml spring-boot:run`. Run `npm ci` and `npm run dev` in `web/`. Next.js forwards development API requests to port 8080.

| Check | Command |
| --- | --- |
| Rules, concurrent bookings, request replay, authorization, photo-to-booking HTTP workflow | `mvn -B -f backend/pom.xml verify` |
| Web checks and production export | In `web/`, run `npm ci`, `npm run lint`, `npm run build`, and `npm run typecheck`. |
| Mobile and desktop browser journeys | Against a disposable running shop, set `E2E_STAFF_PASSWORD`, run `npx playwright install chromium` and `npm run e2e` in `web/`. Set `E2E_STAFF_USER` if using a different username. |

Backend tests default to an isolated H2 database in PostgreSQL mode. To run them against PostgreSQL, supply `TEST_DATABASE_URL`, `TEST_DB_USER`, and `TEST_DB_PASSWORD` for a fresh, disposable database. The CI workflow provisions PostgreSQL, builds the combined application and runs the browser journeys against a separate empty shop database. The browser tests create real records and bookings, so use a disposable shop each run.

### PostgreSQL restore drill

From the repository root, use Bash (Git Bash on Windows) with OpenSSL, Maven, JDK 21 and a running Docker engine with Linux containers.

```bash
bash scripts/test-postgres-restore.sh
```

The drill books a fictional 800-brick order, backs it up with `pg_dump`, and restores it into a fresh PostgreSQL 17 database. It signs in through the staff API and checks the original reference, LKR 44,000 quote, JPEG checksum, and lorry diary entry. The script removes its temporary container and backup when it exits. GitHub Actions runs the same drill.

## Before a live pilot

Use the owner’s confirmed contact details and units. Put HTTPS in front of the app, set `SECURE_COOKIES=true`, configure a publicly reachable site URL, and restrict sign-in attempts and anonymous uploads at the reverse proxy. Keep the database private. Store credentials and the signing key outside Git.

Configure recurring backups on the pilot host and keep a protected copy outside the database host. Restore one of those backups into a separate database and open a fictional request and its photo. Rehearse restarting and reverting the application image against a compatible schema. Check that startup failures are visible and logs exclude customer details. Test a quote link on the customer’s phone through to a booked delivery before using real orders.
