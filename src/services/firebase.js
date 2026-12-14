import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
auth.languageCode = "es"; // mails de verificación / cambio de email en español

// Caché persistente (IndexedDB) de Firestore: los listeners que se vuelven a
// abrir dentro de los 30 min solo cobran lo que cambió, y la app sigue
// mostrando datos sin conexión. Las jornadas además usan su propio caché
// incremental (services/jornadasCache.js).
export const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// Misma región que Firestore y que functions/index.js
export const functions = getFunctions(app, "southamerica-west1");