import { useState } from "react"
import { calcularDuracion, cruzaMedianoche, formatearHorasDecimal } from "../../helpers/time.helpers";
import { datosDeFecha, fechaLocal, calcularExpiracion } from "../../helpers/jornada.helpers";
import { Timestamp } from "firebase/firestore";
import { useAuth } from "../../context/AuthContext";
import { useJornadaActiva } from "../../context/jornadaContext";
import Modal from "../layout/Modal";

// tipo "agregar": el usuario propone una jornada que falta cargar.
// guardar({ fecha, payload, mensaje }) - el padre arma la petición.
const FormSolicitarJornada = ({ cerrar, guardar }) => {
    const [fecha, setFecha] = useState("");
    const [inicio, setInicio] = useState("");
    const [fin, setFin] = useState("");
    const [mensaje, setMensaje] = useState("");
    const [error, setError] = useState("");
    const [cargando, setCargando] = useState(false);
    const { user } = useAuth();
    const { configuracion } = useJornadaActiva();

    const duracionPreview = inicio && fin ? calcularDuracion(inicio, fin, configuracion) : null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!fecha || !inicio || !fin) {
            setError("Completar campos");
            return;
        }
        if (!mensaje.trim()) {
            setError("Contanos brevemente el motivo de la solicitud");
            return;
        }

        // Mismo shape que espera agregarJornada - así al aprobar, el admin
        // lo pasa directo sin transformar nada.
        const payload = {
            fecha,
            uid: user.uid,
            ...datosDeFecha(fecha),
            activo: false,
            expiracion: Timestamp.fromDate(calcularExpiracion(fechaLocal(fecha))),
            inicio,
            fin,
            duracion: calcularDuracion(inicio, fin, configuracion),
            mensaje: "jornada agregada",
        };

        setCargando(true);
        try {
            // false = el usuario no quiso reemplazar una pendiente: el form queda abierto
            const enviada = await guardar({ fecha, payload, mensaje });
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
        <Modal titulo="Solicitar jornada" cerrar={() => { if (!cargando) cerrar(); }}>
            <form onSubmit={handleSubmit} className="form-modal">
                <p className="texto-suave">Para cargar una jornada que no fichaste. La aprueba un administrador.</p>

                <label className="campo">
                    <span>Fecha</span>
                    <input className="input" type="date" value={fecha} required
                        onChange={(e) => setFecha(e.target.value)} />
                </label>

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
                        placeholder="¿Por qué falta esta jornada? (ej: me olvidé de marcar)" />
                </label>

                {error && <p className="error">{error}</p>}

                <div className="acciones-modal">
                    <button type="button" className="btn btn-glass" onClick={cerrar} disabled={cargando}>Cancelar</button>
                    <button type="submit" className="btn btn-primario" disabled={cargando}>
                        {cargando ? "Enviando..." : "Enviar solicitud"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default FormSolicitarJornada;