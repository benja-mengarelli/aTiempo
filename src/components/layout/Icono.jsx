// Íconos de /public/img. Los de línea negra ("mono") se invierten en modo
// oscuro desde el CSS (.dark-mode .icono-mono); los de color quedan igual.
const MONO = new Set(["home", "empresas", "calendario", "perfil", "cerrar-sesion", "seleccionar"]);

export default function Icono({ nombre, tamano = 24, className = "" }) {
    return (
        <img
            src={`/img/${nombre}.webp`}
            alt=""
            aria-hidden="true"
            width={tamano}
            height={tamano}
            draggable="false"
            className={`icono ${MONO.has(nombre) ? "icono-mono" : ""} ${className}`}
        />
    );
}
