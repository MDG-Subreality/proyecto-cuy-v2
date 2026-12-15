import {
  ref,
  get,
  set,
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

export function normalizeFriendCode(rawCode) {
  return String(rawCode || "").trim().toUpperCase();
}

export async function findUserByFriendCode(friendCode) {
  const normalized = normalizeFriendCode(friendCode);
  if (!normalized) {
    throw new Error("Escribe un código de amigo (ej. CUY-ABCD-1234).");
  }

  const db = requireDb();
  const snap = await get(ref(db, "users"));
  if (!snap.exists()) {
    throw new Error("No se encontraron usuarios registrados.");
  }

  const usersVal = snap.val() || {};
  for (const [uid, userObj] of Object.entries(usersVal)) {
    const code = normalizeFriendCode(userObj?.public?.friendCode);
    if (code === normalized) {
      return {
        uid,
        displayName: userObj?.public?.displayName || "Estudiante",
        friendCode: userObj?.public?.friendCode || normalized,
        avatarUrl: userObj?.public?.avatarUrl || "",
        stats: userObj?.public?.stats || {
          completedTasks: 0,
          totalTasks: 0,
          globalPercent: 0
        }
      };
    }
  }

  throw new Error("No existe ningún usuario con ese código.");
}

export async function sendFriendRequest(currentUid, targetFriendCode) {
  if (!currentUid) {
    throw new Error("Debes iniciar sesión primero.");
  }

  const target = await findUserByFriendCode(targetFriendCode);
  if (target.uid === currentUid) {
    throw new Error("No puedes agregarte a ti mismo.");
  }

  const db = requireDb();
  const [myFriendSnap, myReqSnap] = await Promise.all([
    get(ref(db, `friends/${currentUid}/${target.uid}`)),
    get(ref(db, `friendRequests/${target.uid}/${currentUid}`))
  ]);

  if (myFriendSnap.exists()) {
    throw new Error(`${target.displayName} ya está en tu lista de amigos.`);
  }

  if (myReqSnap.exists() && myReqSnap.val()?.status === "pending") {
    throw new Error(`Ya enviaste una solicitud pendiente a ${target.displayName}.`);
  }

  const now = Date.now();
  await set(ref(db, `friendRequests/${target.uid}/${currentUid}`), {
    fromUid: currentUid,
    toUid: target.uid,
    status: "pending",
    createdAt: now
  });

  return target;
}

export async function acceptFriendRequest(currentUid, fromUid) {
  if (!currentUid || !fromUid) return;
  const db = requireDb();
  const now = Date.now();

  await Promise.all([
    set(ref(db, `friends/${currentUid}/${fromUid}`), {
      since: now
    }),
    set(ref(db, `friends/${fromUid}/${currentUid}`), {
      since: now
    }),
    remove(ref(db, `friendRequests/${currentUid}/${fromUid}`))
  ]);
}

export async function rejectFriendRequest(currentUid, fromUid) {
  if (!currentUid || !fromUid) return;
  const db = requireDb();
  await remove(ref(db, `friendRequests/${currentUid}/${fromUid}`));
}

export async function removeFriend(currentUid, friendUid) {
  if (!currentUid || !friendUid) return;
  const db = requireDb();
  await Promise.all([
    remove(ref(db, `friends/${currentUid}/${friendUid}`)),
    remove(ref(db, `friends/${friendUid}/${currentUid}`))
  ]);
}

async function hydratePublicProfiles(uids = []) {
  if (!uids.length) return [];
  const db = requireDb();
  const entries = await Promise.all(
    uids.map(async (uid) => {
      const snap = await get(ref(db, `users/${uid}/public`));
      const pub = snap.val() || {};
      return {
        uid,
        displayName: pub.displayName || "Estudiante",
        friendCode: pub.friendCode || "",
        avatarUrl: pub.avatarUrl || "",
        stats: pub.stats || {
          completedTasks: 0,
          totalTasks: 0,
          globalPercent: 0
        }
      };
    })
  );
  return entries;
}

export function subscribeFriendsData(currentUid, callback) {
  const { db } = getFirebaseClients();
  if (!db || !currentUid) return () => {};

  const friendsRef = ref(db, `friends/${currentUid}`);
  const incomingRef = ref(db, `friendRequests/${currentUid}`);

  let friendIds = [];
  let incomingRequests = [];
  let friendsLoaded = false;
  let incomingLoaded = false;

  const refreshAndEmit = async () => {
    if (!friendsLoaded || !incomingLoaded) return;
    try {
      const [friendsList, sendersList] = await Promise.all([
        hydratePublicProfiles(friendIds),
        hydratePublicProfiles(incomingRequests.map((r) => r.fromUid))
      ]);

      const senderMap = new Map(sendersList.map((s) => [s.uid, s]));
      const hydratedIncoming = incomingRequests.map((req) => ({
        ...req,
        sender: senderMap.get(req.fromUid) || {
          uid: req.fromUid,
          displayName: "Estudiante",
          friendCode: "",
          avatarUrl: "",
          stats: { completedTasks: 0, totalTasks: 0, globalPercent: 0 }
        }
      }));

      callback({
        friends: friendsList,
        incomingRequests: hydratedIncoming
      });
    } catch (err) {
      console.error("[Proyecto Cuy] Error hidratando amigos/solicitudes:", err);
    }
  };

  const unsubFriends = onValue(
    friendsRef,
    (snap) => {
      const val = snap.val() || {};
      friendIds = Object.keys(val);
      friendsLoaded = true;
      refreshAndEmit();
    },
    (err) => console.error("[Proyecto Cuy] Error escuchando amigos:", err)
  );

  const unsubIncoming = onValue(
    incomingRef,
    (snap) => {
      const val = snap.val() || {};
      incomingRequests = Object.entries(val)
        .map(([fromUid, item]) => ({
          fromUid,
          toUid: item?.toUid || currentUid,
          status: item?.status || "pending",
          createdAt: item?.createdAt || 0
        }))
        .filter((r) => r.status === "pending")
        .sort((a, b) => b.createdAt - a.createdAt);
      incomingLoaded = true;
      refreshAndEmit();
    },
    (err) => console.error("[Proyecto Cuy] Error escuchando solicitudes:", err)
  );

  return () => {
    unsubFriends();
    unsubIncoming();
  };
}
