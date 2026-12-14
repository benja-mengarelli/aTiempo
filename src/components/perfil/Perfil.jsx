import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useDialogo } from "../../context/DialogoContext";
import PantallaCarga from "../layout/PantallaCarga";
import InputPassword from "../layout/InputPassword";
import useTema from "../../hooks/useTema";
import { borrarCacheJornadas } from "../../services/jornadasCache";
import {
    actualizarNombreUsuario,
    actualizarNombreEmpresa,
    cambiarEmail,
    cambiarPassword,
    mensajeErrorAuth,
} from "../../services/perfil.service";

const NOMBRE_MAX = 8; // mismo límite que en el registro

// Estado común de cada formulario: guardando + error propio
function useAccion() {
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState("");

    const ejecutar = async (accion) => {
        setGuardando(true);
        setError("");
        try {
            await accion();
            return true;
        } catch (e) {
            console.error(e);
            setError(mensajeErrorAuth(e));
            return false;
        } finally {
            setGuardando(false);
        }
    };

    return { guardando, error, setError, ejecutar };
}

// ------------------------------------------------------------------
function SeccionNombre() {
    const { user, datos, empresas, refrescarUsuario } = useAuth();
    const { notificar } = useDialogo();
    const [nombre, setNombre] = useState(datos?.nombre || "");
    const { guardando, error, setError, ejecutar } = useAccion();

    const limpio = nombre.trim();
    const sinCambios = limpio === (datos?.nombre || "");

    const guardar = async (e) => {
        e.preventDefault();
        if (!limpio) return setError("El nombre no puede quedar vacío.");
        const ok = await ejecutar(async () => {
            await actualizarNombreUsuario(user.uid, limpio, empresas.map((emp) => emp.id));
            await refrescarUsuario();
        });
        if (ok) notificar("Nombre actualizado", "ok");
    };

    return (
        <form className="config-card glass" onSubmit={guardar}>
            <div className="config-card-header">
                <div>
                    <h3>🙂 Tu nombre</h3>
                    <p className="texto-suave">Es el que ven los administradores de tus empresas.</p>
                </div>
            </div>
            <div className="perfil-fila">
                <input className="input" value={nombre} maxLength={NOMBRE_MAX} required
                    onChange={(e) => setNombre(e.target.value)} aria-label="Nombre" />
                <button className="btn btn-primario" disabled={guardando || sinCambios}>
                    {guardando ? "Guardando..." : "Guardar"}
                </button>
            </div>
            {error && <p className="error">{error}</p>}
        </form>
    );
}

// ------------------------------------------------------------------
function FilaEmpresa({ empresa }) {
    const { refrescarUsuario } = useAuth();
    const { notificar } = useDialogo();
    const [nombre, setNombre] = useState(empresa.nombre || "");
    const { guardando, error, setError, ejecutar } = useAccion();

    const limpio = nombre.trim();

    const guardar = async (e) => {
        e.preventDefault();
        if (!limpio) return setError("El nombre no puede quedar vacío.");
        const ok = await ejecutar(async () => {
            await actualizarNombreEmpresa(empresa.id, limpio);
            await refrescarUsuario();
        });
        if (ok) notificar("Nombre de la empresa actualizado", "ok");
    };

    return (
        <form onSubmit={guardar} className="perfil-empresa">
            <div className="perfil-fila">
                <input className="input" value={nombre} required aria-label={`Nombre de ${empresa.nombre}`}
                    onChange={(e) => setNombre(e.target.value)} />
                <button className="btn btn-primario" disabled={guardando || limpio === empresa.nombre}>
                    {guardando ? "Guardando..." : "Guardar"}
                </button>
            </div>
            <small className="texto-suave">Código de la empresa: {empresa.id} (no cambia)</small>
            {error && <p className="error">{error}</p>}
        </form>
    );
}

function SeccionEmpresas() {
    const { empresas } = useAuth();
    const administradas = empresas.filter((e) => e.rol === "admin");
    if (administradas.length === 0) return null;

    return (
        <section className="config-card glass">
            <div className="config-card-header">
                <div>
                    <h3>🏢 Empresas que administrás</h3>
                    <p className="texto-suave">El nuevo nombre lo ven todos los miembros.</p>
                </div>
            </div>
            {administradas.map((e) => <FilaEmpresa key={e.id} empresa={e} />)}
        </section>
    );
}

// ------------------------------------------------------------------
function SeccionEmail() {
    const { user, emailVerificado } = useAuth();
    const { alerta } = useDialogo();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const { guardando, error, setError, ejecutar } = useAccion();

    const guardar = async (e) => {
        e.preventDefault();
        const nuevo = email.trim();
        if (nuevo.toLowerCase() === user.email?.toLowerCase()) {
            return setError("Ese ya es tu mail actual.");
        }
        const ok = await ejecutar(() => cambiarEmail(password, nuevo));
        if (ok) {
            setEmail("");
            setPassword("");
            alerta(
                `Te mandamos un link a ${nuevo}.\nEl cambio se aplica cuando lo confirmes desde ese mail. Hasta entonces seguís entrando con ${user.email}.`,
                { titulo: "Revisá tu mail" }
            );
        }
    };

    return (
        <form className="config-card glass" onSubmit={guardar}>
            <div className="config-card-header">
                <div>
                    <h3>✉️ Mail</h3>
                    <p className="texto-suave">Actual: <strong>{user.email}</strong></p>
                </div>
                <span className={`chip ${emailVerificado ? "chip-ok" : "chip-error"}`}>
                    {emailVerificado ? "Verificado" : "Sin verificar"}
                </span>
            </div>
            <label className="campo">
                <span>Mail nuevo</span>
                <input className="input" type="email" value={email} required autoComplete="email"
                    onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="campo">
                <span>Contraseña actual (para confirmar)</span>
                <InputPassword className="input" value={password} required autoComplete="current-password"
                    onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="acciones-modal">
                <button className="btn btn-primario" disabled={guardando}>
                    {guardando ? "Enviando..." : "Cambiar mail"}
                </button>
            </div>
        </form>
    );
}

