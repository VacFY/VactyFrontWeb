import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import type { ClaveSeccion, Informe as InformeApi, VersionInforme } from '../api/inteligencia';
import { aprobarInforme, corregirInforme, obtenerInforme, urlInformeHtml, versionesInforme } from '../api/servicios';
import { Seccion, Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Aviso, Campo } from '../components/Campo';
import { useEsSupervisor } from '../context/SesionContext';
import { formatoFechaHora } from '../lib/format';
import { TEXTO_GENERADO } from '../lib/inteligencia';

/** Cifras que se muestran del informe (todas calculadas por el backend). */
const CIFRAS: { clave: string; nombre: string }[] = [
  { clave: 'temp.lecturas', nombre: 'Lecturas' },
  { clave: 'temp.min', nombre: 'Mínima (°C)' },
  { clave: 'temp.max', nombre: 'Máxima (°C)' },
  { clave: 'temp.promedio', nombre: 'Promedio (°C)' },
  { clave: 'temp.pct_en_rango', nombre: 'Tiempo en rango (%)' },
  { clave: 'temp.minutos_fuera', nombre: 'Minutos fuera de rango' },
  { clave: 'temp.vacios', nombre: 'Vacíos de medición' },
  { clave: 'alertas.total', nombre: 'Alertas' },
  { clave: 'incidentes.pendientes', nombre: 'Incidentes pendientes' },
  { clave: 'dosis.total', nombre: 'Dosis aplicadas' },
];

