import { ref, get, set, update, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getFirebaseClients } from "./firebase.js";

export const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <rect width="120" height="120" fill="#21262d"/>
      <circle cx="60" cy="46" r="22" fill="#8b949e"/>
      <path d="M22 108c4-22 20-34 38-34s34 12 38 34" fill="#8b949e"/>
    </svg>`
  );

function generateFriendCode(uid) {
  const prefix = (uid || "CUY").slice(0, 4).toUpperCase();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `CUY-${prefix}-${suffix}`;
}

function requireDb() {
  const { db } = getFirebaseClients();
  if (!db) {
    throw new Error("Firebase Realtime Database no está inicializada. Revisa firebaseConfig.");
  }
  return db;
}

export async function ensureUserProfile(firebaseUser, preferredName = "") {
  if (!firebaseUser?.uid) {
    throw new Error("No hay un usuario autenticado válido para crear el perfil.");
  }

  const db = requireDb();
  const publicRef = ref(db, `users/${firebaseUser.uid}/public`);
  const privateRef = ref(db, `users/${firebaseUser.uid}/private`);

  const [pubSnap, privSnap] = await Promise.all([get(publicRef), get(privateRef)]);

  let publicData = pubSnap.val();
  let privateData = privSnap.val();

  if (!publicData) {
    const fallbackName =
      String(preferredName || "").trim() ||
      (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Estudiante");

    publicData = {
      displayName: fallbackName,
      friendCode: generateFriendCode(firebaseUser.uid),
      avatarUrl: DEFAULT_AVATAR,
      theme: {
        themeId: "crema-cuy",
        bgMode: "theme",
        customCanvas: "",
        gradientStart: "#0b1020",
        gradientEnd: "#132a4a",
        gradientAngle: 135
      },
      stats: {
        completedTasks: 0,
        totalTasks: 0,
        globalPercent: 0
      }
    };
    await set(publicRef, publicData);
  }

  if (!privateData) {
    privateData = {
      email: firebaseUser.email || "",
      role: "student",
      createdAt: Date.now()
    };
    await set(privateRef, privateData);
  }

  return { publicData, privateData };
}

export function subscribeUserProfile(uid, callback) {
  const { db } = getFirebaseClients();
  if (!db || !uid) return () => {};

  const userRef = ref(db, `users/${uid}`);
  return onValue(
    userRef,
    (snap) => {
      const val = snap.val() || {};
      callback({
        publicData: val.public || null,
        privateData: val.private || null
      });
    },
    (error) => {
      console.error("[Proyecto Cuy] Error en listener de perfil:", error);
    }
  );
}

export async function updatePublicProfile(uid, updates) {
  const db = requireDb();
  const publicRef = ref(db, `users/${uid}/public`);
  return update(publicRef, updates);
}

export function compressImageToDataUrl(file, maxSize = 160, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Selecciona un archivo de imagen válido."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Archivo de imagen dañado."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext("2d");

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSize, maxSize);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);

        if (dataUrl.length > 80000) {
          resolve(canvas.toDataURL("image/jpeg", 0.5));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export const STUDENT_THEMES = [
  {
    id: "crema-cuy",
    label: "Crema Cuy (Clásico)",
    canvas: "#f7f4ee",
    surface: "#ffffff",
    elevated: "#fdfaf5",
    tint: "#eef5ff",
    border: "#e3dcd0",
    primary: "#2563eb",
    secondary: "#0d9488"
  },
  {
    id: "menta-estudio",
    label: "Menta & Brisa",
    canvas: "#effaf6",
    surface: "#ffffff",
    elevated: "#f7fcfa",
    tint: "#e6f7f2",
    border: "#cfe7df",
    primary: "#0f766e",
    secondary: "#0284c7"
  },
  {
    id: "lavanda-calma",
    label: "Lavanda Calma",
    canvas: "#f5f3ff",
    surface: "#ffffff",
    elevated: "#faf9ff",
    tint: "#ede9fe",
    border: "#ddd6fe",
    primary: "#6d28d9",
    secondary: "#0d9488"
  },
  {
    id: "durazno-solar",
    label: "Durazno Solar",
    canvas: "#fff7ed",
    surface: "#ffffff",
    elevated: "#fffbf5",
    tint: "#ffedd5",
    border: "#fed7aa",
    primary: "#ea580c",
    secondary: "#2563eb"
  },
  {
    id: "cielo-nube",
    label: "Cielo Nube",
    canvas: "#f0f9ff",
    surface: "#ffffff",
    elevated: "#f8fcff",
    tint: "#e0f2fe",
    border: "#bae6fd",
    primary: "#0369a1",
    secondary: "#16a34a"
  }
];

function isValidHex(hex) {
  return typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

function mixHex(hex, targetHex, ratio) {
  const clean = isValidHex(hex) ? hex.trim() : "#f7f4ee";
  const a = parseInt(clean.slice(1), 16);
  const b = parseInt(targetHex.slice(1), 16);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const rr = Math.round(ar + (br - ar) * ratio);
  const rg = Math.round(ag + (bg - ag) * ratio);
  const rb = Math.round(ab + (bb - ab) * ratio);
  return `#${((1 << 24) + (rr << 16) + (rg << 8) + rb).toString(16).slice(1)}`;
}

