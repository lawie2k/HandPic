import { Router } from "express";
import bcrypt from "bcryptjs";
import supabase from "../db.js";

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

    // Check if username already exists
    const { data: existing } = await supabase
      .from("users")
      .select("user_id")
      .eq("username", normalizedUsername)
      .maybeSingle();

    if (existing) {
      return res.status(409).json({ error: "username already exists" });
    }

    const hashedPassword = bcrypt.hashSync(String(password), 10);

    const { data: newUser, error } = await supabase
      .from("users")
      .insert({ username: normalizedUsername, password: hashedPassword })
      .select("user_id, username")
      .single();

    if (error) throw error;

    res.status(201).json({ user: newUser });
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

    const { data: user, error: userError } = await supabase
      .from("users")
      .select("*")
      .eq("username", username.trim())
      .maybeSingle();

    if (userError) throw userError;

    if (!user || !bcrypt.compareSync(String(password), user.password)) {
      return res.status(401).json({ error: "invalid username or password" });
    }

    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .insert({ user_id: user.user_id })
      .select("session_id, user_id, date_created")
      .single();

    if (sessionError) throw sessionError;

    res.json({
      user: { user_id: user.user_id, username: user.username },
      session,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.get("/:userId", async (req, res) => {
  try {
    const userId = Number(req.params.userId);

    const { data: user, error } = await supabase
      .from("users")
      .select("user_id, username")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;

    if (!user) {
      return res.status(404).json({ error: "user not found" });
    }

    res.json({ user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

export default router;
