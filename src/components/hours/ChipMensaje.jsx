import { estadoUbicacion } from "../../helpers/ubicacion.helpers";

// Chip de estado/ubicación de una jornada. El color sale de
// estadoUbicacion (datos de la jornada), no de comparar el texto exacto.
export default function ChipMensaje({ jornada }) {
    const { clase, texto } = estadoUbicacion(jornada);
    return <span className={`chip chip-${clase}`}>{texto}</span>;
}
