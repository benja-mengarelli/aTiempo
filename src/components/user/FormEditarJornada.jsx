import { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { getJornadasRecientes } from "../../services/jornadas.service";
import { calcularDuracion, cruzaMedianoche, formatearHorasDecimal, horaCorta } from "../../helpers/time.helpers";
import { fechaCorta } from "../../helpers/jornada.helpers";
import { useJornadaActiva } from "../../context/jornadaContext";
import HorarioJornada from "../hours/HorarioJornada";
import Modal from "../layout/Modal";

const DIAS_ATRAS = 5;

// tipo "editar": el usuario elige una jornada propia (últimos 5 días) y
// propone nuevos horarios. guardar({ fecha, jornadaId, payload, mensaje }).
const FormEditarJornada = ({ cerrar, guardar }) => {
    const { user, empresaActivaId } = useAuth();
    const { configuracion } = useJornadaActiva();

    const [jornadas, setJornadas] = useState([]);
    const [cargandoLista, setCargandoLista] = useState(true);
    const [seleccionada, setSeleccionada] = useState(null);

    const [inicio, setInicio] = useState("");
    const [fin, setFin] = useState("");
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

    const seleccionar = (jornada) => {
        setSeleccionada(jornada);
        // horaCorta: las jornadas viejas tienen "6:38:58 p.m." y el
        // <input type="time"> necesita "HH:MM". inicio/fin = primer inicio
        // y último fin (si tuvo pausas, se edita el rango completo).
        setInicio(horaCorta(jornada.inicio));
        setFin(horaCorta(jornada.fin));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!seleccionada) {
            setError("Elegí qué jornada querés editar.");
            return;
        }
        if (!inicio || !fin) {
            setError("Completar horarios.");
            return;
        }
        if (!mensaje.trim()) {
            setError("Contanos brevemente el motivo del cambio.");
            return;
        }

        // Partimos de la jornada actual y pisamos solo lo editado - mismo
        // shape que espera updateDoc, para que el admin lo apruebe directo.
        const payload = {
            ...seleccionada,
            inicio,
            fin,
            // la edición es un único rango: reemplaza los tramos (pausas)
            tramos: [{ inicio, fin }],
            duracion: calcularDuracion(inicio, fin, configuracion),
            mensaje: "jornada editada",
        };
        delete payload.id; // no es un campo del doc, es el id del doc en sí

        setCargando(true);
        try {
            // false = el usuario no quiso reemplazar una pendiente: el form queda abierto
            const enviada = await guardar({ fecha: seleccionada.fecha, jornadaId: seleccionada.id, payload, mensaje });
            if (enviada === false) return;
            cerrar();
        } catch (err) {
            console.error("Error al enviar la solicitud", err);
            setError(err.message || "No se pudo enviar la solicitud. Probá de nuevo.");
        } finally {
            setCargando(false);
        }
    };

    const duracionPreview = inicio && fin ? calcularDuracion(inicio, fin, configuracion) : null;
    const cerrarSiLibre = () => { if (!cargando) cerrar(); };

    // Paso 1: elegir la jornada
    if (!seleccionada) {
        return (
            <Modal titulo="Modificar jornada" cerrar={cerrarSiLibre}>
                <p className="texto-suave">Elegí cuál querés corregir (últimos {DIAS_ATRAS} días).</p>
                {cargandoLista ? (
                    <p className="vacio">Cargando tus jornadas...</p>
                ) : jornadas.length === 0 ? (
                    <p className="vacio">No tenés jornadas en los últimos {DIAS_ATRAS} días.</p>
                ) : (
                    <ul className="lista-elegir-jornada">
                        {jornadas.map((j) => (
                            <li key={j.id}>
                                <button type="button" className="opcion-jornada" onClick={() => seleccionar(j)}>
                                    <strong>{fechaCorta(j.fecha)}</strong>
                                    <HorarioJornada jornada={j} />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {error && <p className="error">{error}</p>}
                <div className="acciones-modal">
                    <button type="button" className="btn btn-glass" onClick={cerrar}>Cancelar</button>
                </div>
            </Modal>
        );
    }

    // Paso 2: nuevos horarios + motivo
    return (
        <Modal titulo={`Modificar ${fechaCorta(seleccionada.fecha)}`} cerrar={cerrarSiLibre}>
            <form onSubmit={handleSubmit} className="form-modal">
                <div className="opcion-jornada actual">
                    <span className="texto-suave">Ahora:</span>
                    <HorarioJornada jornada={seleccionada} />
                </div>

                <div className="campos-fila">
                    <label className="campo">
                        <span>Inicio</span>
                        <input className="input" type="time" value={inicio} required
                            onChange={(e) => setInicio(e.target.value)} />
                    </label>
                    <label className="campo">
                        <span>Fin</span>
                        <input className="input" type="time" value={fin} required
                            onChange={(e) => setFin(e.target.value)} />
                    </label>
                </div>

                {duracionPreview != null && (
                    <div className="duracion-preview">
                        <span>Duración</span>
                        <strong>{formatearHorasDecimal(duracionPreview)}</strong>
                        {cruzaMedianoche(inicio, fin) && <small>Termina al día siguiente</small>}
                    </div>
                )}

                <label className="campo">
                    <span>Motivo</span>
                    <textarea className="input" rows={3} value={mensaje} required
                        onChange={(e) => setMensaje(e.target.value)}
                        placeholder="¿Qué hay que corregir?" />
                </label>

                {error && <p className="error">{error}</p>}

                <div className="acciones-modal">
                    <button type="button" className="btn btn-glass" onClick={() => setSeleccionada(null)} disabled={cargando}>Volver</button>
                    <button type="submit" className="btn btn-primario" disabled={cargando}>
                        {cargando ? "Enviando..." : "Enviar solicitud"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default FormEditarJornada;