function relativeLuminance(hex) {
  const clean = isValidHex(hex) ? hex.trim() : "#f7f4ee";
  const n = parseInt(clean.slice(1), 16);
  const chan = [ (n >> 16) & 255, (n >> 8) & 255, n & 255 ].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function bestTextColor(bgHex) {
  return relativeLuminance(bgHex) > 0.34 ? "#17202a" : "#f3f6fa";
}

function bestSecondaryTextColor(bgHex) {
  return relativeLuminance(bgHex) > 0.34 ? "#4b5563" : "#b8c4d4";
}

function bestMutedTextColor(bgHex) {
  return relativeLuminance(bgHex) > 0.34 ? "#6b7280" : "#93a1b5";
}

export function applyStudentTheme(themeConfig = null) {
  const root = document.documentElement;
  if (!root) return;

  const themeId = themeConfig?.themeId || "crema-cuy";
  const preset = STUDENT_THEMES.find((t) => t.id === themeId) || STUDENT_THEMES[0];
  const customHex = isValidHex(themeConfig?.customCanvas) ? themeConfig.customCanvas.trim() : "";
  const gradStart = isValidHex(themeConfig?.gradientStart) ? themeConfig.gradientStart.trim() : "#0b1020";
  const gradEnd = isValidHex(themeConfig?.gradientEnd) ? themeConfig.gradientEnd.trim() : "#132a4a";
  const angle = Number.isFinite(Number(themeConfig?.gradientAngle))
    ? Math.max(0, Math.min(360, Number(themeConfig.gradientAngle)))
    : 135;

  const rawMode = themeConfig?.bgMode;
  const mode =
    rawMode === "gradient" || rawMode === "solid" || rawMode === "theme"
      ? rawMode
      : customHex
      ? "solid"
      : "theme";

  let canvasHex = preset.canvas;
  let backdropCss = preset.canvas;
  let surfaceHex = preset.surface;
  let elevatedHex = preset.elevated;
  let tintHex = preset.tint;
  let borderHex = preset.border;
  let primaryHex = preset.primary;
  let secondaryHex = preset.secondary;

  if (mode === "gradient") {
    const avgLum = (relativeLuminance(gradStart) + relativeLuminance(gradEnd)) / 2;
    const isDark = avgLum < 0.32;
    const baseSample = mixHex(gradStart, gradEnd, 0.5);
    canvasHex = baseSample;
    backdropCss = `linear-gradient(${angle}deg, ${gradStart} 0%, ${gradEnd} 100%)`;
    surfaceHex = isDark
      ? mixHex(baseSample, "#0f172a", 0.55)
      : mixHex(baseSample, "#ffffff", 0.78);
    elevatedHex = isDark
      ? mixHex(surfaceHex, "#ffffff", 0.09)
      : mixHex(surfaceHex, "#ffffff", 0.45);
    tintHex = isDark
      ? mixHex(surfaceHex, "#38bdf8", 0.22)
      : mixHex(surfaceHex, "#2563eb", 0.14);
    borderHex = isDark
      ? mixHex(surfaceHex, "#ffffff", 0.22)
      : mixHex(surfaceHex, "#1f2937", 0.16);
    primaryHex = isDark ? "#60a5fa" : preset.primary;
    secondaryHex = isDark ? "#2dd4bf" : preset.secondary;
  } else if (mode === "solid" && customHex) {
    const isDark = relativeLuminance(customHex) < 0.28;
    canvasHex = customHex;
    backdropCss = customHex;
    surfaceHex = isDark
      ? mixHex(customHex, "#ffffff", 0.09)
      : mixHex(customHex, "#ffffff", 0.72);
    elevatedHex = isDark
      ? mixHex(surfaceHex, "#ffffff", 0.08)
      : mixHex(surfaceHex, "#ffffff", 0.42);
    tintHex = isDark
      ? mixHex(surfaceHex, "#38bdf8", 0.2)
      : mixHex(surfaceHex, "#2563eb", 0.14);
    borderHex = isDark
      ? mixHex(surfaceHex, "#ffffff", 0.22)
      : mixHex(surfaceHex, "#1f2937", 0.16);
    primaryHex = isDark ? "#60a5fa" : preset.primary;
    secondaryHex = isDark ? "#2dd4bf" : preset.secondary;
  }

  const textPrimary = bestTextColor(surfaceHex);
  const textSecondary = bestSecondaryTextColor(surfaceHex);
  const textMuted = bestMutedTextColor(elevatedHex);

  root.style.setProperty("--bg-canvas", canvasHex);
  root.style.setProperty("--bg-backdrop", backdropCss);
  root.style.setProperty("--bg-surface", surfaceHex);
  root.style.setProperty("--bg-elevated", elevatedHex);
  root.style.setProperty("--bg-tint", tintHex);
  root.style.setProperty("--border-subtle", borderHex);
  root.style.setProperty("--text-primary", textPrimary);
  root.style.setProperty("--text-secondary", textSecondary);
  root.style.setProperty("--text-muted", textMuted);
  root.style.setProperty("--accent-primary", primaryHex);
  root.style.setProperty("--accent-secondary", secondaryHex);
}
