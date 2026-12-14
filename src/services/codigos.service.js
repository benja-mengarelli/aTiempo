import { db, functions } from '../services/firebase';
import { doc, getDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

// Vencimiento de los códigos (el canje los rechaza después de esto)
const DIAS_VENCE_UNIRSE = 7;
const DIAS_VENCE_CREAR = 30;
const venceEn = (dias) => Timestamp.fromMillis(Date.now() + dias * 24 * 60 * 60 * 1000);

// Sin O/0 ni I/1 (se confunden al leerlos/tipearlos)
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// crypto en vez de Math.random (Math.random no es impredecible).
// 32 caracteres = 5 bits exactos por byte, sin sesgo.
function generarCodigoCorto(longitud = 6) {
    const bytes = crypto.getRandomValues(new Uint8Array(longitud));
    return Array.from(bytes, (b) => CHARS[b % CHARS.length]).join('');
}

async function codigoUnico(collectionPath) {
    for (let intento = 0; intento < 5; intento++) {
        const candidato = generarCodigoCorto();
        const snap = await getDoc(doc(db, `${collectionPath}/${candidato}`));
        if (!snap.exists()) return candidato;
    }
    throw new Error('No se pudo generar un código único, probá de nuevo.');
}

// Mismo criterio que ya usás para el id de empresa (ej: "club_telefono"):
// minúsculas, sin acentos, espacios -> guion bajo. NUNCA guiones (el "-" se
// reserva como separador en el código compuesto "empresaId-codigo").
function derivarSlug(nombre) {
    return nombre
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s_]/g, '')
        .trim()
        .replace(/\s+/g, '_');
}

// ============================================================
// GENERACIÓN (superAdmin crea empresas, admin invita usuarios)
// ============================================================

/**
 * Solo superAdmin. Devuelve el código "pelado" (sin compuesto) para
 * compartir - al canjearlo, se crea la empresa y el que canjea queda
 * como su primer admin.
 */
export async function generarCodigoCrearEmpresa(nombreEmpresa, superAdminUid) {
    const empresaId = derivarSlug(nombreEmpresa);
    if (!empresaId) throw new Error('Nombre de empresa inválido.');

    const yaExiste = await getDoc(doc(db, 'empresas', empresaId));
    if (yaExiste.exists()) {
        throw new Error(`Ya existe una empresa asociada a "${empresaId}". Probá con otro nombre.`);
    }

    const codigo = await codigoUnico('codigosInvitacion');
    await setDoc(doc(db, `codigosInvitacion/${codigo}`), {
        tipo: 'crear_empresa',
        empresaId,
        nombreEmpresa,
        usado: false,
        usadoPor: null,
        fechaUso: null,
        empresaCreada: null,
        creadoPor: superAdminUid,
        fechaCreacion: serverTimestamp(),
        expira: venceEn(DIAS_VENCE_CREAR),
    });

    return codigo;
}

/**
 * Admin de una empresa existente. Devuelve el código COMPUESTO
 * ("empresaId-codigo") - es ese el que hay que compartir, no el pelado.
 * El rol que asigna siempre es "usuario" (igual que ya definimos).
 */
export async function generarCodigoUnirse(empresaId, nombreEmpresa, adminUid) {
    const codigo = await codigoUnico(`empresas/${empresaId}/codigosInvitacion`);
    await setDoc(doc(db, `empresas/${empresaId}/codigosInvitacion/${codigo}`), {
        nombreEmpresa,
        rolAsignado: 'usuario',
        usado: false,
        usadoPor: null,
        fechaUso: null,
        creadoPor: adminUid,
        fechaCreacion: serverTimestamp(),
        expira: venceEn(DIAS_VENCE_UNIRSE),
    });

    return `${empresaId}-${codigo}`;
}

// ============================================================
// CANJE -> Cloud Function canjearCodigo (functions/index.js)
// ============================================================
// Valida email verificado, código existente/sin usar/no vencido, límite de
// intentos, y da el alta con el rol que corresponde. El cliente ya no
// escribe nada: las reglas no permiten auto-altas.

const canjearCallable = httpsCallable(functions, 'canjearCodigo');

/**
 * Punto de entrada único desde el form de "ingresar código".
 * Devuelve el empresaId resultante, para poder redirigir ahí.
 */
export async function canjearCodigo(codigoInput) {
    const codigo = codigoInput.trim();
    if (!codigo) throw new Error('Ingresá un código.');

    try {
        const { data } = await canjearCallable({ codigo });
        return data.empresaId;
    } catch (e) {
        // Los errores de la function traen el mensaje para el usuario
        // (salvo "internal", que ya es genérico)
        throw new Error(e.message || 'No se pudo canjear el código.');
    }
}

export const codigoVencido = (c) => !c.usado && c.expira?.toMillis() < Date.now();
