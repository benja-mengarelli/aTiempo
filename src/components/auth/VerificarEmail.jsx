import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useDialogo } from "../../context/DialogoContext";

// Botones "Reenviar mail" / "Ya lo verifiqué". `cerrar` es opcional y
// `textoCerrar` permite usarlo como "Salir" en la pantalla completa.
export function AvisoVerificacion({ email, cerrar, textoCerrar = "Cerrar", texto }) {
    const { refrescarVerificacion, reenviarVerificacion } = useAuth();
    const { notificar } = useDialogo();
    const [ocupado, setOcupado] = useState(false);

    const yaVerifique = async () => {
        setOcupado(true);
        try {
            const ok = await refrescarVerificacion();
            notificar(ok ? "Email verificado" : "Todavía no figura verificado. Revisá el link del mail.", ok ? "ok" : "aviso");
        } catch {
            notificar("No se pudo comprobar. Probá de nuevo.", "error");
        } finally {
            setOcupado(false);
        }
    };

    const reenviar = async () => {
        setOcupado(true);
        try {
            await reenviarVerificacion();
            notificar("Te reenviamos el mail de verificación", "ok");
        } catch (e) {
            notificar(e.code === "auth/too-many-requests"
                ? "Ya te mandamos uno hace poco. Esperá unos minutos."
                : "No se pudo enviar el mail.", "error");
        } finally {
            setOcupado(false);
        }
    };

    return (
        <>
            <p className="texto-suave">
                {texto || "Para unirte a una empresa primero verificá tu email."} Te mandamos un link a <strong>{email}</strong> (revisá spam).
            </p>
            <div className="acciones-modal">
                {cerrar && <button type="button" className="btn btn-glass" onClick={cerrar}>{textoCerrar}</button>}
                <button type="button" className="btn btn-glass" onClick={reenviar} disabled={ocupado}>Reenviar mail</button>
                <button type="button" className="btn btn-primario" onClick={yaVerifique} disabled={ocupado}>
                    {ocupado ? "..." : "Ya lo verifiqué"}
                </button>
            </div>
        </>
    );
}

// Cuenta nueva sin verificar: no tiene users/{uid} todavía (se crea al
// verificar), así que no puede usar nada de la app. Ver App.jsx.
export default function PantallaVerificarEmail() {
    const { user, logout } = useAuth();

    return (
        <div className="modal-fondo">
            <div className="modal-caja verificar-email">
                <h2>📧 Verificá tu email</h2>
                <AvisoVerificacion
                    email={user?.email}
                    texto="Para empezar a usar A-Tiempo confirmá tu email con el link que te mandamos."
                    cerrar={logout}
                    textoCerrar="Salir"
                />
            </div>
        </div>
    );
}
