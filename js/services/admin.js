import {
  ref,
  get,
  update,
  remove,
  onValue
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getFirebaseClients } from "./firebase.js";

function requireDb() {
  const { db } = getFirebaseClients();
  if (!db) {
    throw new Error("Firebase Realtime Database no está disponible.");
  }
  return db;
}

export function subscribeAllUsersForAdmin(callback) {
  const { db } = getFirebaseClients();
  if (!db) return () => {};

  const usersRef = ref(db, "users");
  return onValue(
    usersRef,
    (snap) => {
      const raw = snap.val() || {};
      const list = Object.entries(raw).map(([uid, obj]) => {
        const pub = obj?.public || {};
        const priv = obj?.private || {};
        const stats = pub.stats || {};
        return {
          uid,
          displayName: pub.displayName || "Estudiante",
          friendCode: pub.friendCode || "",
          avatarUrl: pub.avatarUrl || "",
          email: priv.email || "",
          role: priv.role || "student",
          createdAt: priv.createdAt || 0,
          stats: {
            completedTasks: Number(stats.completedTasks) || 0,
            totalTasks: Number(stats.totalTasks) || 0,
            globalPercent: Number(stats.globalPercent) || 0
          }
        };
      });

      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      callback(list);
    },
    (err) => {
      console.error("[Proyecto Cuy] Error cargando usuarios para admin:", err);
      callback([]);
    }
  );
}

export async function setUserRole(targetUid, nextRole, actorUid = "") {
  if (!targetUid) throw new Error("Usuario no válido.");
  if (nextRole !== "student" && nextRole !== "admin") {
    throw new Error("Rol no permitido.");
  }
  if (actorUid && targetUid === actorUid && nextRole !== "admin") {
    throw new Error("No puedes quitarte tu propio rol admin desde aquí.");
  }

  const db = requireDb();
  await update(ref(db, `users/${targetUid}/private`), {
    role: nextRole
  });
}

export async function resetUserStats(targetUid) {
  if (!targetUid) throw new Error("Usuario no válido.");
  const db = requireDb();
  await update(ref(db, `users/${targetUid}/public/stats`), {
    completedTasks: 0,
    totalTasks: 0,
    globalPercent: 0
  });
}

export async function deleteUserStudyData(targetUid) {
  if (!targetUid) throw new Error("Usuario no válido.");
  const db = requireDb();
  await Promise.all([
    remove(ref(db, `subjects/${targetUid}`)),
    remove(ref(db, `tasks/${targetUid}`)),
    update(ref(db, `users/${targetUid}/public/stats`), {
      completedTasks: 0,
      totalTasks: 0,
      globalPercent: 0
    })
  ]);
}

export async function deleteUserAccountRecords(targetUid, actorUid = "") {
  if (!targetUid) throw new Error("Usuario no válido.");
  if (actorUid && targetUid === actorUid) {
    throw new Error("No puedes eliminar tu propia cuenta activa desde el panel.");
  }

  const db = requireDb();
  const friendsSnap = await get(ref(db, `friends/${targetUid}`));
  const friendUids = Object.keys(friendsSnap.val() || {});

  const cleanupPromises = [
    remove(ref(db, `users/${targetUid}`)),
    remove(ref(db, `subjects/${targetUid}`)),
    remove(ref(db, `tasks/${targetUid}`)),
    remove(ref(db, `friends/${targetUid}`)),
    remove(ref(db, `friendRequests/${targetUid}`)),
    ...friendUids.map((fUid) => remove(ref(db, `friends/${fUid}/${targetUid}`)))
  ];

  await Promise.all(cleanupPromises);
}
