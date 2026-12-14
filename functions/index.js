import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { setGlobalOptions } from "firebase-functions/v2";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

initializeApp();
const db = getFirestore();

// Misma región que la base (southamerica-west1). maxInstances acota el
// costo si alguien martilla la función.
setGlobalOptions({ region: "southamerica-west1", maxInstances: 5 });

// Copia de src/constants/configuracionEmpresa.js (las functions no pueden
// importar del front). Si cambia allá, cambiarla acá.
const CONFIG_DEFAULT = { coordenadas: null, rangoMetros: 100000, redondeoMinutos: 0, minimoHS: 0 };

// ============================================================
// CANJE DE CÓDIGOS
// ============================================================
// Antes el canje lo escribía el cliente y las reglas tenían que validar
// todo (rol, código quemado, etc.). Ahora el cliente solo manda el texto
// del código y esto decide: las reglas ya no permiten que un usuario se
// dé de alta solo en ninguna empresa.

const MAX_FALLOS = 10;             // intentos fallidos...
const VENTANA_MS = 60 * 60 * 1000; // ...por hora y por usuario (anti fuerza bruta)

const RE_EMPRESA = /^[a-z0-9_]{1,60}$/;
const RE_CODIGO = /^[A-Z2-9]{6,12}$/;

// Error "de negocio": el mensaje le llega tal cual al cliente
const falla = (mensaje, cuentaComoIntento = true) => {
    const e = new HttpsError("failed-precondition", mensaje);
    e.cuentaComoIntento = cuentaComoIntento;
    return e;
};

const vencido = (codigo) => codigo.expira && codigo.expira.toMillis() < Date.now();

async function chequearLimite(uid) {
    const snap = await db.doc(`limitesCanje/${uid}`).get();
    const d = snap.data();
    if (d && Date.now() - d.desde.toMillis() < VENTANA_MS && d.fallos >= MAX_FALLOS) {
        throw new HttpsError("resource-exhausted", "Demasiados intentos. Probá de nuevo en una hora.");
    }
}

async function registrarFallo(uid) {
    const ref = db.doc(`limitesCanje/${uid}`);
    await db.runTransaction(async (tx) => {
        const d = (await tx.get(ref)).data();
        const ventanaVigente = d && Date.now() - d.desde.toMillis() < VENTANA_MS;
        tx.set(ref, {
            desde: ventanaVigente ? d.desde : Timestamp.now(),
            fallos: ventanaVigente ? d.fallos + 1 : 1,
            // para la política TTL (opcional): se borra solo al día siguiente
            expiracion: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
        });
    });
}

function canjearCrearEmpresa(codigo, uid, nombre) {
    const codigoRef = db.doc(`codigosInvitacion/${codigo}`);

    return db.runTransaction(async (tx) => {
        const codigoSnap = await tx.get(codigoRef);
        if (!codigoSnap.exists) throw falla("Código inválido.");
        const datos = codigoSnap.data();
        if (datos.tipo !== "crear_empresa") throw falla("Código inválido.");
        if (datos.usado) throw falla("Este código ya fue usado.");
        if (vencido(datos)) throw falla("Este código está vencido. Pedí uno nuevo.");

        const empresaId = datos.empresaId;
        const empresaRef = db.doc(`empresas/${empresaId}`);
        if ((await tx.get(empresaRef)).exists) {
            throw falla("La empresa de este código ya existe.", false);
        }

        const ahora = FieldValue.serverTimestamp();

        tx.set(empresaRef, {
            ...CONFIG_DEFAULT,
            nombre: datos.nombreEmpresa,
            creadoPor: uid,
            fechaCreacion: ahora,
            codigoUsado: codigo,
        });
        tx.set(db.doc(`empresas/${empresaId}/miembros/${uid}`), {
            nombre, rol: "admin", activo: true, fechaIngreso: ahora, codigoUsado: codigo,
        });
        tx.set(db.doc(`users/${uid}/empresas/${empresaId}`), {
            nombre: datos.nombreEmpresa, rol: "admin", activo: true, fechaIngreso: ahora, codigoUsado: codigo,
        });
        tx.update(codigoRef, { usado: true, usadoPor: uid, fechaUso: ahora, empresaCreada: empresaId });

        return empresaId;
    });
}

function canjearUnirse(empresaId, codigo, uid, nombre) {
    const codigoRef = db.doc(`empresas/${empresaId}/codigosInvitacion/${codigo}`);
    const miembroRef = db.doc(`empresas/${empresaId}/miembros/${uid}`);

    return db.runTransaction(async (tx) => {
        const [codigoSnap, miembroSnap] = await Promise.all([tx.get(codigoRef), tx.get(miembroRef)]);
        if (!codigoSnap.exists) throw falla("Código inválido.");
        const datos = codigoSnap.data();
        if (datos.usado) throw falla("Este código ya fue usado.");
        if (vencido(datos)) throw falla("Este código está vencido. Pedí uno nuevo.");
        // No se quema el código: lo puede usar otra persona
        if (miembroSnap.exists) throw falla("Ya sos miembro de esta empresa.", false);

        const ahora = FieldValue.serverTimestamp();
        const rol = "usuario"; // un código de unirse nunca da admin

        tx.set(miembroRef, { nombre, rol, activo: true, fechaIngreso: ahora, codigoUsado: codigo });
        tx.set(db.doc(`users/${uid}/empresas/${empresaId}`), {
            nombre: datos.nombreEmpresa, rol, activo: true, fechaIngreso: ahora, codigoUsado: codigo,
        });
        tx.update(codigoRef, { usado: true, usadoPor: uid, fechaUso: ahora });

        return empresaId;
    });
}