export function Informe() {
  const { id: idTexto } = useParams();
  const id = Number(idTexto);
  const supervisor = useEsSupervisor();
  const [informe, setInforme] = useState<InformeApi | null>(null);
  const [versiones, setVersiones] = useState<VersionInforme[]>([]);
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [editando, setEditando] = useState(false);
  const [textos, setTextos] = useState<Partial<Record<ClaveSeccion, string>>>({});
  const [nota, setNota] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [r, v] = await Promise.all([obtenerInforme(id, version), versionesInforme(id)]);
      setInforme(r);
      setVersiones(v);
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [id, version]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  function empezarEdicion() {
    if (!informe) return;
    setTextos(Object.fromEntries(informe.sections.map((s) => [s.key, s.text])));
    setNota('');
    setEditando(true);
  }

  async function guardar() {
    if (!informe) return;
    const cambiadas = informe.sections
      .filter((s) => textos[s.key] != null && textos[s.key]!.trim() !== s.text.trim())
      .map((s) => ({ key: s.key, text: textos[s.key]!.trim() }));
    if (cambiadas.length === 0) {
      setEditando(false);
      return;
    }
    setOcupado('guardar');
    setMensaje(null);
    try {
      setInforme(await corregirInforme(id, cambiadas, nota.trim()));
      setVersion(undefined);
      setVersiones(await versionesInforme(id));
      setEditando(false);
      setMensaje({ tipo: 'exito', texto: 'Se guardó una versión nueva con tu corrección.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  async function aprobar() {
    setOcupado('aprobar');
    setMensaje(null);
    try {
      setInforme(await aprobarInforme(id));
      setMensaje({ tipo: 'exito', texto: 'Informe aprobado.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  if (error) {
    return (
      <>
        <BarraIntelligence activo="report" />
        <Titulo>Informe</Titulo>
        <Aviso tipo="error">{error}</Aviso>
        <Link to="/informes" className="enlace-flecha">Volver a VacTy Report</Link>
      </>
    );
  }
  if (!informe) return <p className="cargando">Cargando el informe…</p>;

  const r = informe.report;
  const v = informe.version;
  const actual = v.version === r.currentVersion;
  const m = informe.metrics;

  return (
    <>
      <BarraIntelligence activo="report" />
      <p className="migas">
        <Link to="/informes">VacTy Report</Link> / {r.scopeType === 'JORNADA' ? `Jornada #${r.jornadaId}` : `Periodo #${r.id}`}
      </p>
      <Titulo>{`Informe del termo ${r.contenedor}`}</Titulo>
      <p className="subtitulo">
        {m['establecimiento'] && m['establecimiento'] !== '—' ? `${m['establecimiento']} · ` : ''}
        {m['periodo.desde']} – {m['periodo.hasta']}{' '}
        <span className={r.status === 'APROBADO' ? 'chip chip--ok' : 'chip chip--alerta'}>
          {r.status === 'APROBADO' ? `Aprobado (v${r.approvedVersion})` : 'Borrador'}
        </span>
      </p>
      <p className="etiqueta">
        Versión {v.version} · {TEXTO_GENERADO[v.generatedBy]} · {formatoFechaHora(v.createdAt)}
        {v.model && ` · ${v.model}`}
        {v.note && ` · “${v.note}”`}
      </p>
      {v.aiMessage && <p className="campo__ayuda">{v.aiMessage}</p>}
      {!actual && <Aviso tipo="info">Estás viendo una versión anterior. La actual es la v{r.currentVersion}.</Aviso>}
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}

      <div className="acciones">
        <a className="boton boton--borde boton--chico" href={urlInformeHtml(r.id, v.version)} target="_blank" rel="noreferrer">
          Ver para imprimir
        </a>
        {actual && !editando && (
          <button type="button" className="boton boton--borde boton--chico" onClick={empezarEdicion}>
            Corregir
          </button>
        )}
        {actual && supervisor && r.status !== 'APROBADO' && !editando && (
          <button type="button" className="boton boton--secundario boton--chico" onClick={() => void aprobar()} disabled={ocupado != null}>
            {ocupado === 'aprobar' ? 'Aprobando…' : 'Aprobar esta versión'}
          </button>
        )}
      </div>

      <dl className="datos datos--informe">
        {CIFRAS.map((c) => (
          <div key={c.clave}>
            <dt>{c.nombre}</dt>
            <dd>{m[c.clave] ?? '—'}</dd>
          </div>
        ))}
      </dl>
      <p className="campo__ayuda">Cifras calculadas por el sistema con los registros del periodo.</p>
      {informe.readingsTruncated && <Aviso tipo="alerta">El periodo tiene más lecturas de las que se procesan: se usaron las primeras.</Aviso>}

      {editando ? (
        <form
          className="formulario"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <p className="campo__ayuda">
            Puedes escribir cifras o usar marcadores como <code>{'{{temp.max}}'}</code>, que el sistema reemplaza con su valor.
          </p>
          {informe.sections.map((s) => (
            <Campo key={s.key} id={`seccion-${s.key}`} etiqueta={s.title}>
              <textarea
                id={`seccion-${s.key}`}
                rows={4}
                maxLength={3000}
                value={textos[s.key] ?? ''}
                onChange={(e) => setTextos((t) => ({ ...t, [s.key]: e.target.value }))}
              />
            </Campo>
          ))}
          <Campo id="nota-version" etiqueta="Motivo de la corrección (opcional)">
            <input id="nota-version" maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} />
          </Campo>
          <div className="acciones">
            <button type="submit" className="boton boton--primario" disabled={ocupado != null}>
              {ocupado === 'guardar' ? 'Guardando…' : 'Guardar como versión nueva'}
            </button>
            <button type="button" className="boton boton--borde" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        informe.sections.map((s) => (
          <Seccion key={s.key}>
            <div className="seccion__cabecera">
              <h2>{s.title}</h2>
              <span className="chip">{TEXTO_GENERADO[s.generatedBy]}</span>
            </div>
            <p className="texto-informe">{s.renderedText}</p>
            {s.refs.length > 0 && <p className="etiqueta">Registros: {s.refs.join(', ')}</p>}
          </Seccion>
        ))
      )}

      <div className="dos-columnas">
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Incidentes</h2>
          </div>
          {informe.incidents.length === 0 ? (
            <p className="vacio">Sin incidentes en el periodo.</p>
          ) : (
            <ul className="lista-simple">
              {informe.incidents.map((i) => (
                <li key={i.id}>
                  <Link to={`/incidentes/${i.id}`}>Incidente #{i.id}</Link> · {formatoFechaHora(i.startedAt)}{' '}
                  <span className={i.reviewed ? 'chip chip--ok' : 'chip chip--alerta'}>{i.reviewed ? 'Revisado' : 'Pendiente de evaluación'}</span>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Pendientes</h2>
          </div>
          {informe.pending.length === 0 ? (
            <p className="vacio vacio--ok">
              <span className="vacio__icono" aria-hidden="true">
                ✓
              </span>
              Sin pendientes.
            </p>
          ) : (
            <ul className="lista-simple">
              {informe.pending.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>

      {informe.doses.length > 0 && (
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Dosis aplicadas</h2>
          </div>
          <ul className="lista-simple">
            {informe.doses.map((d) => (
              <li key={d.vaccineId}>
                {d.vaccine}: <strong>{d.doses}</strong>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {informe.actions.length > 0 && (
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Acciones registradas</h2>
          </div>
          <ul className="lista-simple">
            {informe.actions.map((a, i) => (
              <li key={`${i}-${a.description}`}>
                {a.description} <span className="etiqueta">· {a.source}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Versiones</h2>
        </div>
        <ol className="linea-tiempo linea-tiempo--compacta">
          {versiones.map((ver) => (
            <li key={ver.version} className="linea-tiempo__item">
              <button type="button" className="enlace-boton" onClick={() => setVersion(ver.version === r.currentVersion ? undefined : ver.version)}>
                Versión {ver.version}
              </button>
              <span className="linea-tiempo__meta">
                {TEXTO_GENERADO[ver.generatedBy]} · {formatoFechaHora(ver.createdAt)}
                {ver.note && ` · “${ver.note}”`}
              </span>
            </li>
          ))}
        </ol>
      </Seccion>

      <p className="campo__ayuda">{informe.disclaimer}</p>
    </>
  );
}
