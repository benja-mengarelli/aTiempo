import { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useJornadaActiva } from "../../context/jornadaContext";
import { useDialogo } from "../../context/DialogoContext";
import PantallaCarga from "../layout/PantallaCarga";
import MapaSeleccionCoordenadas from "../layout/MapaSeleccionCoordenedas";
import { CONFIG_DEFAULT } from "../../constants/configuracionEmpresa";
import { obtenerUbicacion } from "../../helpers/geoLocation.helpers";
import { contabilizarHoras, formatearHorasDecimal } from "../../helpers/time.helpers";

const OPCIONES_REDONDEO = [
    { valor: 0, label: "Exacto" },
    { valor: 15, label: "15 min" },
    { valor: 30, label: "30 min" },
];
const RANGOS_RAPIDOS = [100, 200, 500, 1000];
const RANGO_SLIDER_MAX = 2000;
const CENTRO_CORDOBA = { latitud: -31.4201, longitud: -64.1888 };

// Ejemplo para explicar el redondeo: una jornada de 7h 10m
const SEGUNDOS_EJEMPLO = 7 * 3600 + 10 * 60;

export default function Configuracion() {
    const { empresaActivaId, cargando: cargandoAuth } = useAuth();
    // Misma instancia que usa el fichaje: al guardar, se actualiza para todos.
    // configuracion ya viene combinada con CONFIG_DEFAULT (nunca null).
    const { configuracion, cargandoConfiguracion, actualizarConfiguracionEmpresa } = useJornadaActiva();
    const { notificar } = useDialogo();

    const [validarUbicacion, setValidarUbicacion] = useState(false);
    const [latitud, setLatitud] = useState(CENTRO_CORDOBA.latitud);
    const [longitud, setLongitud] = useState(CENTRO_CORDOBA.longitud);
    const [rangoMetros, setRangoMetros] = useState(CONFIG_DEFAULT.rangoMetros);
    const [redondeoMinutos, setRedondeoMinutos] = useState(CONFIG_DEFAULT.redondeoMinutos);
    const [minimoHS, setMinimoHS] = useState(CONFIG_DEFAULT.minimoHS);
    const [guardando, setGuardando] = useState(false);
    const [buscandoUbicacion, setBuscandoUbicacion] = useState(false);
    // El mapa solo se centra al montarse (para no saltar al arrastrar el pin):
    // cambiar la key lo vuelve a montar centrado en la ubicación nueva.
    const [versionMapa, setVersionMapa] = useState(0);
    const [error, setError] = useState("");

    // Sincronizamos el form con lo guardado (al entrar, o después de guardar).
    useEffect(() => {
        const coords = configuracion.coordenadas;
        setValidarUbicacion(Boolean(coords));
        // Sin coordenadas todavía: el mapa arranca centrado en Córdoba.
        setLatitud(coords?.latitud ?? CENTRO_CORDOBA.latitud);
        setLongitud(coords?.longitud ?? CENTRO_CORDOBA.longitud);
        setRedondeoMinutos(configuracion.redondeoMinutos);
        setRangoMetros(configuracion.rangoMetros);
        setMinimoHS(configuracion.minimoHS);
    }, [configuracion]);

    if (cargandoAuth || cargandoConfiguracion) return <PantallaCarga />;

    if (!empresaActivaId) {
        return <p className="vacio">No pertenecés a ninguna empresa todavía.</p>;
    }

    // ---- ¿Hay cambios sin guardar? ----
    const guardadas = configuracion.coordenadas;
    const hayCambios =
        validarUbicacion !== Boolean(guardadas) ||
        (validarUbicacion && (latitud !== guardadas?.latitud || longitud !== guardadas?.longitud)) ||
        Number(rangoMetros) !== configuracion.rangoMetros ||
        Number(redondeoMinutos) !== configuracion.redondeoMinutos ||
        Number(minimoHS) !== configuracion.minimoHS;

    const usarMiUbicacion = async () => {
        setBuscandoUbicacion(true);
        setError("");
        try {
            const pos = await obtenerUbicacion();
            setLatitud(pos.coords.latitude);
            setLongitud(pos.coords.longitude);
            setValidarUbicacion(true);
            setVersionMapa((v) => v + 1);
        } catch (e) {
            console.error("No se pudo obtener la ubicación", e);
            setError("No se pudo obtener tu ubicación. Revisá los permisos del navegador.");
        } finally {
            setBuscandoUbicacion(false);
        }
    };

    const handleGuardar = async (e) => {
        e.preventDefault();
        setError("");

        const rango = Number(rangoMetros);
        const minimo = Number(minimoHS);
        if (validarUbicacion && (!Number.isFinite(rango) || rango < 10)) {
            setError("El rango tiene que ser de al menos 10 metros.");
            return;
        }
        if (!Number.isFinite(minimo) || minimo < 0 || minimo > 8) {
            setError("El mínimo de horas tiene que estar entre 0 y 8.");
            return;
        }

        setGuardando(true);
        try {
            await actualizarConfiguracionEmpresa({
                // sin validación = sin coordenadas (igual que una empresa nueva)
                coordenadas: validarUbicacion ? { latitud: Number(latitud), longitud: Number(longitud) } : null,
                rangoMetros: rango,
                redondeoMinutos: Number(redondeoMinutos),
                minimoHS: minimo,
            });
            notificar("Configuración guardada", "ok");
        } catch (err) {
            console.error("Error al guardar configuración", err);
            setError("No se pudo guardar la configuración. Probá de nuevo.");
            notificar("No se pudo guardar la configuración", "error");
        } finally {
            setGuardando(false);
        }
    };

    const ejemploRedondeado = contabilizarHoras(SEGUNDOS_EJEMPLO, Number(redondeoMinutos), 0);

    return (
        <div className="configuracion-empresa">
            <header className="config-header">
                <h2 className="titulo-pantalla">Configuración</h2>
                {configuracion.nombre && <p className="texto-suave">{configuracion.nombre}</p>}
            </header>

            <form onSubmit={handleGuardar} className="config-form">

                {/* ---------------- Ubicación ---------------- */}
                <section className="config-card glass config-ubicacion">
                    <div className="config-card-header">
                        <div>
                            <h3>📍 Ubicación de fichaje</h3>
                            <p className="texto-suave">
                                Al iniciar, pausar y finalizar se compara la ubicación del usuario con este punto.
                            </p>
                        </div>
                        <label className="switch">
                            <input type="checkbox" checked={validarUbicacion}
                                onChange={(e) => setValidarUbicacion(e.target.checked)} />
                            <span className="switch-pista" aria-hidden="true" />
                            <span className="switch-texto">{validarUbicacion ? "Activa" : "Desactivada"}</span>
                        </label>
                    </div>

                    {validarUbicacion ? (
                        <>
                            <MapaSeleccionCoordenadas
                                key={versionMapa}
                                rangoMetros={Number(rangoMetros)}
                                latitud={latitud}
                                longitud={longitud}
                                onCambiarPosicion={(lat, lng) => {
                                    setLatitud(lat);
                                    setLongitud(lng);
                                }}
                            />
                            <div className="config-mapa-pie">
                                <small>Tocá el mapa o arrastrá el pin · {latitud.toFixed(5)}, {longitud.toFixed(5)}</small>
                                <button type="button" className="btn btn-glass btn-chico"
                                    onClick={usarMiUbicacion} disabled={buscandoUbicacion}>
                                    {buscandoUbicacion ? "Buscando..." : "🎯 Usar mi ubicación actual"}
                                </button>
                            </div>

                            <div className="config-campo">
                                <div className="config-campo-titulo">
                                    <span>Rango permitido</span>
                                    <strong>{Number(rangoMetros) >= 1000
                                        ? `${(Number(rangoMetros) / 1000).toLocaleString("es-AR")} km`
                                        : `${rangoMetros} m`}</strong>
                                </div>
                                <input type="range" className="slider" min={50} max={RANGO_SLIDER_MAX} step={50}
                                    value={Math.min(Number(rangoMetros) || 0, RANGO_SLIDER_MAX)}
                                    onChange={(e) => setRangoMetros(Number(e.target.value))} />
                                <div className="chips-rapidos">
                                    {RANGOS_RAPIDOS.map((r) => (
                                        <button type="button" key={r}
                                            className={`pill ${Number(rangoMetros) === r ? "activo" : ""}`}
                                            onClick={() => setRangoMetros(r)}>
                                            {r >= 1000 ? `${r / 1000} km` : `${r} m`}
                                        </button>
                                    ))}
                                    <input className="input input-chico" type="number" min={10}
                                        value={rangoMetros} aria-label="Rango en metros"
                                        onChange={(e) => setRangoMetros(e.target.value)} />
                                </div>
                            </div>
                        </>
                    ) : (
                        <p className="config-aviso">
                            Sin validación: se puede fichar desde cualquier lugar. Activala para elegir el punto en el mapa.
                        </p>
                    )}
                </section>

                {/* ---------------- Cálculo de horas ---------------- */}
                <section className="config-card glass">
                    <div className="config-card-header">
                        <div>
                            <h3>⏱️ Cálculo de horas</h3>
                            <p className="texto-suave">Cómo se cuenta la duración de cada jornada.</p>
                        </div>
                    </div>

                    <div className="config-campo">
                        <div className="config-campo-titulo"><span>Redondeo</span></div>
                        <div className="segmentado config-segmentado"
                            style={{ "--i": OPCIONES_REDONDEO.findIndex((o) => o.valor === Number(redondeoMinutos)), "--n": OPCIONES_REDONDEO.length }}>
                            <span className="segmentado-thumb" />
                            {OPCIONES_REDONDEO.map((o) => (
                                <button type="button" key={o.valor}
                                    className={`segmentado-btn ${Number(redondeoMinutos) === o.valor ? "activo" : ""}`}
                                    onClick={() => setRedondeoMinutos(o.valor)}>
                                    {o.label}
                                </button>
                            ))}
                        </div>
                        <small className="config-ejemplo">
                            Ej: una jornada de 7h 10m cuenta como <strong>{formatearHorasDecimal(ejemploRedondeado)}</strong>
                            {Number(redondeoMinutos) > 0 && " (redondea para arriba)"}
                        </small>
                    </div>

                    <div className="config-campo">
                        <div className="config-campo-titulo">
                            <span>Mínimo por jornada</span>
                            <strong>{Number(minimoHS) > 0 ? formatearHorasDecimal(Number(minimoHS)) : "Sin mínimo"}</strong>
                        </div>
                        <div className="stepper">
                            <button type="button" className="btn btn-glass btn-chico" aria-label="Restar media hora"
                                onClick={() => setMinimoHS((m) => Math.max(0, Number(m) - 0.5))}>−</button>
                            <input className="input input-chico" type="number" min={0} max={8} step={0.5}
                                value={minimoHS} aria-label="Mínimo de horas"
                                onChange={(e) => setMinimoHS(e.target.value)} />
                            <button type="button" className="btn btn-glass btn-chico" aria-label="Sumar media hora"
                                onClick={() => setMinimoHS((m) => Math.min(8, Number(m) + 0.5))}>+</button>
                        </div>
                        <small className="texto-suave">Si una jornada dura menos, se cuenta este mínimo (0 a 8 hs).</small>
                    </div>
                </section>

                {/* ---------------- Guardar ---------------- */}
                <div className={`config-guardar glass ${hayCambios ? "con-cambios" : ""}`}>
                    <span>
                        {error
                            ? <span className="error">{error}</span>
                            : hayCambios ? "Tenés cambios sin guardar" : "Todo guardado ✓"}
                    </span>
                    <button type="submit" className="btn btn-primario" disabled={guardando || !hayCambios}>
                        {guardando ? "Guardando..." : "Guardar cambios"}
                    </button>
                </div>
            </form>
        </div>
    );
}
