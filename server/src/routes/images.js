import { Router } from "express";
import db from "../db.js";

const router = Router();

// List captured images for a user (One User -> Many CapturedImage).
router.get("/", async (req, res) => {
  try {
    const userId = Number(req.query.user_id);
    if (!userId) {
      return res.status(400).json({ error: "user_id query parameter is required" });
    }

    const [images] = await db.execute(
      `SELECT image_id, user_id, timestamp,
              CONCAT(LEFT(image_data, 80), '...') AS image_data_preview
       FROM captured_images
       WHERE user_id = ?
       ORDER BY timestamp DESC`,
      [userId],
    );

    res.json({ images });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.get("/:imageId", async (req, res) => {
  try {
    const imageId = Number(req.params.imageId);
    const [images] = await db.execute(
      "SELECT image_id, user_id, image_data, timestamp FROM captured_images WHERE image_id = ?",
      [imageId],
    );

    if (images.length === 0) {
      return res.status(404).json({ error: "image not found" });
    }

    res.json({ image: images[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

// Save a new captured image (base64 PNG data URL in image_data).
router.post("/", async (req, res) => {
  try {
    const { user_id, image_data } = req.body ?? {};
    const userId = Number(user_id);

    if (!userId || !image_data || typeof image_data !== "string") {
      return res.status(400).json({ error: "user_id and image_data are required" });
    }

    const [users] = await db.execute("SELECT user_id FROM users WHERE user_id = ?", [userId]);
    if (users.length === 0) {
      return res.status(404).json({ error: "user not found" });
    }

    const [result] = await db.execute(
      "INSERT INTO captured_images (user_id, image_data) VALUES (?, ?)",
      [userId, image_data],
    );

    const [images] = await db.execute(
      "SELECT image_id, user_id, timestamp FROM captured_images WHERE image_id = ?",
      [result.insertId],
    );

    res.status(201).json({ image: images[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.delete("/:imageId", async (req, res) => {
  try {
    const imageId = Number(req.params.imageId);
    const [result] = await db.execute("DELETE FROM captured_images WHERE image_id = ?", [
      imageId,
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "image not found" });
    }

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

export default router;
