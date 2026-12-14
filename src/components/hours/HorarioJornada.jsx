import { tramosDe } from "../../helpers/jornada.helpers";
import { horaCorta } from "../../helpers/time.helpers";

// Inicio – fin de cada tramo, uno debajo del otro (separados por una línea
// suave en el CSS). Jornadas sin pausas / viejas -> un solo tramo.
// Un tramo sin fin es el que está corriendo.
export default function HorarioJornada({ jornada }) {
    const tramos = tramosDe(jornada);

    return (
        <span className="horario-tramos">
            {tramos.map((t, i) => (
                <span key={i} className="horario-tramo">
                    {horaCorta(t.inicio) || "—"} – {t.fin ? horaCorta(t.fin) : "…"}
                </span>
            ))}
        </span>
    );
}
