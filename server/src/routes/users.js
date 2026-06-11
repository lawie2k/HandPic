import { Router } from "express";
import bcrypt from "bcryptjs";
import db from "../db.js";

const router = Router();

const MIN_PASSWORD_LENGTH = 6;

function validateCredentials(username, password) {
  if (!username || typeof username !== "string" || !username.trim()) {
    return "username is required";
  }
  if (!password || typeof password !== "string" || !password.trim()) {
    return "password is required";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return null;
}

// Register a new user (username and password are required).
router.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    const validationError = validateCredentials(username, password);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const normalizedUsername = username.trim();
    const [existing] = await db.execute("SELECT user_id FROM users WHERE username = ?", [
      normalizedUsername,
    ]);
    if (existing.length > 0) {
      return res.status(409).json({ error: "username already exists" });
    }

    const hashedPassword = bcrypt.hashSync(String(password), 10);
    const [insertResult] = await db.execute("INSERT INTO users (username, password) VALUES (?, ?)", [
      normalizedUsername,
      hashedPassword,
    ]);

    const [users] = await db.execute(
      "SELECT user_id, username FROM users WHERE user_id = ?",
      [insertResult.insertId],
    );

    res.status(201).json({ user: users[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

// Login and create a new Session row for this user.
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    const validationError = validateCredentials(username, password);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const [rows] = await db.execute("SELECT * FROM users WHERE username = ?", [username.trim()]);
    const user = rows[0];
    if (!user || !bcrypt.compareSync(String(password), user.password)) {
      return res.status(401).json({ error: "invalid username or password" });
    }

    const [sessionResult] = await db.execute("INSERT INTO sessions (user_id) VALUES (?)", [
      user.user_id,
    ]);
    const [sessions] = await db.execute(
      "SELECT session_id, user_id, date_created FROM sessions WHERE session_id = ?",
      [sessionResult.insertId],
    );

    res.json({
      user: { user_id: user.user_id, username: user.username },
      session: sessions[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.get("/:userId", async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const [users] = await db.execute(
      "SELECT user_id, username FROM users WHERE user_id = ?",
      [userId],
    );

    if (users.length === 0) {
      return res.status(404).json({ error: "user not found" });
    }

    res.json({ user: users[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

export default router;
