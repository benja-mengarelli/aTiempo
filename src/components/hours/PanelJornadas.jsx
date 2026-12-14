import TarjetaJornada from "./TarjetaJornada";
import BarraSeleccion, { BotonSeleccionar } from "./BarraSeleccion";
import useSeleccion from "../../hooks/useSeleccion";
import { formatearHorasDecimal } from "../../helpers/time.helpers";

// Una caja de jornadas (quincena o semana), con su propia selección.
export default function PanelJornadas({ titulo, subtitulo, total, horas, esAdmin, eliminarJornada, eliminarJornadas }) {
    const seleccion = useSeleccion(horas);

    return (
        <section className={`panel-jornadas glass ${seleccion.activa ? "seleccionando" : ""}`}>
            <header className="panel-header">
                <div>
                    <h4>{titulo}</h4>
                    {subtitulo && <small>{subtitulo}</small>}
                </div>
                <div className="panel-header-acciones">
                    <BotonSeleccionar seleccion={seleccion} deshabilitado={horas.length === 0} />
                    <span className="total-chip">{formatearHorasDecimal(total)}</span>
                </div>
            </header>

            <BarraSeleccion seleccion={seleccion} esAdmin={esAdmin} eliminarJornadas={eliminarJornadas} />

            {horas.length === 0 ? (
                <p className="vacio">No hay registros.</p>
            ) : (
                <div className="lista-jornadas">
                    {horas.map((h) => (
                        <TarjetaJornada key={h.id} h={h} esAdmin={esAdmin}
                            eliminarJornada={eliminarJornada} seleccion={seleccion} />
                    ))}
                </div>
            )}
        </section>
    );
}