// ------------------------------------------------------------------
function SeccionPassword() {
    const { notificar } = useDialogo();
    const [actual, setActual] = useState("");
    const [nueva, setNueva] = useState("");
    const [repetida, setRepetida] = useState("");
    const { guardando, error, setError, ejecutar } = useAccion();

    const guardar = async (e) => {
        e.preventDefault();
        if (nueva.length < 6) return setError("La contraseña nueva tiene que tener al menos 6 caracteres.");
        if (nueva !== repetida) return setError("Las contraseñas nuevas no coinciden.");
        if (nueva === actual) return setError("La contraseña nueva es igual a la actual.");

        const ok = await ejecutar(() => cambiarPassword(actual, nueva));
        if (ok) {
            setActual("");
            setNueva("");
            setRepetida("");
            notificar("Contraseña actualizada", "ok");
        }
    };

    return (
        <form className="config-card glass" onSubmit={guardar}>
            <div className="config-card-header">
                <div>
                    <h3>🔒 Contraseña</h3>
                    <p className="texto-suave">Mínimo 6 caracteres.</p>
                </div>
            </div>
            <label className="campo">
                <span>Contraseña actual</span>
                <InputPassword className="input" value={actual} required autoComplete="current-password"
                    onChange={(e) => setActual(e.target.value)} />
            </label>
            <div className="campos-fila">
                <label className="campo">
                    <span>Nueva</span>
                    <InputPassword className="input" value={nueva} required minLength={6} autoComplete="new-password"
                        onChange={(e) => setNueva(e.target.value)} />
                </label>
                <label className="campo">
                    <span>Repetir nueva</span>
                    <InputPassword className="input" value={repetida} required minLength={6} autoComplete="new-password"
                        onChange={(e) => setRepetida(e.target.value)} />
                </label>
            </div>
            {error && <p className="error">{error}</p>}
            <div className="acciones-modal">
                <button className="btn btn-primario" disabled={guardando}>
                    {guardando ? "Guardando..." : "Cambiar contraseña"}
                </button>
            </div>
        </form>
    );
}

// ------------------------------------------------------------------
function SeccionTema() {
    const { oscuro, setOscuro } = useTema();

    return (
        <section className="config-card glass">
            <div className="config-card-header">
                <div>
                    <h3>🌓 Tema</h3>
                    <p className="texto-suave">Se guarda en este dispositivo.</p>
                </div>
                <label className="switch">
                    <input type="checkbox" checked={oscuro} onChange={(e) => setOscuro(e.target.checked)} />
                    <span className="switch-pista" aria-hidden="true" />
                    <span className="switch-texto">{oscuro ? "🌙 Oscuro" : "☀️ Claro"}</span>
                </label>
            </div>
        </section>
    );
}

// ------------------------------------------------------------------
// Las jornadas se guardan en el dispositivo y solo se baja lo que cambió
// (services/jornadasCache.js). Esto fuerza una descarga completa, por si
// algo se ve desactualizado.
function SeccionDatos() {
    const { notificar } = useDialogo();
    const [borrando, setBorrando] = useState(false);

    const recargar = async () => {
        setBorrando(true);
        await borrarCacheJornadas();
        setBorrando(false);
        notificar("Listo: las horas se vuelven a descargar al abrirlas", "ok");
    };

    return (
        <section className="config-card glass">
            <div className="config-card-header">
                <div>
                    <h3>💾 Datos guardados</h3>
                    <p className="texto-suave">
                        Tus horas quedan guardadas en este dispositivo y solo se descarga lo nuevo.
                        Si ves algo desactualizado, forzá una descarga completa.
                    </p>
                </div>
            </div>
            <div className="acciones-modal">
                <button type="button" className="btn btn-glass" onClick={recargar} disabled={borrando}>
                    {borrando ? "Borrando..." : "Volver a descargar todo"}
                </button>
            </div>
        </section>
    );
}

// ------------------------------------------------------------------
export default function Perfil() {
    const { user, cargando } = useAuth();

    if (cargando) return <PantallaCarga />;
    if (!user) return <Navigate to="/login" replace />;

    return (
        <div className="configuracion-empresa perfil">
            <header className="config-header">
                <h2 className="titulo-pantalla">Perfil</h2>
            </header>
            <div className="config-form">
                <SeccionNombre />
                <SeccionEmpresas />
                <SeccionEmail />
                <SeccionPassword />
                <SeccionTema />
                <SeccionDatos />
            </div>
        </div>
    );
}
