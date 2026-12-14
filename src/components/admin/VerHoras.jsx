import { useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import HoursViewer from "../hours/HoursViewer";
import PantallaCarga from "../layout/PantallaCarga";
import Redirigir from "../layout/Redirigir";

export default function VerHoras() {
    const { id } = useParams();
    const { user, rolActual, cargando } = useAuth();

    if (cargando) return <PantallaCarga />;

    if (!user || !id || rolActual !== "admin") {
        return <Redirigir to="/" mensaje="No tenés permiso para ver esta página." />;
    }

    return <HoursViewer userId={id} />;
}
