import "dotenv/config";
import cors from "cors";
import express from "express";
import { testConnection } from "./db.js";
import usersRouter from "./routes/users.js";
import sessionsRouter from "./routes/sessions.js";
import imagesRouter from "./routes/images.js";

const app = express();
const port = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: "25mb" }));

app.get("/", (_req, res) => {
  res.json({
    service: "handpic-api",
    endpoints: ["/api/health", "/api/users", "/api/sessions", "/api/images"],
  });
});

app.get("/api/health", async (_req, res) => {
  try {
    await testConnection();
    res.json({ ok: true, service: "handpic-api", database: "mysql" });
  } catch (error) {
    console.error(error);
    res.status(503).json({ ok: false, error: "database connection failed" });
  }
});

app.use("/api/users", usersRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api/images", imagesRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});

async function start() {
  try {
    await testConnection();
    console.log(`Using MySQL database: ${process.env.DB_NAME ?? "school_db"}`);
  } catch (error) {
    console.error("Could not connect to MySQL. Did you run database/schema.sql?");
    console.error(error.message);
    process.exit(1);
  }

  const server = app.listen(port, () => {
    console.log(`HandPic API running on http://localhost:${port}`);
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Stop the other server or change PORT in .env`);
      console.error(`Try: lsof -i :${port}   then: kill <PID>`);
    } else {
      console.error(error);
    }
    process.exit(1);
  });
}

void start();
