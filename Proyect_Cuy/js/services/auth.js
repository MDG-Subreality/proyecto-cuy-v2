import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirebaseClients, isFirebaseReady } from "./firebase.js";

export function subscribeAuth(callback) {
  if (!isFirebaseReady()) {
    callback(null);
    return () => {};
  }
  const { auth } = getFirebaseClients();
  return onAuthStateChanged(auth, callback);
}

export async function registerWithEmail(email, password) {
  const { auth } = getFirebaseClients();
  if (!auth) throw new Error("Configura Firebase antes de registrar cuentas.");
  return createUserWithEmailAndPassword(auth, email, password);
}

export async function loginWithEmail(email, password) {
  const { auth } = getFirebaseClients();
  if (!auth) throw new Error("Configura Firebase antes de iniciar sesión.");
  return signInWithEmailAndPassword(auth, email, password);
}

export async function sendResetEmail(email) {
  const { auth } = getFirebaseClients();
  if (!auth) throw new Error("Configura Firebase para enviar correos de recuperación.");
  return sendPasswordResetEmail(auth, email);
}

export async function logoutUser() {
  const { auth } = getFirebaseClients();
  if (!auth) return;
  return signOut(auth);
}