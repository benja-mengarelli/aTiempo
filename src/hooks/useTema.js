import { useEffect, useState } from "react";

const CLAVE = "theme";

const leerOscuro = () => {
    try {
        return localStorage.getItem(CLAVE) === "dark";
    } catch {
        return false;
    }
};

// Se llama en main.jsx antes del render: el tema se aplica aunque
// ningún componente que use useTema esté montado.
export const aplicarTemaGuardado = () => {
    document.documentElement.classList.toggle("dark-mode", leerOscuro());
};

export default function useTema() {
    const [oscuro, setOscuro] = useState(leerOscuro);

    useEffect(() => {
        document.documentElement.classList.toggle("dark-mode", oscuro);
        try {
            localStorage.setItem(CLAVE, oscuro ? "dark" : "light");
        } catch {
            /* sin storage: el tema dura lo que la pestaña */
        }
    }, [oscuro]);

    return { oscuro, setOscuro, alternar: () => setOscuro((o) => !o) };
}
