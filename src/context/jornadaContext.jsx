import { createContext, useContext, useState, useEffect, useMemo } from "react";
import {
    collection,
    doc,
    setDoc,
    updateDoc,
    onSnapshot,
    query,
    where,
    limit,
    Timestamp,
} from "firebase/firestore";
import { db } from "../services/firebase";
import { marcaActualizacion } from "../services/jornadas.service";
import { useAuth } from "./AuthContext";
import { useDialogo } from "./DialogoContext";
import useGeoLocation from "../hooks/useGeoLocation";
import { contabilizarHoras, horaDeTimestamp, horaCorta, formatearCronometro } from "../helpers/time.helpers";
import {
    datosDeFecha,
    calcularExpiracion,
    fechaHoy,
    segundosTrabajados,
} from "../helpers/jornada.helpers";
import { mensajeUbicacion } from "../helpers/ubicacion.helpers";
import { useConfiguracionEmpresa } from "../hooks/useConfiguracionEmpresa";
import { CONFIG_DEFAULT } from "../constants/configuracionEmpresa";

// Jornadas que el usuario puede iniciar por día (la 2da es por si se olvidó
// de pausar, etc.). Más que eso, por petición. Solo lo controla el cliente.
const MAX_POR_DIA = 2;

/**
 * Jornada del usuario logueado en la empresa activa.
 *
 * Modelo: UNA jornada fichada por día, que se puede pausar y reanudar.
 * Cada período de trabajo es un tramo (ver jornada.helpers):
 *   tramos: [{ inicio: "HH:MM", fin, desde: Timestamp, hasta }]
 *   activo:  true mientras no se finalice (corriendo o en pausa)
 *   pausada: true si el último tramo está cerrado pero la jornada sigue
 * Si alguien necesita una segunda jornada en el mismo día, la pide por
 * petición ("agregar") y la aprueba un admin.
 */

const JornadaActivaContext = createContext();

// --- helpers de tramos (solo los usa este context) ---

// Copia de los tramos para modificar. Una jornada vieja (iniciada antes de
// que existieran las pausas) no tiene tramos: se arma uno con su inicio.
const tramosEditables = (jornada) => {
    if (jornada.tramos?.length) return jornada.tramos.map((t) => ({ ...t }));
    if (jornada.inicioTimestamp) {
        return [{
            inicio: horaDeTimestamp(jornada.inicioTimestamp.toMillis()),
            fin: null,
            desde: jornada.inicioTimestamp,
            hasta: null,
        }];
    }
    return [];
};

// Cierra el tramo abierto (el último sin fin)
const cerrarTramoAbierto = (tramos, ts) =>
    tramos.map((t, i) =>
        i === tramos.length - 1 && !t.hasta
            ? { ...t, fin: horaDeTimestamp(ts), hasta: Timestamp.fromMillis(ts) }
            : t
    );

const nuevoTramo = (ts) => ({
    inicio: horaDeTimestamp(ts),
    fin: null,
    desde: Timestamp.fromMillis(ts),
    hasta: null,
});

// Contador de ubicación acumulado. flagDistanciaInicio = jornadas viejas.
const flagsActuales = (jornada) => Number(jornada.flagsUbicacion ?? jornada.flagDistanciaInicio ?? 0);

