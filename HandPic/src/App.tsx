import { useEffect, useRef, useState } from "react";
import Webcam from "react-webcam";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import {
  clearStoredAuth,
  loadStoredAuth,
  loginUser,
  registerUser,
  saveCapturedImage,
  getUserImages,
  getImage,
  deleteImage,
  storeAuth,
  downloadImageFromUrl,
  type AuthSession,
  type AuthUser,
} from "./api";

type Point = { x: number; y: number };
type HandTips = { thumbTip: Point; indexTip: Point };
type FrameShape = { points: Point[] };
type SavedImage = { image_id: number; image_data: string; timestamp: string };

const OUTER_STABLE_FRAMES = 12;
const OUTER_COUNTDOWN_SECONDS = 3;
const INNER_COUNTDOWN_SECONDS = 3;
const INNER_FIT_SCALE = 0.86;

const getHandTips = (landmarks: Point[]): HandTips | null => {
  if (!landmarks[4] || !landmarks[8]) return null;
  return { thumbTip: landmarks[4], indexTip: landmarks[8] };
};

const orderPointsClockwise = (points: Point[]) => {
  const center = points.reduce(
    (acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }),
    { x: 0, y: 0 },
  );
  return [...points].sort(
    (a, b) =>
      Math.atan2(a.y - center.y, a.x - center.x) -
      Math.atan2(b.y - center.y, b.x - center.x),
  );
};

const getFrameShape = (tipsList: HandTips[]): FrameShape | null => {
  if (tipsList.length < 2) return null;
  return {
    points: orderPointsClockwise([
      tipsList[0].indexTip,
      tipsList[1].indexTip,
      tipsList[1].thumbTip,
      tipsList[0].thumbTip,
    ]),
  };
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Pinch gesture detector: thumb and index fingertips are close together (pinching).
const isPinchGesture = (tipsList: HandTips[]) => {
  const THRESH = 0.06; // normalized distance threshold in [0..1]
  return tipsList.some(({ thumbTip, indexTip }) => distance(thumbTip, indexTip) < THRESH);
};

// Ray-casting point-in-polygon for normalized coordinates
const isPointInPolygon = (p: Point, polygon: Point[]) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersects =
      (yi > p.y) !== (yj > p.y) &&
      p.x < ((xj - xi) * (p.y - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
};

const areTipsInsideShape = (tips: HandTips, shape: FrameShape) => {
  const poly = shape.points;
  return isPointInPolygon(tips.thumbTip, poly) && isPointInPolygon(tips.indexTip, poly);
};

// Captures the entire current webcam frame to a PNG data URL.
const captureWholeFrame = (video: HTMLVideoElement) => {
  const c = document.createElement("canvas");
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
};

// Draws camera video in "contain" mode to avoid extra zoom/crop.
const drawVideoContain = (
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  targetWidth: number,
  targetHeight: number,
  fitScale = 1,
) => {
  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;
  if (!srcWidth || !srcHeight) return;

  const scale = Math.min(targetWidth / srcWidth, targetHeight / srcHeight);
  const drawWidth = srcWidth * scale * fitScale;
  const drawHeight = srcHeight * scale * fitScale;
  const dx = (targetWidth - drawWidth) / 2;
  const dy = (targetHeight - drawHeight) / 2;
  ctx.drawImage(video, dx, dy, drawWidth, drawHeight);
};

const applyInnerCaptureToShape = (
  outerImage: HTMLImageElement,
  video: HTMLVideoElement,
  shape: FrameShape,
) => {
  const c = document.createElement("canvas");
  c.width = outerImage.width;
  c.height = outerImage.height;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(outerImage, 0, 0, c.width, c.height);
  const pxPoints = shape.points.map((p) => ({ x: p.x * c.width, y: p.y * c.height }));

  ctx.save();
  ctx.beginPath();
  pxPoints.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  drawVideoContain(ctx, video, c.width, c.height, INNER_FIT_SCALE);
  ctx.restore();

  return c.toDataURL("image/png");
};

// Builds the final export image (with optional frame border) as a PNG data URL.
const renderImageWithFrameDataUrl = (imageSrc: string, shape: FrameShape | null) =>
  new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not create canvas context"));
        return;
      }

      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

      if (shape) {
        const points = shape.points.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height }));
        ctx.beginPath();
        points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.strokeStyle = "#fb7185";
        ctx.lineWidth = 5;
        ctx.stroke();
      }

      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => reject(new Error("Failed to load image"));
    image.src = imageSrc;
  });