export const canjearCodigo = onCall(async (request) => {
    const auth = request.auth;
    if (!auth) throw new HttpsError("unauthenticated", "Tenés que iniciar sesión.");
    if (auth.token.email_verified !== true) {
        throw new HttpsError("permission-denied", "Verificá tu email antes de unirte a una empresa.");
    }

    const texto = String(request.data?.codigo ?? "").trim();
    if (!texto) throw new HttpsError("invalid-argument", "Ingresá un código.");

    // Compuesto "empresaId-CODIGO" = unirse; pelado = crear empresa
    const separador = texto.lastIndexOf("-");
    const empresaId = separador > 0 ? texto.slice(0, separador) : null;
    const codigo = (separador > 0 ? texto.slice(separador + 1) : texto).toUpperCase();

    if (!RE_CODIGO.test(codigo) || (empresaId !== null && !RE_EMPRESA.test(empresaId))) {
        throw new HttpsError("invalid-argument", "El código no tiene un formato válido.");
    }

    await chequearLimite(auth.uid);

    // El nombre sale del perfil, no de lo que mande el cliente
    const userSnap = await db.doc(`users/${auth.uid}`).get();
    const nombre = userSnap.get("nombre") || "";

    try {
        const id = empresaId
            ? await canjearUnirse(empresaId, codigo, auth.uid, nombre)
            : await canjearCrearEmpresa(codigo, auth.uid, nombre);
        return { empresaId: id };
    } catch (e) {
        if (e.cuentaComoIntento) await registrarFallo(auth.uid);
        if (e instanceof HttpsError) throw e;
        console.error("canjearCodigo", e);
        throw new HttpsError("internal", "No se pudo canjear el código.");
    }
});

// ============================================================
// LÁPIDAS DE JORNADAS BORRADAS (para el caché del cliente)
// ============================================================
// El cliente sincroniza solo lo que cambió (actualizadoEn > última vez).
// Un borrado no aparece en esa consulta, así que se deja una "lápida":
// el cliente escucha empresas/{id}/eliminadas y saca esas jornadas de su
// caché. Cubre todos los borrados: admin, peticiones y TTL.

const DIAS_LAPIDA = 60; // el cliente rehace la descarga completa si su caché es más viejo que esto

export const registrarJornadaEliminada = onDocumentDeleted(
    "empresas/{empresaId}/jornadas/{jornadaId}",
    async (event) => {
        const { empresaId, jornadaId } = event.params;
        await db.doc(`empresas/${empresaId}/eliminadas/${jornadaId}`).set({
            uid: event.data?.get("uid") ?? null,
            eliminadoEn: FieldValue.serverTimestamp(),
            expiracion: Timestamp.fromMillis(Date.now() + DIAS_LAPIDA * 24 * 60 * 60 * 1000),
        });
    }
);

// ============================================================
// LIMPIEZA DE CUENTAS SIN VERIFICAR (bots / registros abandonados)
// ============================================================
// Todos los días borra de Auth las cuentas que:
//   - no verificaron el email,
//   - se crearon hace más de DIAS_GRACIA días,
//   - y no tienen users/{uid} NI pertenecen a ninguna empresa.
// Las cuentas viejas (de antes de exigir verificación) tienen users/{uid}
// y/o empresas, así que nunca se tocan.

const DIAS_GRACIA = 7;
const TANDA = 100; // consultas a Firestore en paralelo

export const limpiarCuentasSinVerificar = onSchedule(
    {
        // Cloud Scheduler no existe en southamerica-west1: esta corre en São
        // Paulo (una vez por día, la distancia a la base no importa)
        region: "southamerica-east1",
        schedule: "every day 04:00",
        timeZone: "America/Argentina/Cordoba",
        timeoutSeconds: 540, // por si algún día hay miles de cuentas basura
        retryCount: 0,
    },
    async () => {
        const auth = getAuth();
        const limite = Date.now() - DIAS_GRACIA * 24 * 60 * 60 * 1000;
        let borradas = 0;
        let pagina;

        do {
            // listUsers es de Auth (gratis, no son lecturas de Firestore)
            const res = await auth.listUsers(1000, pagina);
            const candidatos = res.users.filter(
                (u) => !u.emailVerified && Date.parse(u.metadata.creationTime) < limite
            );

            const aBorrar = [];
            for (let i = 0; i < candidatos.length; i += TANDA) {
                const tanda = candidatos.slice(i, i + TANDA);

                // 1) users/{uid} de toda la tanda en una sola llamada
                const perfiles = await db.getAll(...tanda.map((u) => db.doc(`users/${u.uid}`)));
                const sinPerfil = tanda.filter((_, k) => !perfiles[k].exists);

                // 2) solo a los que no tienen perfil, ¿pertenecen a alguna empresa?
                const empresas = await Promise.all(
                    sinPerfil.map((u) => db.collection(`users/${u.uid}/empresas`).limit(1).get())
                );
                sinPerfil.forEach((u, k) => empresas[k].empty && aBorrar.push(u.uid));
            }

            if (aBorrar.length) {
                const r = await auth.deleteUsers(aBorrar); // hasta 1000 por llamada
                borradas += r.successCount;
                if (r.failureCount) console.warn("No se pudieron borrar", r.errors);
            }
            pagina = res.pageToken;
        } while (pagina);

        console.log(`Cuentas sin verificar borradas: ${borradas}`);
    }
);
