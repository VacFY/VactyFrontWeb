import { Link } from 'react-router-dom';
import { Seccion, Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Pronostico } from '../components/Pronostico';
import { useTermo } from '../context/TermoContext';
import { formatoHora, formatoTemp } from '../lib/format';
import { claseNivel, MODULOS, TEXTO_NIVEL, titularPronostico } from '../lib/inteligencia';
import { cierreDelTermo, nombreTermo, termoCerrado } from '../lib/termo';
import { usePredicciones } from '../lib/usePredicciones';

/** VacTy Predict (antes): el riesgo de cada termo y el detalle del elegido, con su explicación. */
export function Predict() {
  const { termos, termo, elegir } = useTermo();
  const predicciones = usePredicciones(termos);

  function verDetalle(contenedor: string) {
    elegir(contenedor);
    document.getElementById('detalle')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <>
      <BarraIntelligence activo="predict" />
      <Titulo>VacTy Predict</Titulo>
      <p className="subtitulo">
        {MODULOS.predict.descripcion} El sistema calcula el riesgo con cada lectura; la IA solo lo explica. Es una
        orientación: no reemplaza la revisión del termo.
      </p>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Riesgo por termo</h2>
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
                  const elegido = termo?.contenedor === t.contenedor;
                  return (
                    <tr key={t.contenedor} className={elegido ? 'tabla__fila--elegida' : undefined}>
                      <th scope="row">
                        <button type="button" className="enlace-boton" onClick={() => verDetalle(t.contenedor)} aria-pressed={elegido}>
                          {nombreTermo(t)}
                        </button>
                        <br />
                        <small className="etiqueta">{t.contenedor}</small>
                      </th>
                      <td>{formatoTemp(t.temperatura)}</td>
                      {termoCerrado(t) ? (
                        <>
                          <td>
                            <span className="chip">Termo cerrado</span>
                          </td>
                          <td>{cierreDelTermo(t)?.tipo === 'descartes' ? 'Ya no lleva vacunas · hubo descartes' : 'Ya no lleva vacunas'}</td>
                          <td>—</td>
                        </>
                      ) : p == null ? (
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

      {termo && (
        <Seccion id="detalle">
          <div className="seccion__cabecera">
            <h2>
              {nombreTermo(termo)} <small className="etiqueta">{termo.contenedor}</small>
            </h2>
            <Link to="/" className="enlace-flecha">
              Ver en vivo
            </Link>
          </div>
          <Pronostico key={termo.contenedor} contenedor={termo.contenedor} />
        </Seccion>
      )}
    </>
  );
}
