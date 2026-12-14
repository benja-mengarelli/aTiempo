import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useDialogo } from "../../context/DialogoContext";

// Reemplaza el patrón `alert(...); return <Navigate/>` dentro del render:
// redirige y avisa con un toast (desde un efecto, no durante el render).
export default function Redirigir({ to, mensaje, tipo = "error" }) {
    const { notificar } = useDialogo();

    useEffect(() => {
        if (mensaje) notificar(mensaje, tipo);
        // solo al montar
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return <Navigate to={to} replace />;
}
