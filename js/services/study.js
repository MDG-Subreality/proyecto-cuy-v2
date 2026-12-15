import {
  ref,
  push,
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

export function computeProgressStats(tasks = []) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => Boolean(t.completed)).length;
  const globalPercent =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    completedTasks,
    totalTasks,
    globalPercent
  };
}

export function computeSubjectProgress(subjectId, tasks = []) {
  const subjectTasks = tasks.filter((t) => t.subjectId === subjectId);
  return computeProgressStats(subjectTasks);
}

export async function syncUserStats(uid, tasks = []) {
  if (!uid) return;
  const db = requireDb();
  const stats = computeProgressStats(tasks);
  const statsRef = ref(db, `users/${uid}/public/stats`);
  await set(statsRef, stats);
  return stats;
}

/**
 * Evalúa el estado de un límite de tiempo en tarea:
 * - "active": corriendo y dentro del plazo
 * - "overdue": tiempo agotado sin completar aún (se muestra en rojo, pero permite marcarse)
 * - "completed_late": completada después de vencer el tiempo (se muestra en amarillo de advertencia)
 * - "completed_on_time": completada a tiempo
 */
export function evaluateTaskTimer(timer, completed = false, now = Date.now()) {
  if (!timer || !timer.hasLimit) {
    return {
      hasLimit: false,
      status: completed ? "completed_on_time" : "none",
      remainingMs: 0,
      durationMinutes: 0,
      endsAt: null,
      isExpired: false,
      completedLate: false
    };
  }

  const durationMinutes = Number(timer.durationMinutes) || 0;
  const endsAt = Number(timer.endsAt) || 0;
  const remainingMs = Math.max(0, endsAt - now);
  const isExpired = remainingMs <= 0 || timer.status === "expired" || timer.status === "overdue";
  const completedLate = Boolean(completed && (timer.completedLate || isExpired));

  if (completed) {
    return {
      hasLimit: true,
      status: completedLate ? "completed_late" : "completed_on_time",
      remainingMs: 0,
      durationMinutes,
      endsAt,
      isExpired,
      completedLate
    };
  }

  if (isExpired) {
    return {
      hasLimit: true,
      status: "overdue",
      remainingMs: 0,
      durationMinutes,
      endsAt,
      isExpired: true,
      completedLate: false
    };
  }

  return {
    hasLimit: true,
    status: "active",
    remainingMs,
    durationMinutes,
    endsAt,
    isExpired: false,
    completedLate: false
  };
}

export function formatRemainingTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function subscribeStudyData(uid, callback) {
  const { db } = getFirebaseClients();
  if (!db || !uid) return () => {};

  const subjectsRef = ref(db, `subjects/${uid}`);
  const tasksRef = ref(db, `tasks/${uid}`);

  let subjects = [];
  let tasks = [];
  let subjectsLoaded = false;
  let tasksLoaded = false;

  const emit = () => {
    if (!subjectsLoaded || !tasksLoaded) return;
    callback({ subjects, tasks });
  };

  const unsubSubjects = onValue(
    subjectsRef,
    (snap) => {
      const val = snap.val() || {};
      subjects = Object.entries(val).map(([id, item]) => ({
        id,
        name: item?.name || "Materia sin nombre",
        color: item?.color || "#2f81f7",
        createdAt: item?.createdAt || 0
      }));
      subjects.sort((a, b) => a.createdAt - b.createdAt);
      subjectsLoaded = true;
      emit();
    },
    (err) => console.error("[Proyecto Cuy] Error escuchando materias:", err)
  );

  const unsubTasks = onValue(
    tasksRef,
    (snap) => {
      const val = snap.val() || {};
      tasks = Object.entries(val).map(([id, item]) => ({
        id,
        subjectId: item?.subjectId || "",
        title: item?.title || "Tarea sin título",
        completed: Boolean(item?.completed),
        createdAt: item?.createdAt || 0,
        completedAt: item?.completedAt || null,
        timer: item?.timer || null
      }));
      tasks.sort((a, b) => a.createdAt - b.createdAt);
      tasksLoaded = true;
      emit();
    },
    (err) => console.error("[Proyecto Cuy] Error escuchando tareas:", err)
  );

  return () => {
    unsubSubjects();
    unsubTasks();
  };
}

export async function createSubject(uid, { name, color = "#2f81f7" }) {
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    throw new Error("Escribe un nombre para la materia.");
  }
  const db = requireDb();
  const listRef = ref(db, `subjects/${uid}`);
  const newRef = push(listRef);
  const payload = {
    name: cleanName,
    color: color || "#2f81f7",
    createdAt: Date.now()
  };
  await set(newRef, payload);
  return { id: newRef.key, ...payload };
}

