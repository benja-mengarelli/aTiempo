import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    updateProfile,
} from "firebase/auth";
import { auth } from "../services/firebase";

export const urlVuelta = () => `${window.location.origin}/empresas`;

export const login = (email, pass) => signInWithEmailAndPassword(auth, email, pass);

// El doc users/{uid} NO se crea acá: lo crea AuthContext recién cuando el
// email está verificado (las reglas lo exigen). Hasta entonces el nombre
// queda guardado en el perfil de Auth (displayName), que no es Firestore.
export const register = async (nombre, email, pass) => {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: nombre });
    await sendEmailVerification(cred.user, { url: urlVuelta() })
        .catch((e) => console.error("No se pudo enviar el mail de verificación", e));
    return cred;
};

// Con la protección contra enumeración de emails de Firebase, esto no
// avisa si el mail no existe: el mensaje al usuario tiene que ser neutro.
export const restablecerPassword = (email) =>
    sendPasswordResetEmail(auth, email, { url: `${window.location.origin}/login` });
