// "YYYY-MM-DD" -> Date al mediodía LOCAL.
// new Date("YYYY-MM-DD") se interpreta como medianoche UTC, que en
// Argentina (UTC-3) cae en el día anterior. Al mediodía no hay corrimiento.
export function fechaLocal(fecha) {
    return new Date(`${fecha}T12:00:00`);
}

// Campos derivados de la fecha que se guardan en cada jornada.
export function datosDeFecha(fecha) {
    const dia = fechaLocal(fecha);
    return {
        diaSemana: dia.toLocaleDateString("es-AR", { weekday: "long" }),
        numeroDia: dia.getDate(),
        numeroDiaSemana: dia.getDay(),
    };
}

// "2026-12-08" -> "lunes 08/12" (para listas cortas)
export function fechaCorta(fecha) {
    const [, m, d] = fecha.split("-");
    return `${datosDeFecha(fecha).diaSemana} ${d}/${m}`;
}

// Primer día del mes, `meses` meses después de `desde` (Date).
// Se arma directo con (año, mes, 1): setMonth() sobre un día 31 desborda
// al mes siguiente (ej: 31/08 + 6 meses -> 03/03).
export function calcularExpiracion(desde, meses = 6) {
    return new Date(desde.getFullYear(), desde.getMonth() + meses, 1);
}

// Fecha "YYYY-MM-DD" de un instante, en zona Córdoba (la de las jornadas).
export function fechaHoy(ms = Date.now()) {
    return new Date(ms).toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Cordoba" });
}

// ------------------------------------------------------------------
// TRAMOS (jornadas con pausas)
//
// Una jornada fichada guarda sus tramos de trabajo:
//   tramos: [{ inicio: "HH:MM", fin: "HH:MM" | null, desde: Timestamp, hasta: Timestamp | null }]
// El último tramo con fin null es el que está corriendo. Pausar = cerrar
// el tramo; reanudar = abrir uno nuevo.
//
// Jornadas viejas (antes de las pausas) o cargadas a mano no tienen
// tramos: se tratan como un único tramo inicio–fin.
// ------------------------------------------------------------------

export function tramosDe(jornada) {
    if (jornada?.tramos?.length) return jornada.tramos;
    return [{ inicio: jornada?.inicio ?? null, fin: jornada?.fin ?? null }];
}

// Segundos efectivamente trabajados (sin pausas) hasta `ahoraMs`.
// Un tramo abierto cuenta hasta `ahoraMs`.
export function segundosTrabajados(jornada, ahoraMs) {
    if (jornada?.tramos?.length) {
        const ms = jornada.tramos.reduce((total, t) => {
            if (!t.desde) return total;
            const hasta = t.hasta ? t.hasta.toMillis() : ahoraMs;
            return total + Math.max(0, hasta - t.desde.toMillis());
        }, 0);
        return ms / 1000;
    }
    // Jornada vieja, iniciada antes de que existieran los tramos
    if (jornada?.inicioTimestamp) {
        return Math.max(0, ahoraMs - jornada.inicioTimestamp.toMillis()) / 1000;
    }
    return 0;
}

export function getMesesDisponibles(fechaInicio) {
    const meses = [];
    const fechaActual = new Date();
    
    // parsear fechaInicio si es string, considerando formato "YYYY/MM/DD" o "YYYY-MM-DD"
    let inicio = fechaInicio;
    if (typeof fechaInicio === 'string') {
        inicio = new Date(fechaInicio.replace(/\//g, '-'));
    } else {
        inicio = new Date(fechaInicio);
    }

    // Arrancar desde el primer día del mes actual
    let ahora = new Date(fechaActual.getFullYear(), fechaActual.getMonth(), 1);

    for (let i = 0; i < 3; i++) {
        if (ahora < inicio) break;

        meses.push({
            label: `${ahora.getMonth() + 1}/${ahora.getFullYear()}`,
            value: `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`
        });

        // Volver al mes anterior (parsea el año)
        ahora.setMonth(ahora.getMonth() - 1);
    }

    return meses;
}


// dias para horas filtradas
const dias = {
    lunes: "Lun",
    martes: "Mar",
    miércoles: "Mié",
    jueves: "Jue",
    viernes: "Vie",
    sábado: "Sáb",
    domingo: "Dom",
}

export function horasFiltradas(jornadas, mesSeleccionado) {
    const filtradas = !mesSeleccionado
        ? jornadas
        : jornadas.filter(jornada => {
            const fechaParts = jornada.fecha.includes('-')
                ? jornada.fecha.split('-')
                : jornada.fecha.split('/');

            const [year, month] = fechaParts;
            return `${year}-${month}` === mesSeleccionado;
        });

    return filtradas.map(jornada => ({
        ...jornada,
        fechaCorta: `${dias[jornada.diaSemana] ?? ""} ${jornada.fecha.slice(8, 10)}/${jornada.fecha.slice(5, 7)}`
    }));
}

export function agruparPor15Dias(horas) {
    // Retorna un objeto con dos arrays: primera15 y segunda15
    const primera15 = horas.filter(h => {
        const fechaParts = h.fecha.includes('-') ? h.fecha.split('-') : h.fecha.split('/');
        const day = parseInt(fechaParts[2]);
        return day <= 15;
    });
    
    const segunda15 = horas.filter(h => {
        const fechaParts = h.fecha.includes('-') ? h.fecha.split('-') : h.fecha.split('/');
        const day = parseInt(fechaParts[2]);
        return day > 15;
    });
    
    return {
        primera15,
        segunda15,
        totalPrimera15: sumarDuracion(primera15),
        totalSegunda15: sumarDuracion(segunda15)
    };
}

export function agruparPorSemana(horas) {
    // Retorna 4 semanas: 1-7, 8-15, 16-23, 24-31
    const semana1 = horas.filter(h => {
        const fechaParts = h.fecha.includes('-') ? h.fecha.split('-') : h.fecha.split('/');
        const day = parseInt(fechaParts[2]);
        return day >= 1 && day <= 7;
    });
    
    const semana2 = horas.filter(h => {
        const fechaParts = h.fecha.includes('-') ? h.fecha.split('-') : h.fecha.split('/');
        const day = parseInt(fechaParts[2]);
        return day >= 8 && day <= 15;
    });
    
    const semana3 = horas.filter(h => {
        const fechaParts = h.fecha.includes('-') ? h.fecha.split('-') : h.fecha.split('/');
        const day = parseInt(fechaParts[2]);
        return day >= 16 && day <= 23;
    });
    
    const semana4 = horas.filter(h => {
        const fechaParts = h.fecha.includes('-') ? h.fecha.split('-') : h.fecha.split('/');
        const day = parseInt(fechaParts[2]);
        return day >= 24 && day <= 31;
    });
    
    return {
        semana1: { dias: "1-7", horas: semana1, total: sumarDuracion(semana1) },
        semana2: { dias: "8-15", horas: semana2, total: sumarDuracion(semana2) },
        semana3: { dias: "16-23", horas: semana3, total: sumarDuracion(semana3) },
        semana4: { dias: "24-31", horas: semana4, total: sumarDuracion(semana4) }
    };
}

export function sumarDuracion(horas) {
    // Suma la duracion de todas las horas
    return horas.reduce((total, h) => total + (h.duracion || 0), 0);
}