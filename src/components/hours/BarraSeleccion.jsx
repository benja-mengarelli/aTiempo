import { formatearHorasDecimal } from "../../helpers/time.helpers";
import { sumarDuracion } from "../../helpers/jornada.helpers";
import Icono from "../layout/Icono";

// Botón chico que prende el modo selección (va en el encabezado de la caja)
export function BotonSeleccionar({ seleccion, deshabilitado }) {
    if (seleccion.activa) return null;
    return (
        <button className="btn btn-glass btn-chico btn-seleccionar" onClick={seleccion.activar}
            disabled={deshabilitado}>
            <Icono nombre="seleccionar" tamano={16} /> Seleccionar
        </button>
    );
}

/**
 * Barra del modo selección, dentro de la caja: todas/ninguna, contador +
 * total de horas de lo elegido y, si es admin, eliminar las elegidas.
 * seleccion = useSeleccion(items)
 */
export default function BarraSeleccion({ seleccion, esAdmin, eliminarJornadas }) {
    if (!seleccion.activa) return null;

    const { elegidas, todasMarcadas } = seleccion;
    const cantidad = elegidas.length;

    const eliminar = async () => {
        const borradas = await eliminarJornadas(elegidas.map((j) => j.id));
        if (borradas) seleccion.salir();
    };

    return (
        <div className="barra-seleccion">
            <button className="btn btn-glass btn-chico" onClick={seleccion.alternarTodas}>
                {todasMarcadas ? "Ninguna" : "Todas"}
            </button>

            <span className="resumen-seleccion">
                <strong>{cantidad}</strong> {cantidad === 1 ? "elegida" : "elegidas"}
                {cantidad > 0 && <> · <strong>{formatearHorasDecimal(sumarDuracion(elegidas))}</strong></>}
            </span>

            <div className="grupo">
                {esAdmin && (
                    <button className="btn btn-peligro btn-chico" onClick={eliminar} disabled={cantidad === 0}>
                        Eliminar
                    </button>
                )}
                <button className="btn btn-glass btn-chico" onClick={seleccion.salir}>Listo</button>
            </div>
        </div>
    );
}
