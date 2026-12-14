import { db } from '../services/firebase';
import { collection, addDoc, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { query, orderBy, getDocs, where } from 'firebase/firestore';

// La lectura de jornadas para listados está en jornadasCache.js

// TODA escritura (alta o cambio) de una jornada lleva esta marca: el caché
// del cliente sincroniza por actualizadoEn, y las reglas la exigen.
export const marcaActualizacion = () => ({ actualizadoEn: serverTimestamp() });

export async function agregarJornada(empresaId, jornada) {
  const ref = collection(db, 'empresas', empresaId, 'jornadas');
  return addDoc(ref, { ...jornada, ...marcaActualizacion() });
}

// Borra la jornada Y su petición pendiente (editar/eliminar), si la hay.
// La petición usa el jornadaId como id (ver idPeticion), así que no hace
// falta buscarla: borrar un doc que no existe no falla. Sin esto quedaría
// una petición huérfana, y aprobar un "editar" sobre una jornada borrada
// hace fallar el batch entero de "Aceptar todas".
export async function eliminarJornada(empresaId, jornadaId) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'empresas', empresaId, 'jornadas', jornadaId));
  batch.delete(doc(db, 'empresas', empresaId, 'peticiones', jornadaId));
  return batch.commit();
}

// Igual que eliminarJornada, para varias. Un batch admite 500 operaciones
// y cada jornada usa 2 (jornada + petición): se parte en tandas de 200.
const JORNADAS_POR_BATCH = 200;

export async function eliminarJornadas(empresaId, jornadaIds) {
  for (let i = 0; i < jornadaIds.length; i += JORNADAS_POR_BATCH) {
    const batch = writeBatch(db);
    for (const jornadaId of jornadaIds.slice(i, i + JORNADAS_POR_BATCH)) {
      batch.delete(doc(db, 'empresas', empresaId, 'jornadas', jornadaId));
      batch.delete(doc(db, 'empresas', empresaId, 'peticiones', jornadaId));
    }
    await batch.commit();
  }
}

export async function getJornadasRecientes(empresaId, userId, dias = 5) {
  const limiteDate = new Date();
  limiteDate.setDate(limiteDate.getDate() - dias);
  const fechaLimite = limiteDate.toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Cordoba' });

  const q = query(
    collection(db, 'empresas', empresaId, 'jornadas'),
    where('uid', '==', userId),
    where('fecha', '>=', fechaLimite),
    orderBy('fecha', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}