const downloadImageDataUrl = (dataUrl: string, filename: string) => {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.click();
};

const drawOverlay = (
  canvas: HTMLCanvasElement,
  tips: HandTips[],
  shape: FrameShape | null,
  livePreviewVideo: HTMLVideoElement | null = null,
) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  tips.forEach((tip) => {
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(tip.thumbTip.x * canvas.width, tip.thumbTip.y * canvas.height, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(tip.indexTip.x * canvas.width, tip.indexTip.y * canvas.height, 10, 0, Math.PI * 2);
    ctx.fill();
  });

  if (!shape) return;
  const points = shape.points.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height }));

  if (livePreviewVideo) {
    ctx.save();
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.clip();
    drawVideoContain(ctx, livePreviewVideo, canvas.width, canvas.height, INNER_FIT_SCALE);
    ctx.restore();
  }

  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = "#fb7185";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = livePreviewVideo ? "rgba(251, 113, 133, 0.04)" : "rgba(251, 113, 133, 0.12)";
  ctx.fill();
};

const Camera = () => {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const stableFrameCountRef = useRef(0);
  const countdownStartRef = useRef<number | null>(null);
  const lockedFrameShapeRef = useRef<FrameShape | null>(null);
  const outerImageRef = useRef<HTMLImageElement | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [status, setStatus] = useState("Loading hand tracker...");
  const [outerCapturedSrc, setOuterCapturedSrc] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [insideCountdown, setInsideCountdown] = useState<number | null>(null);
  const [isInnerCaptured, setIsInnerCaptured] = useState(false);
  const [viewportAspectRatio, setViewportAspectRatio] = useState(
    window.innerWidth / Math.max(window.innerHeight, 1),
  );
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [isLoginPanelOpen, setIsLoginPanelOpen] = useState(false);

  // Saved images gallery state
  const [savedImages, setSavedImages] = useState<SavedImage[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [selectedImage, setSelectedImage] = useState<SavedImage | null>(null);
  const [deletingIds, setDeletingIds] = useState<number[]>([]);

  const videoConstraints = {
    facingMode: "user" as const,
    aspectRatio: viewportAspectRatio,
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  };

  // Restore saved login from localStorage on first load.
  useEffect(() => {
    const stored = loadStoredAuth();
    if (!stored) return;
    setAuthUser(stored.user);
    setAuthSession(stored.session);
    setUsernameInput(stored.user.username);
  }, []);

  // Keep a decoded image copy of the outer capture for fast inner compositing.
  useEffect(() => {
    if (!outerCapturedSrc) {
      outerImageRef.current = null;
      return;
    }
    const img = new Image();
    img.src = outerCapturedSrc;
    img.onload = () => {
      outerImageRef.current = img;
    };
  }, [outerCapturedSrc]);

  // Refresh gallery when user changes
  useEffect(() => {
    if (!authUser) {
      setSavedImages([]);
      return;
    }
    // Lazy load gallery
    void (async () => {
      setSavedLoading(true);
      setSavedError("");
      try {
        const { images } = await getUserImages(authUser.user_id);
        const full = await Promise.all(
          images.map(async (m) => {
            const { image } = await getImage(m.image_id);
            return {
              image_id: image.image_id,
              image_data: image.image_data,
              timestamp: image.timestamp,
            } as SavedImage;
          }),
        );
        setSavedImages(full);
      } catch (e) {
        setSavedError(e instanceof Error ? e.message : "Failed to load images");
      } finally {
        setSavedLoading(false);
      }
    })();
  }, [authUser]);

  // Keep webcam aspect ratio synced to viewport so full-screen view feels natural.
  useEffect(() => {
    const handleResize = () => {
      setViewportAspectRatio(window.innerWidth / Math.max(window.innerHeight, 1));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Close image preview with Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedImage(null);
    };
    if (selectedImage) window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedImage]);

  // Boot the MediaPipe hand detector once when the component mounts.
  useEffect(() => {
    let isMounted = true;
    const createHandLandmarker = async () => {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
      );
      const handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        },
        runningMode: "VIDEO",
        numHands: 2,
      });
      if (!isMounted) {
        handLandmarker.close();
        return;
      }
      handLandmarkerRef.current = handLandmarker;
      setIsReady(true);
      setStatus("Show both hands to form shape");
    };
    void createHandLandmarker();

    return () => {
      isMounted = false;
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
      handLandmarkerRef.current?.close();
      handLandmarkerRef.current = null;
    };
  }, []);

  // Capture the outer/base image and lock the detected shape for inner capture.
  const captureOuterImage = (video: HTMLVideoElement, frameShape: FrameShape) => {
    const captured = captureWholeFrame(video);
    if (!captured) return;
    lockedFrameShapeRef.current = frameShape;
    setOuterCapturedSrc(captured);
    setIsInnerCaptured(false);
    setStatus("📸 Pinch your thumb & pointer finger together inside the frame to capture!");
  };

  // Capture the live camera and place it inside the locked polygon shape.
  const captureInnerImage = async (video: HTMLVideoElement) => {
    const outerImage = outerImageRef.current;
    const shape = lockedFrameShapeRef.current;
    if (!outerImage || !shape) return;
    const composite = applyInnerCaptureToShape(outerImage, video, shape);
    if (!composite) return;

    // Freeze the UI with the composited image
    setOuterCapturedSrc(composite);
    setIsInnerCaptured(true);
    setStatus("Inner photo captured and frozen.");

    // Auto-save to backend (with frame outline) if signed in
    try {
      const finalDataUrl = await renderImageWithFrameDataUrl(
        composite,
        lockedFrameShapeRef.current,
      );
      if (authUser) {
        const { image } = await saveCapturedImage(authUser.user_id, finalDataUrl);
        setSavedImages((prev) => [
          { image_id: image.image_id, image_data: finalDataUrl, timestamp: image.timestamp },
          ...prev,
        ]);
        setAuthMessage("Auto-saved photo to database.");
      } else {
        setAuthMessage("Captured (not saved). Sign in to auto-save to database.");
      }
    } catch (e) {
      setAuthMessage(e instanceof Error ? `Auto-save failed: ${e.message}` : "Auto-save failed");
    }
  };

  // Main detection loop: reads hand landmarks, controls countdown, and draws overlays.
  useEffect(() => {
    if (!isReady) return;

    const predict = () => {
      const video = webcamRef.current?.video;
      const canvas = canvasRef.current;
      const handLandmarker = handLandmarkerRef.current;
      if (!video || !canvas || !handLandmarker) {
        animationFrameRef.current = requestAnimationFrame(predict);
        return;
      }
      if (video.readyState < 2) {
        animationFrameRef.current = requestAnimationFrame(predict);
        return;
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      let allTips: HandTips[] = [];
      let frameShape: FrameShape | null = null;

      // Always detect hands to enable gesture-triggered inner capture
      const result = handLandmarker.detectForVideo(video, performance.now());
      allTips = result.landmarks
        .map((landmarks) => getHandTips(landmarks as Point[]))
        .filter((tips): tips is HandTips => tips !== null);

      // Only compute a new frame shape before the outer capture is taken
      if (!outerCapturedSrc) {
        frameShape = getFrameShape(allTips);
      }

      if (!outerCapturedSrc) {
        if (frameShape) {
          stableFrameCountRef.current += 1;
          if (stableFrameCountRef.current < OUTER_STABLE_FRAMES) {
            countdownStartRef.current = null;
            setCountdown(null);
            setStatus("Hold still...");
          } else {
            if (countdownStartRef.current === null) countdownStartRef.current = performance.now();
            const remaining = Math.ceil(
              OUTER_COUNTDOWN_SECONDS - (performance.now() - countdownStartRef.current) / 1000,
            );
            if (remaining > 0) {
              setCountdown(remaining);
              setStatus(`Capturing in ${remaining}...`);
            } else {
              setCountdown(null);
              captureOuterImage(video, frameShape);
            }
          }
        } else {
          stableFrameCountRef.current = 0;
          countdownStartRef.current = null;
          setCountdown(null);
          if (allTips.length < 2) setStatus("Show both hands to form shape");
          else setStatus("Make the shape with your hands");
        }
      } else {
        setCountdown(null);
        if (isInnerCaptured) {
          setStatus("Inner capture frozen. Download or reset.");
        } else {
          const shapeLocked = lockedFrameShapeRef.current;
          const tipsForInner = shapeLocked ? allTips.filter((t) => areTipsInsideShape(t, shapeLocked)) : [];
          if (insideCountdown === null && isPinchGesture(tipsForInner)) {
            setInsideCountdown(INNER_COUNTDOWN_SECONDS);
            setStatus(`✌️ Pinch detected! Capturing in ${INNER_COUNTDOWN_SECONDS}...`);
          } else if (insideCountdown !== null) {
            setStatus(`📷 Capturing in ${insideCountdown}...`);
          } else {
            setStatus("👌 Pinch your thumb & pointer finger together inside the frame");
          }
        }
      }

      const activeShape = outerCapturedSrc ? lockedFrameShapeRef.current : frameShape;
      const livePreviewVideo = outerCapturedSrc && !isInnerCaptured ? video : null;
      const overlayTips =
        outerCapturedSrc && activeShape
          ? allTips.filter((t) => areTipsInsideShape(t, activeShape))
          : allTips;
      drawOverlay(canvas, overlayTips, activeShape, livePreviewVideo);
      animationFrameRef.current = requestAnimationFrame(predict);
    };

    animationFrameRef.current = requestAnimationFrame(predict);
    return () => {
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [insideCountdown, isInnerCaptured, isReady, outerCapturedSrc]);

  const captureInsideNow = async () => {
    const video = webcamRef.current?.video;
    if (!video) return;
    await captureInnerImage(video);
  };

  useEffect(() => {
    if (insideCountdown === null) return;
    if (insideCountdown > 0) {
      const timer = window.setTimeout(() => {
        setInsideCountdown((current) => (current === null ? null : current - 1));
      }, 1000);
      return () => window.clearTimeout(timer);
    }
    captureInsideNow();
    setInsideCountdown(null);
  }, [insideCountdown]);

  // Gesture-based inner capture; no manual button handler required.

  const validateAuthForm = () => {
    if (!usernameInput.trim()) return "Username is required";
    if (!passwordInput.trim()) return "Password is required";
    if (passwordInput.length < 6) return "Password must be at least 6 characters";
    return null;
  };

  const handleRegister = async () => {
    const formError = validateAuthForm();
    if (formError) {
      setAuthMessage(formError);
      return;
    }
    try {
      const { user } = await registerUser(usernameInput, passwordInput);
      const login = await loginUser(usernameInput, passwordInput);
      setAuthUser(login.user);
      setAuthSession(login.session);
      storeAuth(login.user, login.session);
      setAuthMessage(`Registered and signed in as ${user.username}`);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Register failed");
    }
  };

  const handleLogin = async () => {
    const formError = validateAuthForm();
    if (formError) {
      setAuthMessage(formError);
      return;
    }
    try {
      const login = await loginUser(usernameInput, passwordInput);
      setAuthUser(login.user);
      setAuthSession(login.session);
      storeAuth(login.user, login.session);
      setAuthMessage(`Signed in as ${login.user.username}`);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Login failed");
    }
  };

  const handleLogout = () => {
    clearStoredAuth();
    setAuthUser(null);
    setAuthSession(null);
    setAuthMessage("Signed out");
  };

  const refreshSavedImages = async () => {
    if (!authUser) return;
    setSavedLoading(true);
    setSavedError("");
    try {
      const { images } = await getUserImages(authUser.user_id);
      const full = await Promise.all(
        images.map(async (m) => {
          const { image } = await getImage(m.image_id);
          return {
            image_id: image.image_id,
            image_data: image.image_data,
            timestamp: image.timestamp,
          } as SavedImage;
        }),
      );
      setSavedImages(full);
    } catch (e) {
      setSavedError(e instanceof Error ? e.message : "Failed to load images");
    } finally {
      setSavedLoading(false);
    }
  };

  const handleDeleteImage = async (imageId: number) => {
    if (!window.confirm("Delete this photo? This cannot be undone.")) return;
    setDeletingIds((prev) => [...prev, imageId]);
    try {
      await deleteImage(imageId);
      setSavedImages((prev) => prev.filter((img) => img.image_id !== imageId));
      setSelectedImage((curr) => (curr && curr.image_id === imageId ? null : curr));
      setAuthMessage("Deleted photo.");
    } catch (e) {
      setAuthMessage(e instanceof Error ? `Delete failed: ${e.message}` : "Delete failed");
    } finally {
      setDeletingIds((prev) => prev.filter((id) => id !== imageId));
    }
  };

  const handleDownload = async () => {
    if (!outerCapturedSrc) return;
    try {
      const dataUrl = await renderImageWithFrameDataUrl(
        outerCapturedSrc,
        lockedFrameShapeRef.current,
      );
      downloadImageDataUrl(dataUrl, `gesture-shot-${Date.now()}.png`);
      setAuthMessage("Downloaded.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Download failed");
    }
  };

  // Clears all capture state so user can start a new full flow.
  const handleReset = () => {
    stableFrameCountRef.current = 0;
    countdownStartRef.current = null;
    setCountdown(null);
    setInsideCountdown(null);
    setIsInnerCaptured(false);
    lockedFrameShapeRef.current = null;
    setOuterCapturedSrc(null);
    setStatus("Show both hands to form shape");
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <Webcam
        ref={webcamRef}
        audio={false}
        mirrored
        screenshotFormat="image/png"
        videoConstraints={videoConstraints}
        className="h-full w-full object-cover"
      />

      {outerCapturedSrc ? (
        <img
          src={outerCapturedSrc}
          alt="Captured full frame"
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />
      ) : null}

      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
      />

      <div className="absolute left-4 top-4 rounded-xl bg-black/60 px-4 py-2 text-sm font-medium text-white backdrop-blur">
        {status}
      </div>

      {/* Collapsible account panel for backend login + image persistence */}
      <div className="absolute right-4 top-4 w-64 rounded-xl bg-black/70 text-xs text-white backdrop-blur">
        <button
          type="button"
          onClick={() => setIsLoginPanelOpen((open) => !open)}
          className="flex w-full items-center justify-between px-3 py-2 font-semibold"
        >
          <span>Account{authUser ? ` · ${authUser.username}` : ""}</span>
          <span className="text-white/70">{isLoginPanelOpen ? "▲" : "▼"}</span>
        </button>

        {isLoginPanelOpen ? (
          <div className="border-t border-white/10 px-3 pb-3 pt-2">
            {authUser ? (
              <p className="mb-2 text-white/85">
                Session #{authSession?.session_id ?? "-"}
              </p>
            ) : (
              <p className="mb-2 text-white/70">Sign in to save captures to the database.</p>
            )}
            <input
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="Username"
              required
              className="mb-2 w-full rounded bg-white/10 px-2 py-1 text-white outline-none"
            />
            <input
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Password"
              type="password"
              required
              minLength={6}
              className="mb-2 w-full rounded bg-white/10 px-2 py-1 text-white outline-none"
            />
            <div className="flex flex-wrap gap-2">
              {!authUser ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleLogin()}
                    className="rounded bg-sky-500 px-2 py-1 font-semibold"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRegister()}
                    className="rounded bg-violet-500 px-2 py-1 font-semibold"
                  >
                    Register
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded bg-white/20 px-2 py-1 font-semibold"
                >
                  Logout
                </button>
              )}
            </div>
            {authMessage ? <p className="mt-2 text-white/75">{authMessage}</p> : null}

            {authUser ? (
              <div className="mt-3 border-t border-white/10 pt-2">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold">My Photos</span>
                  <div className="flex items-center gap-2">
                    {savedLoading ? (
                      <span className="text-[11px] text-white/70">Loading...</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void refreshSavedImages()}
                      className="rounded bg-white/15 px-2 py-1 text-xs font-medium text-white"
                    >
                      Refresh
                    </button>
                  </div>
                </div>
                {savedError ? (
                  <p className="mb-2 text-xs text-rose-300">{savedError}</p>
                ) : null}
                <div className="grid max-h-40 grid-cols-3 gap-2 overflow-y-auto">
                  {savedImages.length > 0 ? (
                    savedImages.map((img) => (
                      <div key={img.image_id} className="relative group">
                        <img
                          src={img.image_data}
                          alt={`Saved ${img.image_id}`}
                          className="h-16 w-full cursor-pointer rounded object-cover"
                          onClick={() => setSelectedImage(img)}
                          title="Click to preview"
                        />
                        <button
                          type="button"
                          aria-label="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteImage(img.image_id);
                          }}
                          disabled={deletingIds.includes(img.image_id)}
                          className="absolute right-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white opacity-0 transition-opacity hover:bg-black/80 group-hover:opacity-100 disabled:opacity-60"
                          title="Delete photo"
                        >
                          {deletingIds.includes(img.image_id) ? "…" : "✕"}
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-white/60">No saved photos yet.</p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {countdown || insideCountdown ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="rounded-full bg-black/55 px-8 py-4 text-6xl font-bold text-white backdrop-blur">
            {insideCountdown ?? countdown}
          </div>
        </div>
      ) : null}

      {outerCapturedSrc ? (
        <>
          <button
            onClick={handleDownload}
            className="absolute bottom-4 left-4 rounded-lg bg-emerald-500/95 px-4 py-2 text-sm font-semibold text-white shadow-lg"
            type="button"
          >
            Download
          </button>
          <button
            onClick={handleReset}
            className="absolute bottom-4 right-4 rounded-lg bg-white/90 px-4 py-2 text-sm font-semibold text-black shadow-lg"
            type="button"
          >
            Reset Capture
          </button>
        </>
      ) : null}

      {selectedImage ? (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setSelectedImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw] rounded-xl bg-black/60 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={selectedImage.image_data}
              alt={`Saved ${selectedImage.image_id}`}
              className="max-h-[80vh] max-w-[85vw] rounded object-contain"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  void downloadImageFromUrl(
                    selectedImage.image_data,
                    `saved-${selectedImage.image_id}.png`,
                  )
                }
                className="rounded bg-emerald-500/90 px-3 py-1 text-sm font-semibold text-white"
              >
                Download
              </button>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="rounded bg-white/85 px-3 py-1 text-sm font-semibold text-black"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default Camera;
