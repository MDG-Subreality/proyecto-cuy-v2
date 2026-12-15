import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

export const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "proyecto-cuy-v2.firebaseapp.com",
  databaseURL: "https://proyecto-cuy-v2-default-rtdb.firebaseio.com",
  projectId: "proyecto-cuy-v2",
  storageBucket: "proyecto-cuy-v2.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID"
};

export const isFirebaseReady = () =>
  Boolean(firebaseConfig.apiKey && firebaseConfig.apiKey !== "TU_API_KEY");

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
