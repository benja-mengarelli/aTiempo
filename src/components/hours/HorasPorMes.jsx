import HeaderRegistro from "./HeaderRegistro";
import ChipMensaje from "./ChipMensaje";
import BotonEliminar from "./BotonEliminar";
import HorarioJornada from "./HorarioJornada";
import BarraSeleccion, { BotonSeleccionar } from "./BarraSeleccion";
import useSeleccion from "../../hooks/useSeleccion";
import { formatearHorasDecimal } from "../../helpers/time.helpers";

export default function HorasPorMes({ filtradas, total, rolActual, abrirForm, eliminarJornada, eliminarJornadas }) {
    const esAdmin = rolActual === "admin";
    // La selección vive dentro de la caja de la tabla
    const seleccion = useSeleccion(filtradas);
    const seleccionable = seleccion.activa;

    return (
        <div className="registro">
            <HeaderRegistro titulo="Registros del mes" total={formatearHorasDecimal(total)}
                esAdmin={esAdmin} abrirForm={abrirForm} />

            {filtradas.length === 0 ? (
                <p className="vacio glass">No hay registros para este mes.</p>
            ) : (
                <div className={`tabla-wrap glass ${seleccionable ? "seleccionando" : ""}`}>
                    <div className="caja-header">
                        <small>{filtradas.length} {filtradas.length === 1 ? "jornada" : "jornadas"}</small>
                        <BotonSeleccionar seleccion={seleccion} />
                    </div>
                    <BarraSeleccion seleccion={seleccion} esAdmin={esAdmin} eliminarJornadas={eliminarJornadas} />

                    <table className="tabla">
                        <thead>
                            <tr>
                                {seleccionable && <th aria-label="Seleccionar" />}
                                <th>Fecha</th>
                                <th>Inicio – Fin</th>
                                <th>Duración</th>
                                <th>Estado</th>
                                {esAdmin && !seleccionable && <th aria-label="Acciones" />}
                            </tr>
                        </thead>
                        <tbody>
                            {filtradas.map((h) => {
                                const marcada = seleccionable && seleccion.esta(h.id);
                                return (
                                    <tr key={h.id}
                                        className={`${seleccionable ? "seleccionable" : ""} ${marcada ? "seleccionada" : ""}`}
                                        onClick={seleccionable ? () => seleccion.alternar(h.id) : undefined}>
                                        {seleccionable && (
                                            <td data-label="">
                                                <input type="checkbox" className="check-seleccion" checked={marcada} readOnly
                                                    aria-label={`Seleccionar jornada ${h.fechaCorta}`} />
                                            </td>
                                        )}
                                        <td data-label="Fecha"><strong>{h.fechaCorta}</strong></td>
                                        <td data-label="Horario"><HorarioJornada jornada={h} /></td>
                                        <td data-label="Duración"><strong>{formatearHorasDecimal(h.duracion)}</strong></td>
                                        <td data-label="Estado"><ChipMensaje jornada={h} /></td>
                                        {esAdmin && !seleccionable && (
                                            <td data-label="">
                                                <BotonEliminar onClick={() => eliminarJornada(h.id)} />
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
