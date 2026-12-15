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
