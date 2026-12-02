import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import type { InformeResumen } from '../api/inteligencia';
import { crearInforme, listarInformes } from '../api/servicios';
import { Seccion, Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Aviso, Campo } from '../components/Campo';
import { useTermo } from '../context/TermoContext';
import { aInputFechaHora, formatoFechaHora } from '../lib/format';
import { MODULOS } from '../lib/inteligencia';
import { nombreTermo } from '../lib/termo';

export function Informes() {
  const navigate = useNavigate();
  const { termos, termo } = useTermo();
  const [lista, setLista] = useState<InformeResumen[]>([]);
  const [contenedor, setContenedor] = useState(termo?.contenedor ?? '');
  const [desde, setDesde] = useState(() => aInputFechaHora(new Date(Date.now() - 24 * 3600_000)));
  const [hasta, setHasta] = useState(() => aInputFechaHora(new Date()));
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listarInformes()
      .then(setLista)
      .catch((e) => setError(mensajeDeError(e)));
  }, []);

  async function generar() {
    setGenerando(true);
    setError(null);
    try {
      const r = await crearInforme({ contenedor, from: new Date(desde).toISOString(), to: new Date(hasta).toISOString() });
      navigate(`/informes/${r.report.id}`);
    } catch (e) {
      setError(mensajeDeError(e));
      setGenerando(false);
    }
  }

  const nombre = (c: string) => {
    const t = termos.find((x) => x.contenedor === c);
    return t ? nombreTermo(t) : `Termo ${c}`;
  };

  return (
    <>
      <BarraIntelligence activo="report" />
      <Titulo>VacTy Report</Titulo>
      <p className="subtitulo">
        {MODULOS.report.descripcion} Cada corrección queda como una versión nueva con su autor. Para el informe de una
        jornada, ciérrala en <Link to="/jornadas">Jornadas</Link>.
      </p>

      <Seccion
        as="form"
        onSubmit={(e) => {
          e.preventDefault();
          void generar();
        }}
      >
        <div className="seccion__cabecera">
          <h2>Informe de un periodo</h2>
          <span className="etiqueta">Hasta 7 días</span>
        </div>
        <div className="fila-campos">
          <Campo id="informe-termo" etiqueta="Termo">
            <select id="informe-termo" value={contenedor} onChange={(e) => setContenedor(e.target.value)} required>
              <option value="" disabled>
                Elige un termo
              </option>
              {termos.map((t) => (
                <option key={t.contenedor} value={t.contenedor}>
                  {nombreTermo(t)} ({t.contenedor})
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="informe-desde" etiqueta="Desde">
            <input id="informe-desde" type="datetime-local" value={desde} onChange={(e) => setDesde(e.target.value)} required />
          </Campo>
          <Campo id="informe-hasta" etiqueta="Hasta">
            <input id="informe-hasta" type="datetime-local" value={hasta} onChange={(e) => setHasta(e.target.value)} required />
          </Campo>
        </div>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button type="submit" className="boton boton--primario" disabled={generando || !contenedor}>
          {generando ? 'Generando (puede tardar unos segundos)…' : 'Generar informe'}
        </button>
      </Seccion>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Informes recientes</h2>
        </div>
        {lista.length === 0 ? (
          <p className="vacio">Aún no hay informes.</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Informe</th>
                  <th scope="col">Termo</th>
                  <th scope="col">Periodo</th>
                  <th scope="col">Versión</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <Link to={`/informes/${r.id}`}>
                        {r.scopeType === 'JORNADA' ? `Jornada #${r.jornadaId}` : `Periodo #${r.id}`}
                      </Link>
                    </th>
                    <td>{nombre(r.contenedor)}</td>
                    <td>
                      {formatoFechaHora(r.periodFrom)} – {formatoFechaHora(r.periodTo)}
                    </td>
                    <td>v{r.currentVersion}</td>
                    <td>
                      <span className={r.status === 'APROBADO' ? 'chip chip--ok' : 'chip chip--alerta'}>
                        {r.status === 'APROBADO' ? `Aprobado (v${r.approvedVersion})` : 'Borrador'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>
    </>
  );
}
