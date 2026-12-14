import { useState } from 'react';
import useJornadas from './useJornadas';
import { useAuth } from '../context/AuthContext';
import { useDialogo } from '../context/DialogoContext';
import { getMesesDisponibles, horasFiltradas, agruparPor15Dias, agruparPorSemana } from '../helpers/jornada.helpers';
import { agregarJornada, eliminarJornadas as eliminarJornadasService } from '../services/jornadas.service';

export default function useJornadasViewer({ userId, initialMonth, initialView }) {

    const { datos, rolActual, empresaActivaId } = useAuth();
    const { confirmar, notificar } = useDialogo();

    const FECHA_INICIO = new Date('2026-01-01');
    const meses = getMesesDisponibles(FECHA_INICIO);
    const [mes, setMes] = useState(initialMonth || (meses[0] && meses[0].value) || '');

    const { jornadas, loading, error, olvidar } = useJornadas(empresaActivaId, userId);

    const [tipoVisualizacion, setTipoVisualizacion] = useState(initialView || 'mes');
    const [mostrarForm, setMostrarForm] = useState(false);

    const abrirForm = () => setMostrarForm(true);
    const cerrarForm = () => setMostrarForm(false);

    const guardarJornada = async (jornada) => {
        // rolActual ya es null si no hay empresa activa, no hace falta chequear !datos aparte
        if (rolActual !== "admin") {
            throw new Error("No tienes permiso para agregar jornadas");
        }
        await agregarJornada(empresaActivaId, { ...jornada, uid: userId });
        notificar("Jornada agregada", "ok");
    };

    // Una o varias (selección). Devuelve true si se borraron.
    const eliminarJornadas = async (jornadaIds) => {
        if (rolActual !== "admin") {
            notificar("No tenés permiso para eliminar jornadas", "error");
            return false;
        }
        if (!jornadaIds.length) return false;

        const varias = jornadaIds.length > 1;
        const ok = await confirmar(
            varias
                ? `¿Eliminar las ${jornadaIds.length} jornadas seleccionadas? No se puede deshacer.`
                : "¿Eliminar esta jornada? No se puede deshacer.",
            { titulo: varias ? "Eliminar jornadas" : "Eliminar jornada", textoConfirmar: "Eliminar", peligro: true }
        );
        if (!ok) return false;

        try {
            await eliminarJornadasService(empresaActivaId, jornadaIds);
            olvidar(jornadaIds); // fuera de pantalla ya, sin esperar la lápida
            notificar(varias ? `${jornadaIds.length} jornadas eliminadas` : "Jornada eliminada", "ok");
            return true;
        } catch (e) {
            console.error("Error al eliminar jornadas", e);
            notificar("No se pudieron eliminar las jornadas", "error");
            return false;
        }
    };

    const eliminarJornada = (jornadaId) => eliminarJornadas([jornadaId]);
    // Prepare props for each view
    const filtradas = horasFiltradas(jornadas, mes);
    const agrupadas = agruparPor15Dias(filtradas);
    const semanas = agruparPorSemana(filtradas);
    const total = agrupadas.totalPrimera15 + agrupadas.totalSegunda15;

    return {
        meses,
        mes,
        setMes,
        tipoVisualizacion,
        setTipoVisualizacion,
        mostrarForm,
        setMostrarForm,
        loading,
        error,
        datos,
        rolActual,
        filtradas,
        agrupadas,
        semanas,
        total,
        guardarJornada,
        eliminarJornada,
        eliminarJornadas,
        abrirForm,
        cerrarForm
    };
}
