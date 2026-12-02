import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import type { EstadoIA, IncidenteResumen, InformeResumen, Prediccion } from '../api/inteligencia';
import { estadoIA, listarIncidentes, listarInformes, obtenerPrediccion } from '../api/servicios';
import { Numero, Seccion, Titulo } from '../components/Animados';
import { Aviso } from '../components/Campo';
import { useEsSupervisor } from '../context/SesionContext';
import { useTermo } from '../context/TermoContext';
import { formatoHora, formatoTemp } from '../lib/format';
import { claseNivel, formatoDolares, TEXTO_NIVEL, titularPronostico } from '../lib/inteligencia';
import { nombreTermo } from '../lib/termo';

const REFRESCO_MS = 30_000;

/** Gasto de IA del mes frente al tope configurado en el servidor (solo supervisor). */
function EstadoDeLaIA({ estado }: { estado: EstadoIA }) {
  const tope = estado.monthlyBudgetUsd;
  const gastado = estado.spentThisMonthUsd ?? 0;
  const porcentaje = tope ? Math.min(100, Math.round((gastado / tope) * 100)) : 0;
  return (
    <Seccion>
      <div className="seccion__cabecera">
        <h2>Estado de la IA</h2>
        <span className={estado.aiEnabled ? 'chip chip--ok' : 'chip'}>
          <span className="chip__punto" aria-hidden="true" />
          {estado.aiEnabled ? 'Activa' : 'Apagada'}
        </span>
      </div>
      {estado.aiEnabled ? (
        <dl className="datos">
          <div>
            <dt>Modelo</dt>
            <dd>{estado.model}</dd>
          </div>
          <div>
            <dt>Gastado este mes</dt>
            <dd>{formatoDolares(gastado)}</dd>
          </div>
          <div>
            <dt>Tope mensual</dt>
            <dd>{tope ? formatoDolares(tope) : 'Sin tope'}</dd>
          </div>
        </dl>
      ) : (
        <p className="vacio">{estado.reason ?? 'La IA está desactivada.'} Todo funciona con plantillas.</p>
      )}
      {estado.aiEnabled && tope != null && (
        <div className="presupuesto" role="meter" aria-label="Presupuesto de IA usado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje}>
          <span className="presupuesto__barra" style={{ width: `${porcentaje}%` }} />
        </div>
      )}
      <p className="campo__ayuda">
        Al llegar al tope, la IA se apaga hasta el mes siguiente: los pronósticos, incidentes e informes siguen funcionando con plantillas.
      </p>
    </Seccion>
  );
}

export function Inteligencia() {
  const supervisor = useEsSupervisor();
  const { termos } = useTermo();
  const [predicciones, setPredicciones] = useState<Record<string, Prediccion | string>>({});
  const [ia, setIa] = useState<EstadoIA | null>(null);
  const [incidentes, setIncidentes] = useState<IncidenteResumen[]>([]);
  const [informes, setInformes] = useState<InformeResumen[]>([]);
  const [error, setError] = useState<string | null>(null);

  const cargarPredicciones = useCallback(async () => {
    const resultados = await Promise.allSettled(termos.map((t) => obtenerPrediccion(t.contenedor)));
    const mapa: Record<string, Prediccion | string> = {};
    resultados.forEach((r, i) => {
      mapa[termos[i].contenedor] = r.status === 'fulfilled' ? r.value : mensajeDeError(r.reason);
    });
    setPredicciones(mapa);
  }, [termos]);

  useEffect(() => {
    void cargarPredicciones();
    const id = window.setInterval(() => void cargarPredicciones(), REFRESCO_MS);
    return () => window.clearInterval(id);
  }, [cargarPredicciones]);

  useEffect(() => {
    Promise.all([listarIncidentes(), listarInformes(), supervisor ? estadoIA() : Promise.resolve(null)])
      .then(([i, r, e]) => {
        setIncidentes(i);
        setInformes(r);
        setIa(e);
      })
      .catch((e) => setError(mensajeDeError(e)));
  }, [supervisor]);

  const porRevisar = incidentes.filter((i) => i.status === 'EN_REVISION').length;
  const enCurso = incidentes.filter((i) => i.status === 'ABIERTO' || i.status === 'EN_INVESTIGACION').length;
  const borradores = informes.filter((r) => r.status === 'BORRADOR').length;
  const enRiesgo = Object.values(predicciones).filter((p) => typeof p !== 'string' && p.estimable && p.level === 'ALTO').length;

  return (
    <>
      <Titulo>Inteligencia</Titulo>
      <p className="subtitulo">
        Pronóstico de cada termo, investigación de incidentes e informes. Los cálculos los hace el sistema; la IA solo
        explica, pregunta y redacta. Nada de esto decide si una vacuna se usa o se descarta.
      </p>
      {error && <Aviso tipo="error">{error}</Aviso>}

      <div className="cifras cifras--cabecera">
        <div className={`cifra${enRiesgo ? ' cifra--peligro' : ''}`}>
          <span className="cifra__valor">
            <Numero valor={enRiesgo} />
          </span>
          <span className="cifra__nombre">termos en riesgo alto</span>
        </div>
        <div className={`cifra${enCurso ? ' cifra--alerta' : ''}`}>
          <span className="cifra__valor">
            <Numero valor={enCurso} />
          </span>
          <span className="cifra__nombre">incidentes por investigar</span>
        </div>
        <div className="cifra">
          <span className="cifra__valor">
            <Numero valor={porRevisar} />
          </span>
          <span className="cifra__nombre">expedientes en revisión</span>
        </div>
        <div className="cifra">
          <span className="cifra__valor">
            <Numero valor={borradores} />
          </span>
          <span className="cifra__nombre">informes en borrador</span>
        </div>
      </div>

      <nav className="accesos" aria-label="Secciones de Inteligencia">
        <Link to="/incidentes" className="enlace-flecha">Incidentes</Link>
        <Link to="/informes" className="enlace-flecha">Informes</Link>
        <Link to="/jornadas" className="enlace-flecha">Jornadas</Link>
        {supervisor && <Link to="/protocolos" className="enlace-flecha">Protocolos</Link>}
      </nav>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Pronóstico por termo</h2>
          <span className="etiqueta">Se actualiza cada 30 s</span>
        </div>
        {termos.length === 0 ? (
          <p className="vacio">No hay termos para pronosticar.</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Termo</th>
                  <th scope="col">Temperatura</th>
                  <th scope="col">Riesgo</th>
                  <th scope="col">Qué indica</th>
                  <th scope="col">Calculado</th>
                </tr>
              </thead>
              <tbody>
                {termos.map((t) => {
                  const p = predicciones[t.contenedor];
                  return (
                    <tr key={t.contenedor}>
                      <th scope="row">
                        {nombreTermo(t)}
                        <br />
                        <small className="etiqueta">{t.contenedor}</small>
                      </th>
                      <td>{formatoTemp(t.temperatura)}</td>
                      {p == null ? (
                        <td colSpan={3} className="cargando">Calculando…</td>
                      ) : typeof p === 'string' ? (
                        <td colSpan={3} className="texto-peligro">{p}</td>
                      ) : (
                        <>
                          <td>
                            <span className={claseNivel(p)}>{p.estimable ? TEXTO_NIVEL[p.level] : 'Sin datos'}</span>
                          </td>
                          <td>{titularPronostico(p)}</td>
                          <td>{formatoHora(p.computedAt)}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      {supervisor && ia && <EstadoDeLaIA estado={ia} />}
    </>
  );
}
