import { useState } from "react";

// <input type="password"> con botón para mostrar/ocultar la contraseña.
// Acepta las mismas props que un input (value, onChange, required, etc.).
export default function InputPassword({ className = "", ...props }) {
    const [visible, setVisible] = useState(false);

    return (
        <div className="input-password">
            <input {...props} className={className} type={visible ? "text" : "password"} />
            <button
                type="button"
                className="ver-password"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={visible}
                title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
                {visible ? "🙈" : "👁️"}
            </button>
        </div>
    );
}
