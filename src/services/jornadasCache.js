// ============================================================
// CACHÉ INCREMENTAL DE JORNADAS
// ============================================================
// Antes: cada vez que se abría "Mis horas" / "Ver horas" se leían TODAS
// las jornadas del usuario (≈ 6 meses de historial = cientos de lecturas).
//
// Ahora:
//   1ra vez en el dispositivo -> descarga completa y la guarda en IndexedDB.
//   Siguientes veces          -> muestra lo guardado al instante y escucha
//                                solo lo que cambió desde la última vez:
//     · jornadas con actualizadoEn > última marca vista (altas y cambios)
//     · lápidas en empresas/{id}/eliminadas (borrados; las escribe la
//       Cloud Function registrarJornadaEliminada)
//   Si nada cambió, cuesta ~2 lecturas (el mínimo que cobra cada consulta).
//
// La "marca" es el mayor actualizadoEn/eliminadoEn visto, o sea la hora del
// SERVIDOR: no depende del reloj del dispositivo.

import {
    collection,
    getDocs,
    onSnapshot,
    query,
    Timestamp,
    where,
} from "firebase/firestore";
import { db } from "./firebase";

const VERSION = 1;        // subirla si cambia la forma de lo guardado
const DIAS_VALIDEZ = 50;  // < DIAS_LAPIDA de la function (60): si el caché es más viejo, descarga completa
const DB_NOMBRE = "atiempo-cache";
const STORE = "jornadas";

// ---------------- IndexedDB mínimo ----------------
let dbPromesa = null;

function abrirDB() {
    if (!dbPromesa) {
        dbPromesa = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NOMBRE, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        dbPromesa.catch(() => { dbPromesa = null; });
    }
    return dbPromesa;
}

async function operar(modo, fn) {
    const base = await abrirDB();
    return new Promise((resolve, reject) => {
        const tx = base.transaction(STORE, modo);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
    });
}

const leer = (clave) => operar("readonly", (s) => s.get(clave)).catch(() => undefined);
const escribir = (clave, valor) => operar("readwrite", (s) => s.put(valor, clave)).catch(() => {});

// Para Perfil ("volver a descargar") y logout (dispositivos compartidos)
export const borrarCacheJornadas = () => operar("readwrite", (s) => s.clear()).catch(() => {});

// ---------------- Timestamps <-> JSON ----------------
// IndexedDB guarda objetos planos: un Timestamp perdería sus métodos
// (toMillis, toDate...). Se guardan como { __ts: ms } y se reviven.
function serializar(v) {
    if (v instanceof Timestamp) return { __ts: v.toMillis() };
    if (Array.isArray(v)) return v.map(serializar);
    if (v && typeof v === "object") {
        const out = {};
        for (const [k, x] of Object.entries(v)) out[k] = serializar(x);
        return out;
    }
    return v;
}

function revivir(v) {
    if (Array.isArray(v)) return v.map(revivir);
    if (v && typeof v === "object") {
        if (typeof v.__ts === "number") return Timestamp.fromMillis(v.__ts);
        const out = {};
        for (const [k, x] of Object.entries(v)) out[k] = revivir(x);
        return out;
    }
    return v;
}

// ---------------- helpers ----------------
const CERO = Timestamp.fromMillis(0);
const mayor = (a, b) => (b && b.toMillis() > a.toMillis() ? b : a);

const ordenar = (lista) =>
    lista.sort((a, b) =>
        (b.fecha || "").localeCompare(a.fecha || "") ||
        (b.inicio || "").localeCompare(a.inicio || "")
    );

const vigentes = (mapa) => {
    const ahora = Date.now();
    // las vencidas las borra la política TTL; mientras tanto no se muestran
    return ordenar([...mapa.values()].filter((j) => !(j.expiracion?.toMillis() < ahora)));
};

/**
 * Escucha las jornadas de un usuario en una empresa, usando el caché.
 * onData(lista) se llama con la lista completa cada vez que algo cambia.
 * Devuelve la función para dejar de escuchar.
 */
