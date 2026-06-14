import { Router } from "express";
import supabase from "../db.js";

const router = Router();

// List sessions for a user (One User -> Many Sessions).
router.get("/", async (req, res) => {
  try {
    const userId = Number(req.query.user_id);
    if (!userId) {
      return res.status(400).json({ error: "user_id query parameter is required" });
    }

    const { data: sessions, error } = await supabase
      .from("sessions")
      .select("session_id, user_id, date_created")
      .eq("user_id", userId)
      .order("date_created", { ascending: false });

    if (error) throw error;

    res.json({ sessions });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.get("/:sessionId", async (req, res) => {
  try {
    const sessionId = Number(req.params.sessionId);

    const { data: session, error } = await supabase
      .from("sessions")
      .select("session_id, user_id, date_created")
      .eq("session_id", sessionId)
      .maybeSingle();

    if (error) throw error;

    if (!session) {
      return res.status(404).json({ error: "session not found" });
    }

    res.json({ session });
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

    // Verify user exists
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (userError) throw userError;
    if (!user) {
      return res.status(404).json({ error: "user not found" });
    }

    const { data: session, error } = await supabase
      .from("sessions")
      .insert({ user_id: userId })
      .select("session_id, user_id, date_created")
      .single();

    if (error) throw error;

    res.status(201).json({ session });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

export default router;
