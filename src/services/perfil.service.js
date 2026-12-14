import {
    EmailAuthProvider,
    reauthenticateWithCredential,
    updatePassword,
    verifyBeforeUpdateEmail,
} from "firebase/auth";
import { collection, doc, getDocs, writeBatch } from "firebase/firestore";
import { auth, db } from "./firebase";

// ------------------------------------------------------------------
// NOMBRES (Firestore)
//
// El nombre está copiado en varios lados, así que se actualiza todo en un
// mismo batch para que no queden desparejos:
//   - nombre del usuario: users/{uid} + empresas/{id}/miembros/{uid}
//   - nombre de empresa:  empresas/{id} + users/{cadaMiembro}/empresas/{id}
// (las peticiones guardan el nombre del momento en que se pidieron: no se tocan)
// ------------------------------------------------------------------

export async function actualizarNombreUsuario(uid, nombre, empresaIds) {
    const batch = writeBatch(db);
    batch.update(doc(db, "users", uid), { nombre });
    for (const empresaId of empresaIds) {
        // Requiere la regla nueva: el miembro puede editar SOLO su `nombre`
        batch.update(doc(db, "empresas", empresaId, "miembros", uid), { nombre });
    }
    await batch.commit();
}

// Solo admin de esa empresa (las reglas lo exigen)
export async function actualizarNombreEmpresa(empresaId, nombre) {
    const miembros = await getDocs(collection(db, "empresas", empresaId, "miembros"));

    const batch = writeBatch(db);
    batch.update(doc(db, "empresas", empresaId), { nombre });
    for (const m of miembros.docs) {
        batch.update(doc(db, "users", m.id, "empresas", empresaId), { nombre });
    }
    await batch.commit();
}

// ------------------------------------------------------------------
// MAIL Y CONTRASEÑA (Firebase Auth)
//
// Ambos son "operaciones sensibles": Firebase exige un login reciente, así
// que siempre se reautentica con la contraseña actual antes.
// ------------------------------------------------------------------

async function reautenticar(passwordActual) {
    const usuario = auth.currentUser;
    if (!usuario?.email) throw new Error("No hay una sesión activa.");
    const credencial = EmailAuthProvider.credential(usuario.email, passwordActual);
    await reauthenticateWithCredential(usuario, credencial);
    return usuario;
}

// No cambia el mail en el momento: manda un link de verificación al mail
// NUEVO y recién al hacer click se aplica. Así nadie puede poner un mail
// que no es suyo.
export async function cambiarEmail(passwordActual, nuevoEmail) {
    const usuario = await reautenticar(passwordActual);
    await verifyBeforeUpdateEmail(usuario, nuevoEmail);
}

export async function cambiarPassword(passwordActual, nuevaPassword) {
    const usuario = await reautenticar(passwordActual);
    await updatePassword(usuario, nuevaPassword);
}

// Errores de Firebase Auth -> texto para el usuario
const MENSAJES_AUTH = {
    "auth/wrong-password": "La contraseña actual no es correcta.",
    "auth/invalid-credential": "La contraseña actual no es correcta.",
    "auth/invalid-login-credentials": "La contraseña actual no es correcta.",
    "auth/too-many-requests": "Demasiados intentos. Esperá unos minutos y probá de nuevo.",
    "auth/email-already-in-use": "Ese mail ya está registrado en otra cuenta.",
    "auth/invalid-email": "El mail no es válido.",
    "auth/weak-password": "La contraseña nueva es muy débil (mínimo 6 caracteres).",
    "auth/requires-recent-login": "Por seguridad, cerrá sesión y volvé a entrar antes de hacer este cambio.",
    "auth/network-request-failed": "Sin conexión. Revisá internet y probá de nuevo.",
};

export function mensajeErrorAuth(error) {
    return MENSAJES_AUTH[error?.code] || error?.message || "Ocurrió un error. Probá de nuevo.";
}
