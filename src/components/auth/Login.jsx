import { useState } from "react";
import { login, register, restablecerPassword } from "../../services/auth.service";
import { useDialogo } from "../../context/DialogoContext";
import { useNavigate } from "react-router-dom";
import InputPassword from "../layout/InputPassword";



export default function LoginPopUp() {
    const [modoRegistro, setModoRegistro] = useState(false);
    const navigate = useNavigate();
    const [nombre, setNombre] = useState("");
    const [email, setEmail] = useState("");
    const [pass, setPass] = useState("");
    const [error, setError] = useState(null);
    const [enviandoReset, setEnviandoReset] = useState(false);
    const { alerta } = useDialogo();

    const redirectToLanding = () => {
        navigate("/");
    }

    const hacerLogin = async () => {
        try {
            await login(email, pass);
            redirectToLanding();
        } catch (e) {
            // el error ya se muestra en el form (no hace falta un alert)
            setError("Error al iniciar sesión: " + e.message);
        }
    };

    const hacerRegistro = async () => {
        try {
            await register(nombre.trim(), email, pass);
            redirectToLanding();
        } catch (e) {
            setError("Error al registrar usuario: " + e.message);
        }
    };

    const olvideMiPassword = async () => {
        const mail = email.trim();
        if (!mail) {
            setError("Escribí tu mail arriba y volvé a tocar \"¿Olvidaste tu contraseña?\".");
            return;
        }
        setError(null);
        setEnviandoReset(true);
        try {
            await restablecerPassword(mail);
        } catch (e) {
            if (e.code === "auth/invalid-email") {
                setError("Ese mail no es válido.");
                return;
            }
            // Otros errores no se muestran: no hay que revelar si el mail existe
            console.error("Error al pedir el reseteo", e);
        } finally {
            setEnviandoReset(false);
        }
        alerta(
            `Si ${mail} tiene una cuenta, te llega un mail con un link para elegir una contraseña nueva. Revisá también spam.`,
            { titulo: "Revisá tu mail" }
        );
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        modoRegistro ? hacerRegistro() : hacerLogin();
    };


    return (
        <div className="modal-fondo">
            <div className="modal-caja">
                <div className="header-login">
                    <h2>{modoRegistro ? "Registrarse" : "Iniciar Sesión"}</h2>
                    <button onClick={redirectToLanding}>❌</button>
                </div>

                <form onSubmit={handleSubmit}>
                    {modoRegistro && (
                        <input
                            type="text"
                            placeholder="Nombre"
                            value={nombre}
                            onChange={(e) => setNombre(e.target.value)}
                            required minLength={1} maxLength={8}
                        />
                    )}
                    <input
                        type="email"
                        placeholder="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />

                    <InputPassword
                        placeholder="Contraseña"
                        value={pass}
                        onChange={(e) => setPass(e.target.value)}
                        autoComplete={modoRegistro ? "new-password" : "current-password"}
                        required minLength={6} maxLength={12}
                    />
                    {error && <p className="error">{error}</p>}

                    <button type="submit" className="btn-login">
                        {modoRegistro ? "Crear cuenta" : "Entrar"}
                    </button>
                </form>

                {!modoRegistro && (
                    <button type="button" className="link link-boton" onClick={olvideMiPassword} disabled={enviandoReset}>
                        {enviandoReset ? "Enviando..." : "¿Olvidaste tu contraseña?"}
                    </button>
                )}

                <p className="link" onClick={() => setModoRegistro(!modoRegistro)}>
                    {modoRegistro
                        ? "¿Ya tenés cuenta? Iniciar sesión"
                        : "¿No tenés cuenta? Registrate acá"}
                </p>
            </div>
        </div>
    );
}