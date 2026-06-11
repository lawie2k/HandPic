# Docker Setup

Run the full stack (MySQL + API + frontend) with Docker Compose.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose)

## Quick start

From the project root:

```bash
cp .env.docker.example .env
docker compose up --build
```

Open the app: **http://localhost:8080**

| Service  | URL                      |
|----------|--------------------------|
| Frontend | http://localhost:8080    |
| API      | http://localhost:3001    |
| MySQL    | localhost:3307 (Docker; local MySQL may use 3306) |

## Commands

```bash
# Start in background
docker compose up -d --build

# View logs
docker compose logs -f

# Stop
docker compose down

# Stop and remove database volume (fresh DB)
docker compose down -v
```

## Environment

Edit `.env` in the project root:

```
DB_PASSWORD=your_secure_password
```

This password is used for MySQL root and the API connection.

## Camera note

The browser needs permission to use your webcam. Use **localhost** or **HTTPS** when testing the camera inside Docker.

## Services

- **mysql** — MySQL 8 with `school_db` and tables from `server/database/schema.sql`
- **api** — Node.js Express backend
- **frontend** — Nginx serving the built React app; proxies `/api` to the backend
