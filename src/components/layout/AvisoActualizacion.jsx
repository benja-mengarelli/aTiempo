import { useEffect, useRef } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const CADA_MS = 30 * 60 * 1000; // buscar versión nueva cada 30 min

// Versión nueva de la app:
//  - se busca al abrir, cada 30 min y cada vez que la app vuelve a primer
//    plano (en el celu la PWA queda abierta días sin recargarse);
//  - si hay una, aparece un cartel fijo con "Actualizar";
//  - si el usuario no lo toca, se aplica sola cuando la app pasa a segundo
//    plano: nunca se recarga en la cara de alguien que está fichando.
export default function AvisoActualizacion() {
    const registro = useRef(null);

    const {
        needRefresh: [hayVersionNueva],
        updateServiceWorker,
    } = useRegisterSW({
        onRegisteredSW(_url, r) {
            registro.current = r;
        },
    });

    useEffect(() => {
        const buscar = () => registro.current?.update().catch(() => {}); // sin conexión: no pasa nada
        const intervalo = setInterval(buscar, CADA_MS);

        const alCambiarVisibilidad = () => {
            if (document.visibilityState === "visible") buscar();
            else if (hayVersionNueva) updateServiceWorker(true);
        };
        document.addEventListener("visibilitychange", alCambiarVisibilidad);

        return () => {
            clearInterval(intervalo);
            document.removeEventListener("visibilitychange", alCambiarVisibilidad);
        };
    }, [hayVersionNueva, updateServiceWorker]);

    if (!hayVersionNueva) return null;

    return (
        <div className="aviso-actualizacion glass" role="status">
            <span>✨ Hay una versión nueva de la app</span>
            <button className="btn btn-primario btn-chico" onClick={() => updateServiceWorker(true)}>
                Actualizar
            </button>
        </div>
    );
}
