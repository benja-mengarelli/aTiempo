import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import Icono from "./Icono";

// Ícono + palabra chica debajo (afuera del componente: si se define
// adentro, React lo trata como un componente nuevo en cada render)
function Item({ icono, texto }) {
    return (
        <>
            <span className="navbar-icono" aria-hidden="true">{icono}</span>
            <span className="navbar-texto">{texto}</span>
        </>
    );
}

export default function Navbar() {
    // empresaNavegacionId/rolNavegacion: la empresa actual o la última visitada,
    // así en /perfil siguen apareciendo inicio/config/horas.
    const { user, datos, logout, empresaNavegacionId: empresaId, rolNavegacion: rol } = useAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const rutaHome = `/empresas/${empresaId}`;

    //! Píldora animada
    const linksRef = useRef(null);
    const [pill, setPill] = useState({ left: 0, width: 0, visible: false, lista: false });

    const medirPill = () => {
        const activo = linksRef.current?.querySelector(".navbar-link.activo");
        if (!activo) {
            setPill((p) => ({ ...p, visible: false }));
            return;
        }
        setPill((p) => ({
            left: activo.offsetLeft,
            width: activo.offsetWidth,
            visible: true,
            lista: p.visible || p.lista, // anima solo después de la primera posición
        }));
    };

    // useLayoutEffect: mide antes del paint, evita parpadeo
    useLayoutEffect(() => {
        medirPill();
    }, [pathname, rol, empresaId, datos?.nombre]);

    useEffect(() => {
        window.addEventListener("resize", medirPill);
        return () => window.removeEventListener("resize", medirPill);
    }, []);

    //! Cerrar sesión (antes había un Link dentro de un button, que es HTML inválido)
    const handleLogout = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const claseLink = ({ isActive }) => `navbar-link ${isActive ? "activo" : ""}`;

    return (
        <div className="caja-navbar">
            <nav className="navbar glass">
                <div className="navbar-links" ref={linksRef}>
                    <span
                        className={`navbar-pill ${pill.lista ? "animar" : ""}`}
                        style={{
                            transform: `translateX(${pill.left}px)`,
                            width: pill.width,
                            opacity: pill.visible ? 1 : 0,
                        }}
                    />

                    <NavLink to="/empresas" end className={claseLink}>
                        <Item icono={<Icono nombre="empresas" tamano={22} />} texto="empresas" />
                    </NavLink>

                    {empresaId && (
                        <NavLink to={rutaHome} end className={claseLink}>
                            <Item icono={<Icono nombre="home" tamano={22} />} texto="inicio" />
                        </NavLink>
                    )}

                    {rol === "admin" && empresaId && (
                        <NavLink to={`/empresas/${empresaId}/admin/configuracion`} className={claseLink}>
                            <Item icono="⚙️" texto="config" />
                        </NavLink>
                    )}

                    {rol === "usuario" && empresaId && (
                        <NavLink to={`/empresas/${empresaId}/user/misHoras/${user.uid}`} className={claseLink}>
                            <Item icono={<Icono nombre="calendario" tamano={22} />} texto="horas" />
                        </NavLink>
                    )}

                    <NavLink to="/perfil" className={claseLink}>
                        <Item icono={<Icono nombre="perfil" tamano={22} />} texto="perfil" />
                    </NavLink>
                </div>

                <div className="navbar-acciones">
                    <button className="navbar-btn navbar-salir" onClick={handleLogout} aria-label="Cerrar sesión">
                        <Item icono={<Icono nombre="cerrar-sesion" tamano={22} />} texto="salir" />
                    </button>
                </div>
            </nav>
        </div>
    );
}
