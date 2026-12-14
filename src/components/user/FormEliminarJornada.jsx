import { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { getJornadasRecientes } from "../../services/jornadas.service";
import HorarioJornada from "../hours/HorarioJornada";
import Modal from "../layout/Modal";
import { fechaCorta } from "../../helpers/jornada.helpers";

const DIAS_ATRAS = 5;

// tipo "eliminar": el usuario elige una jornada propia (últimos 5 días) y
// pide que se borre. guardar({ fecha, jornadaId, mensaje }) - sin payload,
// no hay datos que proponer, solo la referencia + el motivo.
const FormEliminarJornada = ({ cerrar, guardar }) => {
    const { user, empresaActivaId } = useAuth();

    const [jornadas, setJornadas] = useState([]);
    const [cargandoLista, setCargandoLista] = useState(true);
    const [seleccionada, setSeleccionada] = useState(null);
    const [mensaje, setMensaje] = useState("");
    const [error, setError] = useState("");
    const [cargando, setCargando] = useState(false);

    useEffect(() => {
        if (!empresaActivaId || !user) return;
        setCargandoLista(true);
        getJornadasRecientes(empresaActivaId, user.uid, DIAS_ATRAS)
            .then(setJornadas)
            .catch((e) => {
                console.error("Error al traer jornadas recientes", e);
                setError("No se pudieron cargar tus jornadas recientes.");
            })
            .finally(() => setCargandoLista(false));
    }, [empresaActivaId, user]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!seleccionada) {
            setError("Elegí qué jornada querés eliminar.");
            return;
        }
        if (!mensaje.trim()) {
            setError("Contanos brevemente el motivo.");
            return;
        }

        setCargando(true);
        try {
            // false = el usuario no quiso reemplazar una pendiente: el form queda abierto
            const enviada = await guardar({ fecha: seleccionada.fecha, jornadaId: seleccionada.id, mensaje });
            if (enviada === false) return;
            cerrar();
        } catch (err) {
            console.error("Error al enviar la solicitud", err);
            setError(err.message || "No se pudo enviar la solicitud. Probá de nuevo.");
        } finally {
            setCargando(false);
        }
    };

    return (
        <Modal titulo="Eliminar jornada" cerrar={() => { if (!cargando) cerrar(); }}>
            <form onSubmit={handleSubmit} className="form-modal">
                <p className="texto-suave">Elegí cuál querés que se borre (últimos {DIAS_ATRAS} días).</p>
                {cargandoLista ? (
                    <p className="vacio">Cargando tus jornadas...</p>
                ) : jornadas.length === 0 ? (
                    <p className="vacio">No tenés jornadas en los últimos {DIAS_ATRAS} días.</p>
                ) : (
                    <ul className="lista-elegir-jornada">
                        {jornadas.map((j) => (
                            <li key={j.id}>
                                <label className={`opcion-jornada ${seleccionada?.id === j.id ? "elegida" : ""}`}>
                                    <input
                                        type="radio"
                                        name="jornadaAEliminar"
                                        checked={seleccionada?.id === j.id}
                                        onChange={() => setSeleccionada(j)}
                                    />
                                    <strong>{fechaCorta(j.fecha)}</strong>
                                    <HorarioJornada jornada={j} />
                                </label>
                            </li>
                        ))}
                    </ul>
                )}

                <label className="campo">
                    <span>Motivo</span>
                    <textarea className="input" rows={3} value={mensaje} required
                        onChange={(e) => setMensaje(e.target.value)}
                        placeholder="¿Por qué hay que eliminarla?" />
                </label>

                {error && <p className="error">{error}</p>}

                <div className="acciones-modal">
                    <button type="button" className="btn btn-glass" onClick={cerrar} disabled={cargando}>Cancelar</button>
                    <button type="submit" className="btn btn-peligro" disabled={cargando || !seleccionada}>
                        {cargando ? "Enviando..." : "Pedir eliminación"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default FormEliminarJornada;
