import { CONFIG_DEFAULT } from "../constants/configuracionEmpresa";

// FORMATEAR TIEMPO EN HH:MM
export const formatearTiempo = (segundos) => {
    let hrs = Math.floor(segundos / 3600);
    let mins = Math.floor((segundos % 3600) / 60);
    // Segun el cuarto de hora, redondear
    const minRedondeado = mins > 45 ? 0 : mins > 30 ? 45 : mins > 15 ? 30 : mins >= 0 ? 15 : 0;
    if (minRedondeado === 0 && mins > 45) {
        hrs += 1;
        mins = 0;
    } else {
        mins = minRedondeado;
    }
    // retornar en formato HH:MM
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
};

//Contabilizar horas / redondeado a horas
// redondeo y minimo tienen default: si la empresa no los tiene guardados
// (o alguien llama sin pasarlos) no se pierden los minutos.
export const contabilizarHoras = (
    segundos,
    redondeo = CONFIG_DEFAULT.redondeoMinutos,
    minimo = CONFIG_DEFAULT.minimoHS
) => {
    // abs para positivo // mins para calculo redondeo
    segundos = Math.abs(segundos);
    let hrs = Math.floor(segundos / 3600);
    let mins = Math.floor((segundos % 3600) / 60);
    redondeo = Number(redondeo ?? CONFIG_DEFAULT.redondeoMinutos);
    minimo = Number(minimo ?? CONFIG_DEFAULT.minimoHS);

    // redondeo en base a 0 / 15 /30 mins.
    // DEVUELVE HORAS EN FORMATO FLOTANTE
    // 0 (o cualquier valor desconocido) = minutos exactos
    if (![15, 30].includes(redondeo)) {
        hrs += mins / 60;
    }

    if (redondeo === 15) {
        if (mins > 45) {
            hrs += 1;
        } else if (mins > 30) {
            hrs += 0.75;
        } else if (mins > 15) {
            hrs += 0.5;
        } else if (mins > 0) {
            hrs += 0.25;
        }
    }

    if (redondeo === 30) {
        if (mins > 30) {
            hrs += 1
        } else if (mins > 0) {
            hrs += 0.5
        }
    }
    
    // Redondeo por cuartos de hora
    return hrs < minimo ? minimo : hrs;
};

// Cronómetro "HH:MM:SS" a partir de segundos (el reloj en vivo del fichaje).
export const formatearCronometro = (segundos) => {
    let diff = Math.max(0, Math.floor(segundos || 0));
    const hrs = Math.floor(diff / 3600);
    diff = diff % 3600;
    const mins = Math.floor(diff / 60);
    const secs = diff % 60;
    return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
};

// Hora "HH:MM" (24 hs, zona Córdoba) de un instante en ms.
// Es el formato con el que se guardan inicio/fin de cada tramo.
export const horaDeTimestamp = (ms) =>
    new Date(ms).toLocaleTimeString("es-AR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "America/Argentina/Cordoba",
    });

// Normaliza cualquier hora guardada a "HH:MM" (sin segundos, 24 hs).
// Las jornadas viejas tienen toLocaleTimeString() del dispositivo:
// "18:38:58", "6:38:58 p.m.", "6:38:58 PM"... Si no se reconoce el
// formato, devuelve el texto tal cual.
export const horaCorta = (texto) => {
    if (!texto) return "";
    const m = String(texto).match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?\s*m?\.?/i);
    if (!m) return String(texto);
    let h = Number(m[1]);
    const sufijo = m[3]?.toLowerCase();
    if (sufijo === "p" && h < 12) h += 12;
    if (sufijo === "a" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${m[2]}`;
};


// "HH:MM" o "HH:MM:SS" -> segundos desde las 00:00
export const horaASegundos = (t) => {
    if (!t) return 0;
    const [h = 0, m = 0, s = 0] = t.split(":").map(Number);
    return h * 3600 + m * 60 + s;
};

// true si fin <= inicio (la jornada termina al día siguiente)
export const cruzaMedianoche = (inicio, fin) =>
    Boolean(inicio && fin) && horaASegundos(fin) <= horaASegundos(inicio);

// Duración en horas (float) entre dos horas "HH:MM[:SS]", aplicando el
// redondeo y mínimo de la configuración de la empresa.
// Única fuente de verdad para los forms (agregar / solicitar / editar).
export const calcularDuracion = (inicio, fin, configuracion = {}) => {
    const inicial = horaASegundos(inicio);
    let final = horaASegundos(fin);
    if (cruzaMedianoche(inicio, fin)) final += 24 * 3600;

    return contabilizarHoras(
        final - inicial,
        configuracion.redondeoMinutos,
        configuracion.minimoHS
    );
};

// Horas en float -> "8h 45m". Redondea sobre el total de minutos, así
// 8.9999 da "9h 00m" y no "8h 60m". Sin valor (jornada en curso) -> "—".
export function formatearHorasDecimal(valor) {
    if (valor == null || Number.isNaN(Number(valor))) return "—";
    const totalMinutos = Math.round(Number(valor) * 60);
    const horas = Math.floor(totalMinutos / 60);
    const minutos = totalMinutos % 60;
    return `${horas}h ${String(minutos).padStart(2, "0")}m`;
}