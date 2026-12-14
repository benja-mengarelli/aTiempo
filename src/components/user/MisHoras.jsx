import { useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import HoursViewer from "../hours/HoursViewer";
import PantallaCarga from "../layout/PantallaCarga";
import Redirigir from "../layout/Redirigir";

export default function MisHoras() {
    const { id } = useParams();
    const { user, cargando } = useAuth();

    if (cargando) return <PantallaCarga />;

    if (!user || !id || user.uid !== id) {
        return <Redirigir to="/" mensaje="No tenés permiso para ver esta página." />;
    }

    return <HoursViewer userId={user.uid} />;
}
