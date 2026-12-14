import { useState } from "react"
import { calcularDuracion, cruzaMedianoche, formatearHorasDecimal } from "../../helpers/time.helpers";
import { datosDeFecha, fechaLocal, calcularExpiracion } from "../../helpers/jornada.helpers";
import { Timestamp } from "firebase/firestore";
import Modal from "../layout/Modal";
import { useJornadaActiva } from "../../context/jornadaContext";

const FormAgregarJornada = ({ cerrar, guardar }) => {
    const [fecha, setFecha] = useState("");
    const [inicio, setInicio] = useState("");
    const [fin, setFin] = useState("");
    const [error, setError] = useState("");
    const [cargando, setCargando] = useState(false);
    // Config ya combinada con defaults: nunca es null.
    const { configuracion } = useJornadaActiva();

    const hayRango = Boolean(inicio && fin);
    const duracionPreview = hayRango ? calcularDuracion(inicio, fin, configuracion) : null;
    const terminaAlDiaSiguiente = cruzaMedianoche(inicio, fin);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!fecha || !inicio || !fin) {
            setError("Completar campos")
            return;
        }

        setCargando(true);

        const payload = {
            fecha,
            ...datosDeFecha(fecha),
            activo: false,
            expiracion: Timestamp.fromDate(calcularExpiracion(fechaLocal(fecha))),
            inicio,
            fin,
            duracion: duracionPreview,
            mensaje: "jornada agregada",
        };


        try {
            await guardar(payload);
            cerrar();
        } catch (e) {
            setError("Error al guardar jornada: " + e.message);
        } finally {
            setCargando(false);
        }
    }

    return (
        <Modal titulo="Nueva jornada" cerrar={() => { if (!cargando) cerrar(); }}>
            <form onSubmit={handleSubmit} className="form-modal">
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
                        {terminaAlDiaSiguiente && <small>Termina al día siguiente</small>}
                    </div>
                )}

                {error && <p className="error">{error}</p>}

                <div className="acciones-modal">
                    <button type="button" className="btn btn-glass" onClick={cerrar} disabled={cargando}>
                        Cancelar
                    </button>
                    <button type="submit" className="btn btn-primario" disabled={cargando}>
                        {cargando ? "Guardando..." : "Guardar"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};


export default FormAgregarJornada;