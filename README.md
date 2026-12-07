# Estocaí

**Inventory and sales management for small businesses.**

Estocaí brings product records, stock operations, sales, and business reporting into one application. It is built for day-to-day retail workflows and supports multiple companies with data and access scoped to each active company.

## What it does

- **Manage the catalog:** maintain products, categories, brands, suppliers, and customers.
- **Run sales:** create pending or completed sales, resume pending work, and keep the customer optional. Stock changes only when a sale is completed.
- **Track inventory:** record stock entries, exits, and adjustments, with movement history and low-stock rules.
- **Monitor the business:** review sales and revenue over time, payment methods, top products, and products without completed sales. Export analytics reports and completed-sale receipts as PDFs.
- **Manage a team:** configure company settings and assign owner, administrator, or operator roles to company memberships.
- **Handle account access:** register and verify an account, switch between companies, and change or recover a password.

Sale receipts are commercial records for reference; they are not fiscal documents and do not issue NF-e or NFC-e.

## Technology

| Area | Stack |
| --- | --- |
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, Hibernate |
| Frontend | React, TypeScript, Vite, React Router |
| Data and migrations | MySQL 8, Flyway |
| Notifications | Server-Sent Events (SSE), Redis Pub/Sub |
| Local services | Docker Compose, Mailpit |
| API and tests | OpenAPI/Swagger, Maven, JUnit, Testcontainers |

## Architecture and engineering

The frontend is a React single-page application organized by product area, with shared UI and a typed API client. The backend follows a layered Spring structure: controllers expose REST contracts, services enforce business rules, and repositories manage persistence. Flyway migrations version database changes; the application validates the schema at startup.

```mermaid
flowchart LR
    Browser[Browser · React and TypeScript] -->|REST · JWT| API[Spring Boot API]
    API --> DB[(MySQL · Flyway migrations)]
    API <-->|Notification relay| Redis[(Redis Pub/Sub)]
    API -->|Authenticated SSE| Browser
    API --> Mail[Mailpit locally · SMTP in deployment]
```

Security and business rules are enforced by the API:

- The authenticated context identifies the user, active company, and company membership. Roles belong to the membership, and access is checked on the server.
- Operational records and their relationships are scoped to the active company; cross-company references are rejected.
- A completed sale and its `SALE` stock movement are applied together. Pending sales do not reserve stock, and operations that would make stock negative are rejected.
- Password reset and email verification use expiring, single-use tokens stored as hashes. Refresh-token revocation invalidates existing sessions after a password change.
- Stock notifications are persisted per recipient. Authenticated SSE delivers live updates; Redis Pub/Sub relays them between backend instances.
- Integration tests use Testcontainers with MySQL, so they exercise database behavior against the same database family used locally.

## Run locally

### Requirements

- Docker Desktop with Docker Compose
- Java 21 and Maven for running backend commands outside Docker
- Node.js and npm for the frontend development server

### 1. Configure the environment

Create a `.env` file in the repository root:

```env
DB_PASSWORD=choose_a_local_password
JWT_SECRET=use_a_long_random_secret
JWT_EXPIRATION=3600000
JWT_REFRESH_EXPIRATION=604800000
```

These values are for local development. Keep `.env` out of version control. Mailpit is configured by default for local email; production deployments need an SMTP provider and an HTTPS `APP_FRONTEND_URL`.

### 2. Start the API and local services

From the repository root:

```bash
docker compose up --build
```

Compose starts the API, MySQL, Redis, and Mailpit. Flyway applies database migrations when the API starts.

### 3. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the application at `http://localhost:3000`. Register at `/register`; the verification email can be opened in Mailpit.

| Service | Local URL |
| --- | --- |
| Web application | `http://localhost:3000` |
| API and Swagger UI | `http://localhost:8080/swagger-ui.html` |
| OpenAPI document | `http://localhost:8080/api-docs` |
| Mailpit inbox | `http://localhost:8025` |

## Development commands

Build the frontend:

```bash
cd frontend
npm run build
```

Run the backend test suite from the repository root (Docker must be running for Testcontainers):

```bash
mvn -f backend/pom.xml test
```

## Project layout

```text
backend/    Spring Boot API, database migrations, and integration tests
frontend/   React application and shared UI
docs/       Product, architecture, and project documentation
```
