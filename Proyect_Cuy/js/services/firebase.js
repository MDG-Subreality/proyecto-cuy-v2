import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// Reemplaza estos valores con las credenciales de tu proyecto en Firebase Console
export const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROJECT.firebaseapp.com",
  databaseURL: "https://TU_PROJECT-default-rtdb.firebaseio.com",
  projectId: "TU_PROJECT",
  storageBucket: "TU_PROJECT.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID"
};

export const isFirebaseReady = () => firebaseConfig.apiKey !== "TU_API_KEY";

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