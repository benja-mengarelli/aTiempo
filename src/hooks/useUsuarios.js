import { useEffect, useState } from "react";
import { getUsuarios, desactivarUsuario } from "../services/usuarios.service";
import { useDialogo } from "../context/DialogoContext";

export function useUsuarios(empresaId) {
    const [usuarios, setUsuarios] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(null);
    const { confirmar, notificar } = useDialogo();

    useEffect(() => {
        if (!empresaId) {
            setUsuarios([]);
            setCargando(false);
            return;
        }

        async function cargar() {
            setCargando(true);
            try {
                const data = await getUsuarios(empresaId);
                setUsuarios(data);
            } catch (e) {
                setError("No se pudieron cargar los usuarios")
            } finally {
                setCargando(false)
            }
        }

        cargar();
    }, [empresaId]);

    const eliminarUsuario = async (id, nombre = "este usuario") => {
        const ok = await confirmar(`¿Quitar a ${nombre} de la empresa?`, {
            titulo: "Eliminar usuario",
            textoConfirmar: "Eliminar",
            peligro: true,
        });
        if (!ok) return;

        try {
            await desactivarUsuario(id, empresaId);
            // Ahora es una baja real de la empresa (no un flag): lo sacamos del listado.
            setUsuarios(prev => prev.filter(u => u.id !== id));
            notificar(`${nombre} fue quitado de la empresa`, "ok");
        } catch (e) {
            console.error("Error al eliminar el usuario", e);
            notificar("No se pudo eliminar el usuario", "error");
        }
    };

    return {
        usuarios,
        cargando,
        eliminarUsuario,
        error
    };
}