export const JornadaActivaProvider = ({ children }) => {
    const { user, empresaActivaId } = useAuth();
    const { alerta, confirmar, notificar } = useDialogo();
    const {
        configuracion: configuracionGuardada,
        cargandoConfiguracion,
        actualizarConfiguracionEmpresa,
    } = useConfiguracionEmpresa(empresaActivaId);

    // Lo guardado pisa a los defaults: una empresa vieja a la que le falte
    // algún campo igual funciona. Se expone en el context (única instancia)
    // para que forms y Configuracion no vuelvan a pedirla a Firestore y
    // todos vean el mismo valor después de guardar.
    // useMemo: la referencia solo cambia cuando cambia lo guardado.
    const configuracion = useMemo(
        () => ({ ...CONFIG_DEFAULT, ...(configuracionGuardada || {}) }),
        [configuracionGuardada]
    );

    // 0 = dentro de rango, 1 = fuera, 3 = error de GPS (ver useGeoLocation).
    // Sin coordenadas configuradas no hay contra qué comparar: no se valida.
    const verificarUbicacion = async () => {
        const coords = configuracion.coordenadas;
        if (coords?.latitud == null || coords?.longitud == null) return 0;
        return useGeoLocation(coords, configuracion.rangoMetros);
    };

    const [jornadaActiva, setJornadaActiva] = useState(null); // corriendo o en pausa
    const [jornadasHoy, setJornadasHoy] = useState([]);       // las de hoy, en cualquier estado (máx. 2)
    const [cargando, setCargando] = useState(true);
    const [procesando, setProcesando] = useState(false);

    // Jornada sin finalizar (puede ser de otro día si cruzó la medianoche
    // o quedó abierta). Solo igualdades: no necesita índice compuesto.
    useEffect(() => {
        if (!user || !empresaActivaId) {
            setJornadaActiva(null);
            setCargando(false);
            return;
        }

        setCargando(true);
        const q = query(
            collection(db, "empresas", empresaActivaId, "jornadas"),
            where("uid", "==", user.uid),
            where("activo", "==", true),
            limit(1)
        );

        const unsub = onSnapshot(
            q,
            (snap) => {
                setJornadaActiva(snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() });
                setCargando(false);
            },
            (err) => {
                console.error("Error escuchando jornada activa:", err);
                setJornadaActiva(null);
                setCargando(false);
            }
        );

        return () => unsub();
    }, [user, empresaActivaId]);

    // Jornadas de hoy (regla: hasta MAX_POR_DIA por día; la que sigue va por petición).
    useEffect(() => {
        if (!user || !empresaActivaId) {
            setJornadasHoy([]);
            return;
        }

        const q = query(
            collection(db, "empresas", empresaActivaId, "jornadas"),
            where("uid", "==", user.uid),
            where("fecha", "==", fechaHoy()),
            limit(MAX_POR_DIA)
        );

        const unsub = onSnapshot(
            q,
            (snap) => setJornadasHoy(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
            (err) => {
                console.error("Error escuchando jornadas de hoy:", err);
                setJornadasHoy([]);
            }
        );

        return () => unsub();
    }, [user, empresaActivaId]);

    // .fecha === fechaHoy(): por si la app quedó abierta desde ayer
    const hoy = fechaHoy();
    const deHoy = jornadasHoy.filter((j) => j.fecha === hoy);
    const cantidadHoy = deHoy.length;
    // Ya usó las del día y no hay ninguna en curso
    const yaFichoHoy = !jornadaActiva && cantidadHoy >= MAX_POR_DIA;

    // "de 08:00 a 12:30" (primer inicio, último fin)
    const rangoDe = (j) => {
        const desde = horaCorta(j.tramos?.[0]?.inicio ?? j.inicio);
        const hasta = j.activo ? "ahora" : horaCorta(j.tramos?.at(-1)?.fin ?? j.fin);
        return `de ${desde} a ${hasta}`;
    };

    // Envuelve cada acción: estado "procesando" + error en un diálogo
    const ejecutar = async (accion, mensajeError) => {
        setProcesando(true);
        try {
            await accion();
        } catch (e) {
            console.error(mensajeError, e);
            alerta(`${mensajeError}: ${e.message}`, { titulo: "Error" });
        } finally {
            setProcesando(false);
        }
    };

    const refActiva = () => doc(db, "empresas", empresaActivaId, "jornadas", jornadaActiva.id);

    const sinEmpresa = () => {
        if (user && empresaActivaId) return false;
        alerta("No pertenecés a ninguna empresa todavía.");
        return true;
    };

    const iniciarJornada = async () => {
        if (sinEmpresa()) return;
        if (cargandoConfiguracion) return; // el botón ya está deshabilitado, por las dudas
        if (jornadaActiva) {
            alerta("Ya tenés una jornada en curso.");
            return;
        }
        if (cantidadHoy >= MAX_POR_DIA) {
            alerta(
                `Ya registraste ${MAX_POR_DIA} jornadas hoy. Si necesitás cargar otra, pedila desde "Agregar solicitud" y la aprueba un administrador.`,
                { titulo: "Jornadas de hoy completas" }
            );
            return;
        }

        const ok = await confirmar(
            cantidadHoy > 0
                ? `Hoy ya tenés una jornada registrada (${rangoDe(deHoy[0])}).\n¿Querés iniciar otra? Es la última que podés iniciar hoy; si después necesitás más, va por solicitud.`
                : "¿Iniciar la jornada ahora?",
            {
                titulo: cantidadHoy > 0 ? "Iniciar segunda jornada" : "Iniciar jornada",
                textoConfirmar: "Iniciar",
            }
        );
        if (!ok) return;

        await ejecutar(async () => {
            const flag = await verificarUbicacion();
            const ts = Date.now();
            const fecha = fechaHoy(ts);
            const tramo = nuevoTramo(ts);

            const payload = {
                fecha,
                // derivados de `fecha` (zona Córdoba), no del reloj del dispositivo
                ...datosDeFecha(fecha),
                inicio: tramo.inicio,          // primer inicio (compatibilidad / listados)
                fin: null,                     // último fin
                inicioTimestamp: tramo.desde,
                tramos: [tramo],
                pausada: false,
                duracion: null,
                mensaje: null,
                activo: true,
                flagsUbicacion: flag,
                expiracion: Timestamp.fromDate(calcularExpiracion(new Date(ts))),
                uid: user.uid,
                ...marcaActualizacion(),
            };

            await setDoc(doc(collection(db, "empresas", empresaActivaId, "jornadas")), payload);
            notificar("Jornada iniciada", "ok");
        }, "Error al iniciar la jornada");
    };

    const pausarJornada = async () => {
        if (sinEmpresa() || !jornadaActiva || jornadaActiva.pausada) return;

        await ejecutar(async () => {
            const flag = await verificarUbicacion();
            const ts = Date.now();
            const tramos = cerrarTramoAbierto(tramosEditables(jornadaActiva), ts);

            await updateDoc(refActiva(), {
                tramos,
                pausada: true,
                fin: horaDeTimestamp(ts),
                flagsUbicacion: flagsActuales(jornadaActiva) + flag,
                ...marcaActualizacion(),
            });
            notificar("Jornada en pausa", "info");
        }, "Error al pausar la jornada");
    };

    const reanudarJornada = async () => {
        if (sinEmpresa() || !jornadaActiva || !jornadaActiva.pausada) return;

        await ejecutar(async () => {
            const flag = await verificarUbicacion();
            const tramos = [...tramosEditables(jornadaActiva), nuevoTramo(Date.now())];

            await updateDoc(refActiva(), {
                tramos,
                pausada: false,
                fin: null,
                flagsUbicacion: flagsActuales(jornadaActiva) + flag,
                ...marcaActualizacion(),
            });
            notificar("Jornada reanudada", "ok");
        }, "Error al reanudar la jornada");
    };

    const finalizarJornada = async () => {
        if (sinEmpresa()) return;
        if (!jornadaActiva) {
            alerta("No hay ninguna jornada activa para finalizar.");
            return;
        }

        const otra = deHoy.find((j) => j.id !== jornadaActiva.id);
        const trabajado = formatearCronometro(segundosTrabajados(jornadaActiva, Date.now()));
        const ok = await confirmar(
            `¿Finalizar la jornada? Llevás ${trabajado} trabajado.` +
            (otra ? `\nOjo: hoy ya tenés otra jornada registrada (${rangoDe(otra)}).` : "") +
            "\nDespués de finalizarla, cualquier cambio va por solicitud.",
            { titulo: "Finalizar jornada", textoConfirmar: "Finalizar", peligro: true }
        );
        if (!ok) return;

        await ejecutar(async () => {
            // En pausa la ubicación ya se verificó al pausar, y el trabajo
            // terminó ahí: no se vuelve a pedir el GPS.
            const flag = jornadaActiva.pausada ? 0 : await verificarUbicacion();
            const ts = Date.now();

            let tramos = tramosEditables(jornadaActiva);
            if (!jornadaActiva.pausada) tramos = cerrarTramoAbierto(tramos, ts);

            const segundos = segundosTrabajados({ ...jornadaActiva, tramos }, ts);
            const contador = flagsActuales(jornadaActiva) + flag;

            await updateDoc(refActiva(), {
                tramos,
                fin: tramos.at(-1)?.fin ?? horaDeTimestamp(ts),
                duracion: contabilizarHoras(segundos, configuracion.redondeoMinutos, configuracion.minimoHS),
                flagsUbicacion: contador,
                contadorUbicacion: contador,
                mensaje: mensajeUbicacion(contador),
                pausada: false,
                activo: false,
                ...marcaActualizacion(),
            });
            // El listener ve activo:false y pone jornadaActiva en null solo.
            notificar("Jornada finalizada", "ok");
        }, "Error al finalizar la jornada");
    };

    return (
        <JornadaActivaContext.Provider
            value={{
                jornadaActiva,
                jornadasHoy: deHoy,
                cantidadHoy,
                maxPorDia: MAX_POR_DIA,
                yaFichoHoy,
                cargando,
                procesando,
                configuracion,
                cargandoConfiguracion,
                actualizarConfiguracionEmpresa,
                iniciarJornada,
                pausarJornada,
                reanudarJornada,
                finalizarJornada,
            }}
        >
            {children}
        </JornadaActivaContext.Provider>
    );
};

export const useJornadaActiva = () => useContext(JornadaActivaContext);
