import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAB4IREG4tEQ9I0DvbPdjkdZOH4CDepuM8",
  authDomain: "proyecto-cuy-v2.firebaseapp.com",
  databaseURL: "https://proyecto-cuy-v2-default-rtdb.firebaseio.com",
  projectId: "proyecto-cuy-v2",
  storageBucket: "proyecto-cuy-v2.firebasestorage.app",
  messagingSenderId: "637455627220",
  appId: "1:637455627220:web:d4bc5fd6a169c4a66c5c41"
};

export const isFirebaseReady = () =>
  Boolean(firebaseConfig.apiKey && firebaseConfig.apiKey !== "AIzaSyAB4IREG4tEQ9I0DvbPdjkdZOH4CDepuM8");

let appInstance = null;
let authInstance = null;
let dbInstance = null;

export function getFirebaseClients() {
  if (!isFirebaseReady()) {
    return { app: null, auth: null, db: null };
  }
  if (!appInstance) {
    appInstance = initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getDatabase(appInstance);
  }
  return { app: appInstance, auth: authInstance, db: dbInstance };
}
