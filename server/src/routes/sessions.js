import { Router } from "express";
import db from "../db.js";

const router = Router();

// List sessions for a user (One User -> Many Sessions).
router.get("/", async (req, res) => {
  try {
    const userId = Number(req.query.user_id);
    if (!userId) {
      return res.status(400).json({ error: "user_id query parameter is required" });
    }

    const [sessions] = await db.execute(
      `SELECT session_id, user_id, date_created
       FROM sessions
       WHERE user_id = ?
       ORDER BY date_created DESC`,
      [userId],
    );

    res.json({ sessions });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.get("/:sessionId", async (req, res) => {
  try {
    const sessionId = Number(req.params.sessionId);
    const [sessions] = await db.execute(
      "SELECT session_id, user_id, date_created FROM sessions WHERE session_id = ?",
      [sessionId],
    );

    if (sessions.length === 0) {
      return res.status(404).json({ error: "session not found" });
    }

    res.json({ session: sessions[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

// Create a session manually (usually done on login).
router.post("/", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id);
    if (!userId) {
      return res.status(400).json({ error: "user_id is required" });
    }

    const [users] = await db.execute("SELECT user_id FROM users WHERE user_id = ?", [userId]);
    if (users.length === 0) {
      return res.status(404).json({ error: "user not found" });
    }

    const [result] = await db.execute("INSERT INTO sessions (user_id) VALUES (?)", [userId]);
    const [sessions] = await db.execute(
      "SELECT session_id, user_id, date_created FROM sessions WHERE session_id = ?",
      [result.insertId],
    );

    res.status(201).json({ session: sessions[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

export default router;
