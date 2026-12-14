import { useCallback, useEffect, useRef, useState } from 'react';
import { suscribirJornadasCacheadas } from '../services/jornadasCache';

// Jornadas de un usuario en una empresa, desde el caché incremental
// (ver services/jornadasCache.js). Se actualiza sola en tiempo real.
export default function useJornadas(empresaId, userId) {
    const [jornadas, setJornadas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const suscripcion = useRef(null);

    useEffect(() => {
        if (!userId || !empresaId) {
            setJornadas([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);
        const sus = suscribirJornadasCacheadas(
            empresaId,
            userId,
            (data) => {
                setJornadas(data);
                setLoading(false);
            },
            (err) => {
                console.error("Error al sincronizar jornadas", err);
                setError(err);
                setLoading(false);
            }
        );
        suscripcion.current = sus;
        return () => {
            sus.cancelar();
            suscripcion.current = null;
        };
    }, [empresaId, userId]);

    // Saca jornadas recién borradas sin esperar la lápida del servidor
    const olvidar = useCallback((ids) => suscripcion.current?.olvidar(ids), []);

    return { jornadas, loading, error, olvidar };
}
