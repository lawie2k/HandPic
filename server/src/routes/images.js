import { Router } from "express";
import { randomUUID } from "node:crypto";
import supabase from "../db.js";

const router = Router();

const IMAGE_BUCKET = "captured-images";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Decode a base64 data URL (e.g. "data:image/png;base64,iVBOR...") into a
 * Buffer and its MIME type. Returns null if the string isn't a valid data URL.
 */
function decodeDataUrl(dataUrl) {
  const match = dataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], "base64");
  return { mimeType, buffer };
}

// List captured images for a user (One User -> Many CapturedImage).
router.get("/", async (req, res) => {
  try {
    const userId = Number(req.query.user_id);
    if (!userId) {
      return res.status(400).json({ error: "user_id query parameter is required" });
    }

    const { data: images, error } = await supabase
      .from("captured_images")
      .select("image_id, user_id, image_path, timestamp")
      .eq("user_id", userId)
      .order("timestamp", { ascending: false });

    if (error) throw error;

    // Build public URLs and keep the `image_data` field name for compatibility
    const result = images.map((img) => {
      const { data: urlData } = supabase.storage
        .from(IMAGE_BUCKET)
        .getPublicUrl(img.image_path);

      return {
        image_id: img.image_id,
        user_id: img.user_id,
        timestamp: img.timestamp,
        image_data_preview: urlData.publicUrl,
      };
    });

    res.json({ images: result });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.get("/:imageId", async (req, res) => {
  try {
    const imageId = Number(req.params.imageId);

    const { data: image, error } = await supabase
      .from("captured_images")
      .select("image_id, user_id, image_path, timestamp")
      .eq("image_id", imageId)
      .maybeSingle();

    if (error) throw error;

    if (!image) {
      return res.status(404).json({ error: "image not found" });
    }

    // Return the public URL as `image_data` for frontend compatibility
    const { data: urlData } = supabase.storage
      .from(IMAGE_BUCKET)
      .getPublicUrl(image.image_path);

    res.json({
      image: {
        image_id: image.image_id,
        user_id: image.user_id,
        image_data: urlData.publicUrl,
        timestamp: image.timestamp,
      },
    });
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

    // Decode the base64 data URL
    const decoded = decodeDataUrl(image_data);
    if (!decoded) {
      return res.status(400).json({ error: "image_data must be a valid base64 data URL" });
    }

    // Enforce 5 MB size limit
    if (decoded.buffer.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({
        error: `Image exceeds the ${MAX_IMAGE_BYTES / (1024 * 1024)} MB size limit`,
      });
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

    // Determine file extension from MIME type
    const ext = decoded.mimeType === "image/png" ? "png" : "jpg";
    const filePath = `${userId}/${randomUUID()}.${ext}`;

    // Upload to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(filePath, decoded.buffer, {
        contentType: decoded.mimeType,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    // Save the record in the database
    const { data: newImage, error: insertError } = await supabase
      .from("captured_images")
      .insert({ user_id: userId, image_path: filePath })
      .select("image_id, user_id, timestamp")
      .single();

    if (insertError) throw insertError;

    res.status(201).json({ image: newImage });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

router.delete("/:imageId", async (req, res) => {
  try {
    const imageId = Number(req.params.imageId);

    // Get the image record first so we can delete the Storage file
    const { data: image, error: fetchError } = await supabase
      .from("captured_images")
      .select("image_id, image_path")
      .eq("image_id", imageId)
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (!image) {
      return res.status(404).json({ error: "image not found" });
    }

    // Delete from Storage
    const { error: storageError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .remove([image.image_path]);

    if (storageError) {
      console.error("Storage delete failed (continuing):", storageError);
    }

    // Delete the database record
    const { error: deleteError } = await supabase
      .from("captured_images")
      .delete()
      .eq("image_id", imageId);

    if (deleteError) throw deleteError;

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "internal server error" });
  }
});

export default router;
