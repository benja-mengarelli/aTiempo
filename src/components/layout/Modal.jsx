import { useEffect } from "react";
import { createPortal } from "react-dom";

// claseFondo: clase extra para el fondo (ej. "modal-dialogo", que queda por
// encima de cualquier otro modal abierto).
export default function Modal({ titulo, cerrar, grande = false, claseFondo = "", children }) {
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && cerrar();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [cerrar]);

    return createPortal(
        <div className={`modal-fondo ${claseFondo}`} onClick={cerrar}>
            <div className={`modal ${grande ? "modal-grande" : ""}`} role="dialog" aria-modal="true"
                aria-label={titulo} onClick={(e) => e.stopPropagation()}>
                <h3>{titulo}</h3>
                {children}
            </div>
        </div>,
        document.body
    );
}
