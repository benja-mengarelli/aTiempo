import { db } from '../services/firebase';
import {
    collection,
    doc,
    setDoc,
    writeBatch,
} from 'firebase/firestore';
import { marcaActualizacion } from './jornadas.service';

/**
 * Id de la petición = la "cosa" sobre la que se pide el cambio. Así hay
 * como mucho UNA petición pendiente por cosa, y al aprobar en bulk nunca
 * se aplican dos cambios sobre lo mismo:
 *   editar / eliminar -> el id de la jornada
 *   agregar           -> usuario + fecha (todavía no hay jornada): una
 *                        solicitud de alta pendiente por día
 */
export function idPeticion(userId, tipo, { jornadaId, fecha }) {
    if (tipo === "agregar") return `agregar-${userId}-${fecha}`;
    return jornadaId;
}

/**
 * Crea (o reemplaza, si ya había una con el mismo id) una petición. Como
 * se borra al resolverse (aprobada o rechazada), "existir en la colección"
 * ya significa "pendiente" - no hace falta un campo estado.
 *
 * tipo: "agregar" | "editar" | "eliminar"
 * datos esperados según tipo:
 *   agregar  -> { fecha, payload, mensaje }
 *   editar   -> { fecha, jornadaId, payload, mensaje }
 *   eliminar -> { fecha, jornadaId, mensaje }
 */
export async function crearPeticion(empresaId, userId, nombre, tipo, datos) {

    const peticionId = idPeticion(userId, tipo, datos);

    const ref = doc(
        db,
        "empresas",
        empresaId,
        "peticiones",
        peticionId
    );

    return setDoc(ref, {
        tipo,
        uid: userId,
        nombre,
        jornadaId: datos.jornadaId ?? null,
        payload: datos.payload ?? null,
        fecha: datos.fecha,
        mensaje: datos.mensaje || "",
    });
}

export async function bulk_eliminarPeticiones(empresaId, peticionesId) {
    const batch = writeBatch(db);
    try {
        for (const peticionId of peticionesId) {
            const peticionRef = doc(db, 'empresas', empresaId, 'peticiones', peticionId);
            batch.delete(peticionRef);
        }
        await batch.commit();
    } catch (error) {
        console.error("Error al eliminar peticiones:", error);
        throw error;
    }
}

export async function bulk_aprobarPeticiones(empresaId, peticiones) {
    const batch = writeBatch(db);

    try {
        for (const peticion of peticiones) {
            switch (peticion.tipo) {
                case 'agregar': {
                    const newJornadaRef = doc(collection(db, 'empresas', empresaId, 'jornadas'));
                    batch.set(newJornadaRef, {
                        ...peticion.payload,
                        ...marcaActualizacion(),
                    });
                    break;
                }
                case 'editar': {
                    const jornadaRef = doc(db, 'empresas', empresaId, 'jornadas', peticion.jornadaId);
                    batch.update(jornadaRef, { ...peticion.payload, ...marcaActualizacion() });
                    break;
                }
                case 'eliminar': {
                    const jornadaToDeleteRef = doc(db, 'empresas', empresaId, 'jornadas', peticion.jornadaId);
                    batch.delete(jornadaToDeleteRef);
                    break;
                }
                default:
                    throw new Error(`Tipo de petición desconocido: ${peticion.tipo}`);
            }
            const peticionRef = doc(db, 'empresas', empresaId, 'peticiones', peticion.id);
            batch.delete(peticionRef);
        }
        await batch.commit();
    } catch (error) {
        console.error("Error al aprobar peticiones:", error);
        throw error;
    }
}