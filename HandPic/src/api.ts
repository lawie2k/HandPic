const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

export type AuthUser = {
  user_id: number;
  username: string;
};

export type AuthSession = {
  session_id: number;
  user_id: number;
  date_created: string;
};

type ApiError = { error?: string };

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) },
    ...options,
  });

  const data = (await response.json().catch(() => ({}))) as T & ApiError;
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }
  return data;
}

export async function registerUser(username: string, password: string) {
  return request<{ user: AuthUser }>("/users/register", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function loginUser(username: string, password: string) {
  return request<{ user: AuthUser; session: AuthSession }>("/users/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function saveCapturedImage(userId: number, imageData: string) {
  return request<{ image: { image_id: number; user_id: number; timestamp: string } }>("/images", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, image_data: imageData }),
  });
}

export async function getUserImages(userId: number) {
  return request<{
    images: Array<{
      image_id: number;
      user_id: number;
      timestamp: string;
      image_data_preview: string;
    }>;
  }>(`/images?user_id=${userId}`);
}

export async function getImage(imageId: number) {
  return request<{
    image: { image_id: number; user_id: number; image_data: string; timestamp: string };
  }>(`/images/${imageId}`);
}

export async function deleteImage(imageId: number) {
  return request<void>(`/images/${imageId}`, { method: "DELETE" });
}

export async function checkApiHealth() {
  return request<{ ok: boolean }>("/health");
}

const AUTH_STORAGE_KEY = "handpic_auth";

export function loadStoredAuth(): { user: AuthUser; session: AuthSession } | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { user: AuthUser; session: AuthSession };
  } catch {
    return null;
  }
}

export function storeAuth(user: AuthUser, session: AuthSession) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user, session }));
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

/**
 * Download an image from a URL (e.g. Supabase Storage public URL).
 * Works for both data URLs and remote URLs.
 */
export async function downloadImageFromUrl(url: string, filename: string) {
  // Data URLs can be downloaded directly
  if (url.startsWith("data:")) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    return;
  }
  // Remote URLs need to be fetched as a blob first
  const response = await fetch(url);
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(blobUrl);
}
