import ChipMensaje from "./ChipMensaje";
import BotonEliminar from "./BotonEliminar";
import HorarioJornada from "./HorarioJornada";
import { estadoUbicacion } from "../../helpers/ubicacion.helpers";
import { formatearHorasDecimal } from "../../helpers/time.helpers";

// seleccion: { activa, esta(id), alternar(id) } - ver HoursViewer
export default function TarjetaJornada({ h, esAdmin, eliminarJornada, seleccion }) {
    const { clase } = estadoUbicacion(h);
    const seleccionable = seleccion?.activa;
    const marcada = seleccionable && seleccion.esta(h.id);

    return (
        <article
            className={`jornada-card estado-${clase} ${seleccionable ? "seleccionable" : ""} ${marcada ? "seleccionada" : ""}`}
            onClick={seleccionable ? () => seleccion.alternar(h.id) : undefined}
        >
            {seleccionable && (
                <input type="checkbox" className="check-seleccion" checked={marcada} readOnly
                    aria-label={`Seleccionar jornada ${h.fechaCorta}`} />
            )}
            <div className="jornada-fecha">{h.fechaCorta}</div>
            <div className="jornada-datos">
                <span className="jornada-horario"><HorarioJornada jornada={h} /></span>
                <ChipMensaje jornada={h} />
            </div>
            <strong className="jornada-duracion">{formatearHorasDecimal(h.duracion)}</strong>
            {esAdmin && !seleccionable && <BotonEliminar onClick={() => eliminarJornada(h.id)} />}
        </article>
    );
}
