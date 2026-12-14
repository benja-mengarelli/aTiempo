import { useEffect, useState } from "react";
import { useJornadaActiva } from "../../context/jornadaContext";
import { useAuth } from "../../context/AuthContext";
import { useDialogo } from "../../context/DialogoContext";
import Icono from "../layout/Icono";
import PantallaCarga from "../layout/PantallaCarga";
import FormSolicitarJornada from "./FormSolicitarJornada";
import FormEditarJornada from "./FormEditarJornada";
import FormEliminarJornada from "./FormEliminarJornada";
import { crearPeticion, idPeticion } from "../../services/peticiones.service";
import { usePeticionesUsuario } from "./UsePeticionesUser";
import { formatearCronometro } from "../../helpers/time.helpers";
import { segundosTrabajados } from "../../helpers/jornada.helpers";

const TEXTO_ENVIADA = {
    agregar: "Solicitud de jornada enviada",
    editar: "Pedido de edición enviado",
    eliminar: "Pedido de eliminación enviado",
};

export default function User() {
    const {
        jornadaActiva,
        yaFichoHoy,
        cantidadHoy,
        maxPorDia,
        cargando,
        procesando,
        cargandoConfiguracion,
        iniciarJornada,
        pausarJornada,
        reanudarJornada,
        finalizarJornada,
    } = useJornadaActiva();
    const { user, datos, empresaActivaId } = useAuth();
    const { confirmar, notificar } = useDialogo();

    const [mostrarFormSolicitar, setMostrarFormSolicitar] = useState(false);
    const [mostrarFormEditar, setMostrarFormEditar] = useState(false);
    const [mostrarFormEliminar, setMostrarFormEliminar] = useState(false);
    const { peticiones, contarPorTipo } = usePeticionesUsuario(empresaActivaId, user?.uid);

    // Si ya hay una petición pendiente sobre lo mismo (misma jornada, o
    // mismo día para "agregar"), la nueva la reemplaza: avisamos antes.
    // Usa las peticiones ya escuchadas en vivo, sin lecturas extra.
    //
    // Devuelve la promesa (el form hace `await guardar(...)` y si Firestore
    // falla muestra el error), o false si el usuario cancela el reemplazo
    // (el form queda abierto).
    const enviarPeticion = async (tipo, datosPeticion) => {
        const id = idPeticion(user.uid, tipo, datosPeticion);
        const existente = peticiones.find((p) => p.id === id);
        if (existente) {
            const detalle = tipo === "agregar"
                ? `Ya pedistE una el ${datosPeticion.fecha}.`
                : `Ya tenés una petición para ${existente.tipo} esta jornada.`;
            const reemplazar = await confirmar(`${detalle}\n¿Reemplazarla por esta nueva?`, {
                titulo: "Petición pendiente",
                textoConfirmar: "Reemplazar",
            });
            if (!reemplazar) return false;
        }
        await crearPeticion(empresaActivaId, user.uid, datos.nombre, tipo, datosPeticion);
        notificar(TEXTO_ENVIADA[tipo], "ok");
        return true;
    };

    const solicitarJornada = ({ fecha, payload, mensaje }) =>
        enviarPeticion("agregar", { fecha, payload, mensaje });

    const editarJornada = ({ fecha, jornadaId, payload, mensaje }) =>
        enviarPeticion("editar", { fecha, jornadaId, payload, mensaje });

    const eliminarJornada = ({ fecha, jornadaId, mensaje }) =>
        enviarPeticion("eliminar", { fecha, jornadaId, mensaje });

    // ---- Cronómetro: tiempo trabajado sin contar las pausas ----
    const pausada = Boolean(jornadaActiva?.pausada);
    const corriendo = Boolean(jornadaActiva) && !pausada;
    const [ahora, setAhora] = useState(() => Date.now());

    useEffect(() => {
        // En pausa (o sin jornada) el tiempo no avanza: no hace falta el tick.
        // Igual se toma "ahora" una vez, para mostrar el valor al pausar.
        const tick = () => setAhora(Date.now());
        const primero = setTimeout(tick, 0);
        if (!corriendo) return () => clearTimeout(primero);

        const intervalo = setInterval(tick, 1000);
        return () => {
            clearTimeout(primero);
            clearInterval(intervalo);
        };
    }, [corriendo, jornadaActiva?.id]);

    const segundos = jornadaActiva ? segundosTrabajados(jornadaActiva, ahora) : 0;

    if (cargando || procesando || cargandoConfiguracion) return <PantallaCarga />;

    const ocupado = cargando || procesando || cargandoConfiguracion;

    const tituloFichaje = jornadaActiva
        ? (pausada ? "Jornada en pausa" : "Jornada corriendo")
        : yaFichoHoy
            ? "Jornadas registradas"
            : cantidadHoy > 0 ? "Iniciar otra" : "Iniciar jornada";

    // Debajo del botón: el cronómetro, o en qué quedó el día
    const textoFichaje = jornadaActiva
        ? formatearCronometro(segundos)
        : yaFichoHoy
            ? "¿Necesitás otra? Usa \"Agregar solicitud\""
            : cantidadHoy > 0
                ? `Ya registraste ${cantidadHoy} hoy · Máx. ${maxPorDia}`
                : formatearCronometro(0);

    return (
        <div className="manejo-jornada" >
            {/* La card es la misma de siempre (título, botón grande, tiempo);
                con la jornada iniciada, Pausar/Reanudar aparece DEBAJO */}
            <div className="bloque-fichaje">
                <div className={`arrancar-jornada ${jornadaActiva ? (pausada ? "en-pausa" : "en-curso") : ""}`}>
                    <h2>{tituloFichaje}</h2>

                    {jornadaActiva ? (
                        <button onClick={finalizarJornada} disabled={ocupado}>
                            ⏹️Finalizar
                        </button>
                    ) : (
                        <button onClick={iniciarJornada} disabled={ocupado}>
                            {yaFichoHoy ? "✅Registrada" : <><Icono nombre="boton-de-inicio" tamano={72} /><span>Iniciar</span></>}
                        </button>
                    )}

                    <p>{textoFichaje}</p>
                </div>

                {jornadaActiva && (
                    <button
                        className={`btn-pausa ${pausada ? "reanudar" : ""}`}
                        onClick={pausada ? reanudarJornada : pausarJornada}
                        disabled={ocupado}
                    >
                        {pausada ? "▶️ Reanudar" : "⏸️ Pausar"}
                    </button>
                )}
            </div>

            <div className="solicitar-jornada">
                <h2>
                    {jornadaActiva ? "Ya hay una en curso" : "Solicitar jornada"}
                </h2>
                <button
                    onClick={() => setMostrarFormSolicitar(true)}
                    disabled={ocupado || Boolean(jornadaActiva) || mostrarFormEditar || mostrarFormEliminar}
                    style={{ backgroundColor: "#09a5e785" }}
                >
                    {jornadaActiva ? "⛔Finalizar activa" : <><Icono nombre="agregar" tamano={48} /><span>Agregar solicitud</span></>}
                </button>
                <p>
                    {"Pendientes de aprobar: " + contarPorTipo("agregar")}
                </p>
            </div>

            <div className="modificar-jornada">
                <h2>
                    {"Modificar jornada"}
                </h2>
                <button
                    onClick={() => setMostrarFormEditar(true)}
                    disabled={ocupado || Boolean(jornadaActiva) || mostrarFormSolicitar || mostrarFormEliminar}
                    style={{ backgroundColor: "#110a9785" }}
                >
                    {jornadaActiva ? "⛔Finalizar activa" : <><Icono nombre="editar" tamano={48} /><span>Modificar jornada</span></>}
                </button>
                <p>
                    {"Pendientes de aprobar: " + contarPorTipo("editar")}
                </p>
            </div>

            <div className="borrar-jornada">
                <h2>
                    {"Borrar jornada"}
                </h2>
                <button
                    onClick={() => setMostrarFormEliminar(true)}
                    disabled={ocupado || Boolean(jornadaActiva) || mostrarFormSolicitar || mostrarFormEditar}
                    style={{ backgroundColor: "#ff4d4d85" }}
                >
                    {jornadaActiva ? "⛔Finalizar activa" : <><Icono nombre="borrar" tamano={48} /><span>Borrar jornada</span></>}
                </button>
                <p>
                    {"Pendientes de aprobar: " + contarPorTipo("eliminar")}
                </p>
            </div>
            {mostrarFormSolicitar && <FormSolicitarJornada guardar={solicitarJornada} cerrar={() => setMostrarFormSolicitar(false)} />}
            {mostrarFormEditar && <FormEditarJornada guardar={editarJornada} cerrar={() => setMostrarFormEditar(false)} />}
            {mostrarFormEliminar && <FormEliminarJornada guardar={eliminarJornada} cerrar={() => setMostrarFormEliminar(false)} />}
        </div>
    );
}
