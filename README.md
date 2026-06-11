# Gesture Picture Web App

Hand gesture camera app with a React frontend and Node.js backend.

## Project structure

- `HandPic/` — React + Vite frontend (camera, gesture capture)
- `server/` — Node.js + Express + MySQL API

## Quick start (Docker)

```bash
cp .env.docker.example .env
docker compose up --build
```

Open **http://localhost:8080**. See [DOCKER.md](DOCKER.md) for details.

## Quick start (local)

### 1. MySQL database

Create the database and tables (one time):

```bash
mysql -u root -p < server/database/schema.sql
```

### 2. Backend

```bash
cd server
npm install
cp .env.example .env
# Edit .env with your MySQL password
npm run dev
```

Runs on `http://localhost:3001`.

### 3. Frontend

```bash
cd HandPic
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

### 4. Using the database

1. Register or log in from the **Account** panel (top right).
2. Capture your gesture photo as usual.
3. Click **Download** — the image saves locally and to the database when signed in.

See [server/README.md](server/README.md) for API details and the database schema.
