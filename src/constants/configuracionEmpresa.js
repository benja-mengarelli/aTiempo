// Configuración por defecto de una empresa. Se usa:
//  - al crear la empresa (canje del código de creación)
//  - como respaldo cuando una empresa vieja no tiene algún campo guardado
//
// Es intencionalmente permisiva: sin coordenadas no se valida ubicación,
// y el rango es enorme hasta que el admin lo ajuste en Configuración.
export const CONFIG_DEFAULT = {
    coordenadas: null,      // { latitud, longitud } - null = sin validar ubicación
    rangoMetros: 100000,    // 100 km
    redondeoMinutos: 0,     // 0 = minutos exactos
    minimoHS: 0,
};
