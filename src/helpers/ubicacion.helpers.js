// ------------------------------------------------------------------
// Estado de ubicación de una jornada -> texto + clase de color.
//
// Cada verificación de GPS suma al contador de la jornada:
//   0 = dentro del rango, 1 = fuera de rango, 3 = no se pudo obtener
//   la ubicación (ver useGeoLocation).
// Se verifica al iniciar, pausar, reanudar y finalizar.
//
// Clases (chip-* / estado-* en el CSS):
//   ok    -> verde    ubicación correcta
//   error -> rojo     fuera de rango al menos una vez, o GPS sin respuesta
//   info  -> azul     jornada cargada/editada a mano (no hubo GPS)
//   curso -> celeste  jornada en curso o en pausa
// ------------------------------------------------------------------

const LIMITE_NO_PERMITIDA = 3;

export function mensajeUbicacion(contador) {
    if (contador >= LIMITE_NO_PERMITIDA) return "Ubicación no permitida";
    if (contador > 0) return `Fuera de rango en ${contador} ocasión(es)`;
    return "Ubicación correcta";
}

// Jornadas viejas no guardaban el contador, solo el mensaje: lo deducimos.
function contadorDesdeMensaje(mensaje) {
    const texto = (mensaje || "").toLowerCase();
    if (texto.includes("no permitida")) return LIMITE_NO_PERMITIDA;
    const fuera = texto.match(/fuera de rango en (\d+)/);
    if (fuera) return Number(fuera[1]);
    if (texto.includes("correcta")) return 0;
    return null; // no es un mensaje de ubicación
}

const MANUALES = ["jornada agregada", "jornada editada"];

/**
 * @returns {{ clase: "ok"|"error"|"info"|"curso", texto: string }}
 */
export function estadoUbicacion(jornada) {
    if (!jornada) return { clase: "info", texto: "" };

    if (jornada.activo) {
        return { clase: "curso", texto: jornada.pausada ? "En pausa" : "En curso" };
    }

    const mensaje = jornada.mensaje || "";
    if (MANUALES.includes(mensaje.toLowerCase())) {
        return { clase: "info", texto: mensaje };
    }

    const contador = jornada.contadorUbicacion ?? contadorDesdeMensaje(mensaje);
    if (contador == null) return { clase: "info", texto: mensaje || "Sin datos" };

    const clase = contador > 0 ? "error" : "ok";
    return { clase, texto: mensaje || mensajeUbicacion(contador) };
}