export async function renameSubject(uid, subjectId, name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    throw new Error("El nombre de la materia no puede estar vacío.");
  }
  const db = requireDb();
  const subRef = ref(db, `subjects/${uid}/${subjectId}`);
  await update(subRef, { name: cleanName });
}

export async function deleteSubject(uid, subjectId, tasks = [], allTasks = []) {
  const db = requireDb();
  const linkedTasks = tasks.filter((t) => t.subjectId === subjectId);

  await Promise.all(
    linkedTasks.map((t) => remove(ref(db, `tasks/${uid}/${t.id}`)))
  );
  await remove(ref(db, `subjects/${uid}/${subjectId}`));

  const remainingTasks = allTasks.filter((t) => t.subjectId !== subjectId);
  await syncUserStats(uid, remainingTasks);
}

export async function createTask(
  uid,
  { subjectId, title, timerMinutes = 0 },
  currentTasks = []
) {
  if (!subjectId) {
    throw new Error("Selecciona una materia primero.");
  }
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) {
    throw new Error("Escribe el nombre o descripción de la tarea.");
  }

  const parsedMinutes = Number(timerMinutes) || 0;
  if (timerMinutes && (parsedMinutes < 1 || parsedMinutes > 720)) {
    throw new Error("El tiempo límite debe estar entre 1 y 720 minutos.");
  }

  const db = requireDb();
  const listRef = ref(db, `tasks/${uid}`);
  const newRef = push(listRef);
  const now = Date.now();

  const timerPayload =
    parsedMinutes > 0
      ? {
          hasLimit: true,
          durationMinutes: parsedMinutes,
          startedAt: now,
          endsAt: now + parsedMinutes * 60 * 1000,
          status: "active",
          completedLate: false
        }
      : null;

  const payload = {
    subjectId,
    title: cleanTitle,
    completed: false,
    createdAt: now,
    completedAt: null,
    timer: timerPayload
  };

  await set(newRef, payload);

  const nextTasks = [...currentTasks, { id: newRef.key, ...payload }];
  await syncUserStats(uid, nextTasks);
  return { id: newRef.key, ...payload };
}

export async function startTaskTimer(uid, task, durationMinutes) {
  const mins = Number(durationMinutes) || 0;
  if (mins < 1 || mins > 720) {
    throw new Error("Ingresa una duración válida entre 1 y 720 minutos.");
  }

  const db = requireDb();
  const now = Date.now();
  const timerPayload = {
    hasLimit: true,
    durationMinutes: mins,
    startedAt: now,
    endsAt: now + mins * 60 * 1000,
    status: "active",
    completedLate: false
  };

  await update(ref(db, `tasks/${uid}/${task.id}`), { timer: timerPayload });
  return timerPayload;
}

export async function markTimerOverdue(uid, task) {
  if (!task?.timer?.hasLimit || task.completed) return;
  if (task.timer.status === "overdue") return;

  const db = requireDb();
  await update(ref(db, `tasks/${uid}/${task.id}/timer`), {
    status: "overdue"
  });
}

export async function toggleTaskCompleted(uid, task, currentTasks = []) {
  const db = requireDb();
  const now = Date.now();
  const nextCompleted = !Boolean(task.completed);
  const taskRef = ref(db, `tasks/${uid}/${task.id}`);

  const updates = {
    completed: nextCompleted,
    completedAt: nextCompleted ? now : null
  };

  let nextTimer = task.timer ? { ...task.timer } : null;

  if (task.timer?.hasLimit) {
    const expiredNow = now >= Number(task.timer.endsAt || 0) || task.timer.status === "overdue";
    if (nextCompleted) {
      const wasLate = Boolean(task.timer.completedLate || expiredNow);
      updates["timer/status"] = wasLate ? "completed_late" : "completed_on_time";
      updates["timer/completedLate"] = wasLate;
      nextTimer = {
        ...nextTimer,
        status: wasLate ? "completed_late" : "completed_on_time",
        completedLate: wasLate
      };
    } else {
      const stillActive = now < Number(task.timer.endsAt || 0) && !task.timer.completedLate;
      updates["timer/status"] = stillActive ? "active" : "overdue";
      nextTimer = {
        ...nextTimer,
        status: stillActive ? "active" : "overdue"
      };
    }
  }

  await update(taskRef, updates);

  const nextTasks = currentTasks.map((t) =>
    t.id === task.id
      ? {
          ...t,
          completed: nextCompleted,
          completedAt: nextCompleted ? now : null,
          timer: nextTimer
        }
      : t
  );

  await syncUserStats(uid, nextTasks);
}

export async function deleteTask(uid, taskId, currentTasks = []) {
  const db = requireDb();
  await remove(ref(db, `tasks/${uid}/${taskId}`));

  const nextTasks = currentTasks.filter((t) => t.id !== taskId);
  await syncUserStats(uid, nextTasks);
}
