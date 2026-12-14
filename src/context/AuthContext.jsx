import { createContext, useState, useEffect, useContext } from "react";
import { onAuthStateChanged, signOut, sendEmailVerification } from "firebase/auth";
import { doc, getDoc, setDoc, collection, getDocs } from "firebase/firestore";
import { auth, db } from "../services/firebase";
import { borrarCacheJornadas } from "../services/jornadasCache";
import { urlVuelta } from "../services/auth.service";

// Crea users/{uid} la primera vez que el usuario aparece con el email ya
// verificado (las reglas no lo permiten antes). El nombre viene del
// registro, guardado mientras tanto en el perfil de Auth (displayName).
async function crearPerfil(usuario) {
    await usuario.getIdToken(true); // token nuevo: trae email_verified = true
    const datos = {
        nombre: (usuario.displayName || "").trim().slice(0, 8) || "Usuario",
        activo: true,
    };
    await setDoc(doc(db, "users", usuario.uid), datos);
    return datos;
}

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [datos, setDatos] = useState(null);
    // Cada item: { id, rol, nombre, activo, ... } -- viene de users/{uid}/empresas
    const [empresas, setEmpresas] = useState([]);
    const [empresaActivaId, setEmpresaActivaId] = useState(null);
    // Última empresa visitada: sobrevive a salirDeEmpresa para que la navbar
    // siga mostrando inicio/config/horas en rutas fuera de la empresa (/perfil).
    const [ultimaEmpresaId, setUltimaEmpresaId] = useState(null);
    const [cargando, setCargando] = useState(true);
    // Copia en estado de user.emailVerified: el objeto user de Firebase se
    // muta en el lugar al hacer reload(), y React no se entera.
    const [emailVerificado, setEmailVerificado] = useState(false);

    useEffect(() => {
        const unsub = onAuthStateChanged(auth, async (user) => {
            try {
                if (user) {
                    setUser(user);
                    setCargando(true);

                    // El estado guardado puede ser viejo (verificó desde el
                    // mail en otra pestaña): se pregunta de nuevo al servidor.
                    if (!user.emailVerified) await user.reload().catch(() => {});
                    setEmailVerificado(user.emailVerified);

                    //Lecturas en paralelo para establecer el user y su/s empresa/s
                    const [docSnap, empresasSnap] = await Promise.all([
                        getDoc(doc(db, "users", user.uid)),
                        getDocs(collection(db, "users", user.uid, "empresas")),
                    ]);

                    // Datos del usuario (nombre, uid, etc)
                    let datosUsuario = docSnap.exists() ? docSnap.data() : null;
                    if (!datosUsuario && user.emailVerified) {
                        datosUsuario = await crearPerfil(user).catch((e) => {
                            console.error("No se pudo crear el perfil", e);
                            return null;
                        });
                    }
                    setDatos(datosUsuario);

                    // A qué empresas pertenece
                    const listaEmpresas = empresasSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
                    setEmpresas(listaEmpresas);

                    // Resolvemos la empresa activa EN LA MISMA PASADA (no en un
                    // efecto separado), para que cargando no baje a false hasta
                    // que rolActual/empresaActivaId también estén listos.
                    
                   /*  if (listaEmpresas.length === 0) {
                        setEmpresaActivaId(null);
                    } else if (listaEmpresas.length === 1) {
                        setEmpresaActivaId(listaEmpresas[0].id);
                    } else {
                        const guardada = localStorage.getItem(`empresaActiva:${user.uid}`);
                        const sigueSiendoValida = listaEmpresas.some((e) => e.id === guardada);
                        setEmpresaActivaId(sigueSiendoValida ? guardada : null);
                    } */
                } else {
                    setUser(null);
                    setDatos(null);
                    setEmpresas([]);
                    setEmpresaActivaId(null);
                    setUltimaEmpresaId(null);
                }
            } catch (e) {
                console.error("Error al cargar usuario:", e);
                setUser(null);
                setDatos(null);
                setEmpresas([]);
                setEmpresaActivaId(null);
                setUltimaEmpresaId(null);
            } finally {
                setCargando(false);
            }
        });

        return () => unsub();
    }, []);

    // Solo marca "dónde está parado el usuario". Sin persistencia: si recarga la
    // página, la ruta (/empresa/:empresaId/...) es la que lo vuelve a setear.
    const cambiarEmpresaActiva = (empresaId) => {
        if (!empresas.some((e) => e.id === empresaId)) return; // solo empresas a las que pertenece
        setEmpresaActivaId(empresaId);
        setUltimaEmpresaId(empresaId);
    };

    const salirDeEmpresa = () => setEmpresaActivaId(null);

    // `empresas` se carga una sola vez al loguearse: después de canjear un
    // código hay que volver a pedirla, si no la empresa nueva no aparece.
    const refrescarEmpresas = async () => {
        if (!user) return [];
        const snap = await getDocs(collection(db, "users", user.uid, "empresas"));
        const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setEmpresas(lista);
        return lista;
    };

    // Después de editar el perfil (nombre, nombre de empresa): vuelve a leer
    // users/{uid} y su índice de empresas.
    const refrescarUsuario = async () => {
        if (!user) return;
        const docSnap = await getDoc(doc(db, "users", user.uid));
        setDatos(docSnap.exists() ? docSnap.data() : null);
        await refrescarEmpresas();
    };

    // "Ya verifiqué": recarga el usuario y fuerza un token nuevo, que es el
    // que lleva email_verified hacia la Cloud Function.
    const refrescarVerificacion = async () => {
        const actual = auth.currentUser;
        if (!actual) return false;
        await actual.reload();
        if (actual.emailVerified) {
            await actual.getIdToken(true);
            // Cuenta nueva: recién ahora se puede crear su users/{uid}
            if (!datos) setDatos(await crearPerfil(actual));
        }
        setEmailVerificado(actual.emailVerified);
        return actual.emailVerified;
    };

    const reenviarVerificacion = () =>
        sendEmailVerification(auth.currentUser, { url: urlVuelta() });

    const empresaActiva = empresas.find((e) => e.id === empresaActivaId) || null;
    const rolActual = empresaActiva?.rol || null;

    // Para navegar: la empresa actual o, si está afuera, la última visitada
    const empresaNavegacionId = empresaActivaId ?? ultimaEmpresaId;
    const rolNavegacion = empresas.find((e) => e.id === empresaNavegacionId)?.rol || null;

    const logout = async () => {
        // Reseteamos el estado ANTES de invalidar la sesión
        setUser(null);
        setDatos(null);
        setEmpresas([]);
        setEmpresaActivaId(null);
        setUltimaEmpresaId(null);
        setEmailVerificado(false);
        await borrarCacheJornadas(); // dispositivo compartido: no dejar horas ajenas guardadas
        await signOut(auth);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                datos,
                empresas,
                empresaActivaId,
                empresaActiva,
                rolActual,
                empresaNavegacionId,
                rolNavegacion,
                cambiarEmpresaActiva,
                cargando,
                logout,
                salirDeEmpresa,
                refrescarEmpresas,
                refrescarUsuario,
                emailVerificado,
                refrescarVerificacion,
                reenviarVerificacion,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
