import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import type { EstadoIncidente, IncidenteResumen } from '../api/inteligencia';
import { listarIncidentes } from '../api/servicios';
import { Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Aviso, Campo } from '../components/Campo';
import { useEsSupervisor } from '../context/SesionContext';
import { useTermo } from '../context/TermoContext';
import { formatoFechaHora, formatoTemp } from '../lib/format';
import { claseEstadoIncidente, MODULOS, TEXTO_CAUSA, TEXTO_ESTADO_INCIDENTE } from '../lib/inteligencia';
import { nombreTermo } from '../lib/termo';

type Filtro = 'POR_INVESTIGAR' | 'EN_REVISION' | 'REVISADO' | 'TODOS';

const FILTROS: Record<Filtro, { texto: string; estados: EstadoIncidente[] | null }> = {
  POR_INVESTIGAR: { texto: 'Por investigar', estados: ['ABIERTO', 'EN_INVESTIGACION'] },
  EN_REVISION: { texto: 'En revisión', estados: ['EN_REVISION'] },
  REVISADO: { texto: 'Revisados', estados: ['REVISADO'] },
  TODOS: { texto: 'Todos', estados: null },
};

export function Incidentes() {
  const supervisor = useEsSupervisor();
  const { termos } = useTermo();
  // El supervisor llega a revisar; la enfermera, a investigar los suyos.
  const [filtro, setFiltro] = useState<Filtro>(supervisor ? 'EN_REVISION' : 'POR_INVESTIGAR');
  const [contenedor, setContenedor] = useState('');
  const [lista, setLista] = useState<IncidenteResumen[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setLista(await listarIncidentes(contenedor || undefined));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }, [contenedor]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const estados = FILTROS[filtro].estados;
    return estados ? lista.filter((i) => estados.includes(i.status)) : lista;
  }, [lista, filtro]);

  const nombre = (c: string) => {
    const t = termos.find((x) => x.contenedor === c);
    return t ? nombreTermo(t) : `Termo ${c}`;
  };

  return (
    <>
      <BarraIntelligence activo="incident" />
      <Titulo>VacTy Incident</Titulo>
      <p className="subtitulo">
        {MODULOS.incident.descripcion} La enfermera responde las preguntas y el supervisor revisa el expediente.
      </p>

      <div className="barra-filtros">
        <div className="segmentos" role="radiogroup" aria-label="Mostrar incidentes">
          {(Object.keys(FILTROS) as Filtro[]).map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={filtro === f}
              className={`segmento${filtro === f ? ' segmento--activo' : ''}`}
              onClick={() => setFiltro(f)}
            >
              {FILTROS[f].texto}
            </button>
          ))}
        </div>
        {termos.length > 1 && (
          <Campo id="filtro-termo-incidentes" etiqueta="Termo">
            <select id="filtro-termo-incidentes" value={contenedor} onChange={(e) => setContenedor(e.target.value)}>
              <option value="">Todos</option>
              {termos.map((t) => (
                <option key={t.contenedor} value={t.contenedor}>
                  {nombreTermo(t)} ({t.contenedor})
                </option>
              ))}
            </select>
          </Campo>
        )}
        <button type="button" className="boton boton--borde boton--chico" onClick={() => void cargar()} disabled={cargando}>
          {cargando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {!error && !cargando && visibles.length === 0 && (
        <p className="vacio vacio--ok">
          <span className="vacio__icono" aria-hidden="true">
            ✓
          </span>
          No hay incidentes con este filtro.
        </p>
      )}

      {visibles.length > 0 && (
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col">Incidente</th>
                <th scope="col">Termo</th>
                <th scope="col">Causa</th>
                <th scope="col">Inicio</th>
                <th scope="col">Máxima / mínima</th>
                <th scope="col">Lotes expuestos</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((i) => (
                <tr key={i.id}>
                  <th scope="row">
                    <Link to={`/incidentes/${i.id}`}>#{i.id}</Link>
                  </th>
                  <td>{nombre(i.contenedor)}</td>
                  <td>{TEXTO_CAUSA[i.cause]}</td>
                  <td>{formatoFechaHora(i.startedAt)}</td>
                  <td>
                    {formatoTemp(i.maxTemp)} / {formatoTemp(i.minTemp)}
                  </td>
                  <td>{i.exposedLots ?? '—'}</td>
                  <td>
                    <span className={claseEstadoIncidente(i.status)}>{TEXTO_ESTADO_INCIDENTE[i.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
