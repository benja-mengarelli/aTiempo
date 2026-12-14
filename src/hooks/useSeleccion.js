import { useState } from "react";

/**
 * Selección de jornadas DENTRO de una caja (la tabla del mes, una
 * quincena, una semana). Cada caja tiene la suya: seleccionar en la
 * semana 2 no toca la semana 3.
 *
 * `items` = las jornadas de esa caja. La selección se reinicia sola
 * cuando la caja se vuelve a montar (HoursViewer le pone key por mes/vista).
 */
export default function useSeleccion(items) {
    const [activa, setActiva] = useState(false);
    const [ids, setIds] = useState(() => new Set());

    const elegidas = items.filter((j) => ids.has(j.id));
    const todasMarcadas = items.length > 0 && elegidas.length === items.length;

    return {
        activa,
        elegidas,
        todasMarcadas,
        activar: () => setActiva(true),
        salir: () => {
            setActiva(false);
            setIds(new Set());
        },
        esta: (id) => ids.has(id),
        alternar: (id) =>
            setIds((prev) => {
                const nuevo = new Set(prev);
                if (nuevo.has(id)) nuevo.delete(id);
                else nuevo.add(id);
                return nuevo;
            }),
        alternarTodas: () =>
            setIds(todasMarcadas ? new Set() : new Set(items.map((j) => j.id))),
    };
}