export function suscribirJornadasCacheadas(empresaId, uid, onData, onError) {
    const clave = `${empresaId}/${uid}`;
    const col = collection(db, "empresas", empresaId, "jornadas");
    const colEliminadas = collection(db, "empresas", empresaId, "eliminadas");

    let cancelado = false;
    const desuscribir = [];
    let mapa = new Map();
    let marcaJornadas = CERO;
    let marcaEliminadas = CERO;

    let timerGuardar = null;
    const guardar = () => {
        clearTimeout(timerGuardar);
        timerGuardar = setTimeout(() => {
            escribir(clave, {
                version: VERSION,
                guardadoEn: Date.now(),
                marcaJornadas: marcaJornadas.toMillis(),
                marcaEliminadas: marcaEliminadas.toMillis(),
                jornadas: serializar([...mapa.values()]),
            });
        }, 400);
    };

    const emitir = () => {
        if (!cancelado) onData(vigentes(mapa));
    };

    const aplicarJornada = (d) => {
        const datos = d.data();
        mapa.set(d.id, { id: d.id, ...datos });
        marcaJornadas = mayor(marcaJornadas, datos.actualizadoEn);
    };

    async function iniciar() {
        const guardado = await leer(clave);
        const sirve =
            guardado?.version === VERSION &&
            Date.now() - guardado.guardadoEn < DIAS_VALIDEZ * 24 * 60 * 60 * 1000;

        if (sirve) {
            mapa = new Map(revivir(guardado.jornadas).map((j) => [j.id, j]));
            marcaJornadas = Timestamp.fromMillis(guardado.marcaJornadas);
            marcaEliminadas = Timestamp.fromMillis(guardado.marcaEliminadas);
            emitir(); // lo guardado se ve al instante; los cambios llegan después
        } else {
            // Descarga completa (incluye jornadas viejas sin actualizadoEn)
            const snap = await getDocs(query(col, where("uid", "==", uid)));
            if (cancelado) return;
            mapa = new Map();
            snap.docs.forEach(aplicarJornada);
            // marcaEliminadas queda en 0: las lápidas previas apuntan a ids que
            // ya no existen, aplicarlas no cambia nada.
            emitir();
            guardar();
        }
        if (cancelado) return;

        // --- Cambios desde la marca (en tiempo real) ---
        desuscribir.push(onSnapshot(
            query(col, where("uid", "==", uid), where("actualizadoEn", ">", marcaJornadas)),
            (snap) => {
                // "removed" se ignora: con una escritura pendiente, actualizadoEn
                // vale null localmente y la jornada "sale" de la consulta hasta
                // que confirma el servidor. Los borrados reales llegan por lápida.
                const cambios = snap.docChanges().filter((c) => c.type !== "removed");
                if (!cambios.length) return;
                cambios.forEach(({ doc: d }) => aplicarJornada(d));
                emitir();
                guardar();
            },
            onError
        ));

        // --- Borrados desde la marca ---
        desuscribir.push(onSnapshot(
            query(colEliminadas, where("uid", "==", uid), where("eliminadoEn", ">", marcaEliminadas)),
            (snap) => {
                let cambio = false;
                snap.docChanges().forEach(({ type, doc: d }) => {
                    if (type === "removed") return;
                    marcaEliminadas = mayor(marcaEliminadas, d.data().eliminadoEn);
                    if (mapa.delete(d.id)) cambio = true;
                });
                if (cambio) emitir();
                if (snap.docChanges().length) guardar();
            },
            onError
        ));
    }

    iniciar().catch((e) => !cancelado && onError?.(e));

    return {
        cancelar: () => {
            cancelado = true;
            desuscribir.forEach((fn) => fn());
            // el guardado pendiente se deja correr: no hay que perderlo
        },
        // Borrado optimista: la lápida tarda unos segundos (la escribe la
        // function); así la jornada desaparece de la pantalla en el acto.
        olvidar: (ids) => {
            ids.forEach((id) => mapa.delete(id));
            emitir();
            guardar();
        },
    };
}
