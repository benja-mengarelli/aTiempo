import { createContext, useContext, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "../components/layout/Modal";

/**
 * Reemplazo propio de alert / confirm + notificaciones (toasts).
 *
 *   const { alerta, confirmar, notificar } = useDialogo();
 *
 *   await alerta("No se pudo guardar.", { titulo: "Error" });
 *   if (await confirmar("¿Eliminar esta jornada?", { peligro: true })) { ... }
 *   notificar("Petición enviada", "ok");   // "ok" | "error" | "info" | "aviso"
 *
 * alerta/confirmar devuelven promesas: el código queda igual de lineal que
 * con alert/confirm, pero sin bloquear el navegador y con el estilo de la app.
 * Si se piden varios diálogos a la vez se muestran en cola, uno por uno.
 */

const DialogoContext = createContext(null);

const DURACION_TOAST = 3500;
const DURACION_SALIDA = 300; // = duración de la animación .toast.saliendo

const ICONOS = { ok: "✅", error: "⛔", info: "ℹ️", aviso: "⚠️" };

export function DialogoProvider({ children }) {
    const [dialogo, setDialogo] = useState(null);
    const [toasts, setToasts] = useState([]);

    // Cola y diálogo actual en refs: se leen/escriben fuera del render.
    const colaRef = useRef([]);
    const actualRef = useRef(null);
    const idToastRef = useRef(0);

    const api = useMemo(() => {
        const mostrarSiguiente = () => {
            const siguiente = colaRef.current.shift() ?? null;
            actualRef.current = siguiente;
            setDialogo(siguiente);
        };

        const abrir = (config) =>
            new Promise((resolver) => {
                colaRef.current.push({ ...config, resolver });
                if (!actualRef.current) mostrarSiguiente();
            });

        const responder = (valor) => {
            actualRef.current?.resolver(valor);
            mostrarSiguiente();
        };

        const quitarToast = (id) => {
            setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, saliendo: true } : t)));
            setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), DURACION_SALIDA);
        };

        return {
            responder,
            quitarToast,

            alerta: (mensaje, { titulo = "Aviso", textoBoton = "Entendido" } = {}) =>
                abrir({ tipo: "alerta", mensaje, titulo, textoConfirmar: textoBoton }).then(() => undefined),

            confirmar: (mensaje, {
                titulo = "Confirmar",
                textoConfirmar = "Aceptar",
                textoCancelar = "Cancelar",
                peligro = false,
            } = {}) =>
                abrir({ tipo: "confirmar", mensaje, titulo, textoConfirmar, textoCancelar, peligro })
                    .then(Boolean),

            notificar: (mensaje, tipo = "ok", duracion = DURACION_TOAST) => {
                const id = ++idToastRef.current;
                setToasts((prev) => [...prev, { id, mensaje, tipo, saliendo: false }]);
                setTimeout(() => quitarToast(id), duracion);
            },
        };
    }, []);

    const { responder, quitarToast, alerta, confirmar, notificar } = api;
    const valor = useMemo(() => ({ alerta, confirmar, notificar }), [alerta, confirmar, notificar]);

    // Esc / click afuera: en un confirm cuenta como "Cancelar"
    const cancelar = () => responder(dialogo?.tipo === "confirmar" ? false : undefined);

    return (
        <DialogoContext.Provider value={valor}>
            {children}

            {dialogo && (
                <Modal titulo={dialogo.titulo} cerrar={cancelar} claseFondo="modal-dialogo">
                    <p className="dialogo-mensaje">{dialogo.mensaje}</p>
                    <div className="acciones-modal">
                        {dialogo.tipo === "confirmar" && (
                            <button className="btn btn-glass" onClick={() => responder(false)}>
                                {dialogo.textoCancelar}
                            </button>
                        )}
                        <button
                            autoFocus
                            className={`btn ${dialogo.peligro ? "btn-peligro" : "btn-primario"}`}
                            onClick={() => responder(true)}
                        >
                            {dialogo.textoConfirmar}
                        </button>
                    </div>
                </Modal>
            )}

            {createPortal(
                <div className="toasts" aria-live="polite">
                    {toasts.map((t) => (
                        <div
                            key={t.id}
                            role="status"
                            className={`toast toast-${t.tipo} ${t.saliendo ? "saliendo" : ""}`}
                            onClick={() => quitarToast(t.id)}
                        >
                            <span className="toast-icono">{ICONOS[t.tipo] ?? ICONOS.info}</span>
                            <span>{t.mensaje}</span>
                        </div>
                    ))}
                </div>,
                document.body
            )}
        </DialogoContext.Provider>
    );
}

export const useDialogo = () => useContext(DialogoContext);
