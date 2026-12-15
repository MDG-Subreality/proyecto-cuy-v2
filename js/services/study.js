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

export async function createTask(uid, { subjectId, title }, currentTasks = []) {
  if (!subjectId) {
    throw new Error("Selecciona una materia primero.");
  }
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) {
    throw new Error("Escribe el nombre o descripción de la tarea.");
  }
  const db = requireDb();
  const listRef = ref(db, `tasks/${uid}`);
  const newRef = push(listRef);
  const payload = {
    subjectId,
    title: cleanTitle,
    completed: false,
    createdAt: Date.now(),
    completedAt: null,
    timer: null
  };
  await set(newRef, payload);

  const nextTasks = [...currentTasks, { id: newRef.key, ...payload }];
  await syncUserStats(uid, nextTasks);
  return { id: newRef.key, ...payload };
}

export async function toggleTaskCompleted(uid, task, currentTasks = []) {
  const db = requireDb();
  const nextCompleted = !Boolean(task.completed);
  const taskRef = ref(db, `tasks/${uid}/${task.id}`);
  await update(taskRef, {
    completed: nextCompleted,
    completedAt: nextCompleted ? Date.now() : null
  });

  const nextTasks = currentTasks.map((t) =>
    t.id === task.id
      ? { ...t, completed: nextCompleted, completedAt: nextCompleted ? Date.now() : null }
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
