import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { esErrorDeConexion, mensajeDeError } from '../api/http';
import type { Expediente as ExpedienteApi, Pregunta, Respuesta, TurnoPreguntas } from '../api/inteligencia';
import {
  analizarIncidente,
  enviarARevision,
  obtenerExpediente,
  registrarEvidencia,
  responderPreguntas,
  revisarIncidente,
  siguientesPreguntas,
} from '../api/servicios';
import { Seccion, Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Aviso, Campo } from '../components/Campo';
import { useDni, useEsSupervisor } from '../context/SesionContext';
import { formatoFechaHora, formatoHora, formatoRango, formatoTemp } from '../lib/format';
import {
  claseEstadoIncidente,
  esEvidenciaDelSistema,
  nuevoClientId,
  TEXTO_CAUSA,
  TEXTO_ESTADO_INCIDENTE,
  TEXTO_EVIDENCIA,
  TEXTO_GENERADO,
} from '../lib/inteligencia';
import { borrar, claveUsuario, leer, guardar } from '../lib/storage';

type Mensaje = { tipo: 'error' | 'exito' | 'info' | 'alerta'; texto: string } | null;

const OPCIONES_SI_NO = ['Sí', 'No', 'No sé'];

/** Control de respuesta según el tipo de pregunta. */
function ControlRespuesta({ p, valor, onCambio }: { p: Pregunta; valor: string; onCambio(v: string): void }) {
  const id = `respuesta-${p.id}`;
  if (p.answerType === 'TEXTO') {
    return (
      <Campo id={id} etiqueta={p.text} ayuda={p.reason ?? undefined}>
        <textarea id={id} rows={2} maxLength={500} value={valor} onChange={(e) => onCambio(e.target.value)} />
      </Campo>
    );
  }
  const opciones = p.answerType === 'SI_NO' ? OPCIONES_SI_NO : p.options;
  return (
    <fieldset className="pregunta">
      <legend className="pregunta__texto">{p.text}</legend>
      {p.reason && <p className="campo__ayuda">{p.reason}</p>}
      <div className="segmentos" role="radiogroup" aria-label={p.text}>
        {opciones.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={valor === o}
            className={`segmento${valor === o ? ' segmento--activo' : ''}`}
            onClick={() => onCambio(o)}
          >
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Expediente() {
  const { id: idTexto } = useParams();
  const id = Number(idTexto);
  const dni = useDni();
  const supervisor = useEsSupervisor();
  const [exp, setExp] = useState<ExpedienteApi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turno, setTurno] = useState<TurnoPreguntas | null>(null);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [accion, setAccion] = useState('');
  const [tipoAccion, setTipoAccion] = useState<'ACCION' | 'NOTA'>('ACCION');
  const [notas, setNotas] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  // Un clientId por pregunta: reenviar la misma respuesta (p. ej. sin internet) no la duplica en el expediente.
  const clientIds = useRef<Record<number, string>>({});
  const clavePendientes = claveUsuario(dni, `incidente:${id}:pendientes`);

  const cargar = useCallback(async () => {
    try {
      setExp(await obtenerExpediente(id));
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [id]);

  /** Respuestas guardadas sin conexión: se reenvían al volver internet. */
  const enviarPendientes = useCallback(async () => {
    const pendientes = leer<Respuesta[]>(clavePendientes, []);
    if (pendientes.length === 0) return;
    try {
      setExp(await responderPreguntas(id, pendientes));
      borrar(clavePendientes);
      setMensaje({ tipo: 'exito', texto: 'Se enviaron las respuestas que estaban guardadas sin conexión.' });
    } catch {
      // sigue sin conexión: se intentará de nuevo
    }
  }, [id, clavePendientes]);

  useEffect(() => {
    void cargar().then(() => enviarPendientes());
    const alVolver = () => void enviarPendientes();
    window.addEventListener('online', alVolver);
    return () => window.removeEventListener('online', alVolver);
  }, [cargar, enviarPendientes]);

  async function ejecutar(nombre: string, fn: () => Promise<ExpedienteApi | void>, exito?: string) {
    setOcupado(nombre);
    setMensaje(null);
    try {
      const r = await fn();
      if (r) setExp(r);
      if (exito) setMensaje({ tipo: 'exito', texto: exito });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  async function pedirPreguntas() {
    setOcupado('preguntas');
    setMensaje(null);
    try {
      const t = await siguientesPreguntas(id);
      setTurno(t);
      await cargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  async function responder() {
    if (!exp) return;
    const lista: Respuesta[] = exp.questions
      .filter((q) => q.status === 'PENDIENTE' && respuestas[q.id]?.trim())
      .map((q) => {
        clientIds.current[q.id] ??= nuevoClientId();
        return { questionId: q.id, answer: respuestas[q.id].trim(), clientId: clientIds.current[q.id], observedAt: new Date().toISOString() };
      });
    if (lista.length === 0) {
      setMensaje({ tipo: 'info', texto: 'Responde al menos una pregunta.' });
      return;
    }
    setOcupado('responder');
    setMensaje(null);
    try {
      setExp(await responderPreguntas(id, lista));
      setRespuestas({});
      setMensaje({ tipo: 'exito', texto: 'Respuestas guardadas en el expediente.' });
    } catch (e) {
      if (esErrorDeConexion(e)) {
        guardar(clavePendientes, [...leer<Respuesta[]>(clavePendientes, []), ...lista]);
        setMensaje({ tipo: 'alerta', texto: 'Sin conexión: las respuestas quedaron guardadas y se enviarán al volver internet.' });
      } else {
        setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
      }
    } finally {
      setOcupado(null);
    }
  }

  if (error) {
    return (
      <>
        <BarraIntelligence activo="incident" />
        <Titulo>Incidente</Titulo>
        <Aviso tipo="error">{error}</Aviso>
        <Link to="/incidentes" className="enlace-flecha">Volver a VacTy Incident</Link>
      </>
    );
  }
  if (!exp) return <p className="cargando">Cargando el expediente…</p>;

  const inc = exp.incident;
  const f = exp.facts;
  const bloqueado = inc.status === 'EN_REVISION' || inc.status === 'REVISADO';
  const pendientes = exp.questions.filter((q) => q.status === 'PENDIENTE');
  const respondidas = exp.questions.filter((q) => q.status === 'RESPONDIDA');
  const a = exp.analysis;

  return (
    <>
      <BarraIntelligence activo="incident" />
      <p className="migas">
        <Link to="/incidentes">VacTy Incident</Link> / Expediente #{inc.id}
      </p>
      <Titulo>{`Incidente #${inc.id} · termo ${inc.contenedor}`}</Titulo>
      <p className="subtitulo">
        <span className={claseEstadoIncidente(inc.status)}>{TEXTO_ESTADO_INCIDENTE[inc.status]}</span> Causa calculada:{' '}
        <strong>{TEXTO_CAUSA[inc.cause]}</strong> · desde {formatoFechaHora(inc.startedAt)}
        {inc.endedAt ? ` hasta ${formatoHora(inc.endedAt)}` : ' (alerta aún abierta)'}
      </p>
      <Aviso tipo="info">{exp.disclaimer}</Aviso>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Hechos calculados por el sistema</h2>
        </div>
        {f ? (
          <dl className="datos">
            <div>
              <dt>Rango del termo</dt>
              <dd>{formatoRango(exp.rangeMin, exp.rangeMax)}</dd>
            </div>
            <div>
              <dt>Máxima</dt>
              <dd>
                {formatoTemp(f.max)} {f.maxAt && <small>a las {formatoHora(f.maxAt)}</small>}
              </dd>
            </div>
            <div>
              <dt>Mínima</dt>
              <dd>{formatoTemp(f.min)}</dd>
            </div>
            <div>
              <dt>Fuera de rango</dt>
              <dd>{f.minutesOutOfRange.toLocaleString('es-PE')} min</dd>
            </div>
            <div>
              <dt>Lecturas</dt>
              <dd>{f.points}</dd>
            </div>
            <div>
              <dt>Vacíos de medición</dt>
              <dd className={f.gaps.length ? 'texto-peligro' : undefined}>{f.gaps.length}</dd>
            </div>
          </dl>
        ) : (
          <p className="vacio">Calculando los hechos…</p>
        )}
        {f && f.gaps.length > 0 && (
          <p className="campo__ayuda">
            Lo que pasó durante los vacíos de medición es desconocido (intervalos de más de {f.gapThresholdSeconds} s sin lecturas).
          </p>
        )}
      </Seccion>

      {f && f.lots.length > 0 && (
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Lotes potencialmente expuestos</h2>
            <span className="etiqueta">Requieren evaluación según protocolo</span>
          </div>
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Vacuna</th>
                  <th scope="col">Lote</th>
                  <th scope="col">Vence</th>
                  <th scope="col">Rango de la vacuna</th>
                  <th scope="col">Observación</th>
                </tr>
              </thead>
              <tbody>
                {f.lots.map((l) => (
                  <tr key={l.lotId}>
                    <th scope="row">{l.vaccine}</th>
                    <td>{l.lotNumber}</td>
                    <td>{l.expiryDate ?? '—'}</td>
                    <td>{l.lotMin != null && l.lotMax != null ? formatoRango(l.lotMin, l.lotMax) : '—'}</td>
                    <td>
                      {l.lotRangeExceeded && <span className="chip chip--peligro">Rango superado</span>}{' '}
                      {l.sensitiveToCause && <span className="chip chip--alerta">{inc.cause === 'FRIO' ? 'Sensible a congelación' : 'Sensible al calor'}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>
      )}

      <div className="dos-columnas">
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Preguntas</h2>
            <span className="etiqueta">
              {exp.questions.length} de {exp.maxQuestions}
            </span>
          </div>
          {turno && (
            <p className="campo__ayuda">
              {turno.finished
                ? turno.finishedReason === 'LIMITE_PREGUNTAS'
                  ? 'Se llegó al máximo de preguntas.'
                  : 'No hay más datos útiles que preguntar.'
                : turno.generatedBy && turno.generatedBy !== 'EXISTENTES'
                  ? TEXTO_GENERADO[turno.generatedBy]
                  : null}
              {turno.aiMessage && ` Sin IA: ${turno.aiMessage}`}
            </p>
          )}
          {pendientes.length > 0 ? (
            <form
              className="formulario"
              onSubmit={(e) => {
                e.preventDefault();
                void responder();
              }}
            >
              {pendientes.map((q) => (
                <ControlRespuesta key={q.id} p={q} valor={respuestas[q.id] ?? ''} onCambio={(v) => setRespuestas((r) => ({ ...r, [q.id]: v }))} />
              ))}
              <div className="acciones">
                <button type="submit" className="boton boton--primario" disabled={ocupado != null || bloqueado}>
                  {ocupado === 'responder' ? 'Guardando…' : 'Guardar respuestas'}
                </button>
              </div>
            </form>
          ) : (
            !bloqueado && (
              <div className="acciones">
                <button type="button" className="boton boton--borde" onClick={() => void pedirPreguntas()} disabled={ocupado != null}>
                  {ocupado === 'preguntas' ? 'Buscando qué preguntar…' : 'Pedir preguntas'}
                </button>
              </div>
            )
          )}
          {respondidas.length > 0 && (
            <ul className="respondidas">
              {respondidas.map((q) => {
                const ev = exp.evidence.find((e) => e.code === q.evidenceCode);
                return (
                  <li key={q.id}>
                    <span>{q.text}</span>
                    <strong>{ev?.value ?? '—'}</strong>
                  </li>
                );
              })}
            </ul>
          )}

          {!bloqueado && (
            <form
              className="formulario"
              onSubmit={(e) => {
                e.preventDefault();
                void ejecutar(
                  'accion',
                  async () => {
                    const r = await registrarEvidencia(id, tipoAccion, accion.trim(), nuevoClientId());
                    setAccion('');
                    return r;
                  },
                  tipoAccion === 'ACCION' ? 'Acción registrada.' : 'Nota registrada.',
                );
              }}
            >
              <h3>Registrar una acción o nota</h3>
              <div className="segmentos" role="radiogroup" aria-label="Tipo de registro">
                {(['ACCION', 'NOTA'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={tipoAccion === k}
                    className={`segmento${tipoAccion === k ? ' segmento--activo' : ''}`}
                    onClick={() => setTipoAccion(k)}
                  >
                    {k === 'ACCION' ? 'Acción realizada' : 'Nota'}
                  </button>
                ))}
              </div>
              <Campo id="accion" etiqueta="Qué pasó o qué se hizo">
                <textarea id="accion" rows={2} maxLength={1000} value={accion} onChange={(e) => setAccion(e.target.value)} />
              </Campo>
              <button type="submit" className="boton boton--borde boton--chico" disabled={ocupado != null || accion.trim().length < 3}>
                {ocupado === 'accion' ? 'Guardando…' : 'Registrar'}
              </button>
            </form>
          )}
        </Seccion>

        <Seccion>
          <div className="seccion__cabecera">
            <h2>Evidencias</h2>
            <span className="etiqueta">{exp.evidence.length}</span>
          </div>
          <ul className="evidencias">
            {exp.evidence.map((e) => (
              <li key={e.code} className={esEvidenciaDelSistema(e.kind) ? 'evidencias__item--sistema' : undefined}>
                <span className="codigo" aria-label={`Evidencia ${e.code}`}>
                  {e.code}
                </span>
                <div>
                  <p>{e.statement}</p>
                  <p className="etiqueta">
                    {TEXTO_EVIDENCIA[e.kind]}
                    {e.observedAt && ` · ${formatoFechaHora(e.observedAt)}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Seccion>
      </div>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Análisis preliminar</h2>
          {!bloqueado && (
            <button type="button" className="boton boton--secundario boton--chico" onClick={() => void ejecutar('analisis', () => analizarIncidente(id))} disabled={ocupado != null}>
              {ocupado === 'analisis' ? 'Analizando…' : a ? 'Volver a analizar' : 'Analizar el expediente'}
            </button>
          )}
        </div>
        {!a ? (
          <p className="vacio">Aún no hay análisis. Responde las preguntas y pide el análisis.</p>
        ) : (
          <>
            <p className="etiqueta">
              Versión {a.version} · {TEXTO_GENERADO[a.generatedBy]}
              {a.model && ` · ${a.model}`} · {formatoFechaHora(a.createdAt)}
            </p>
            {a.aiMessage && <p className="campo__ayuda">Sin IA: {a.aiMessage}</p>}

            <h3>Hipótesis</h3>
            {a.hypotheses.length === 0 ? (
              <p className="vacio">Sin hipótesis{a.generatedBy === 'PLANTILLA' ? ' (el análisis sin IA no propone causas)' : ''}.</p>
            ) : (
              <ul className="hipotesis">
                {a.hypotheses.map((h) => (
                  <li key={h.statement}>
                    <p>
                      <span className="chip chip--alerta">No confirmada</span> <span className="etiqueta">Confianza {h.confidence.toLowerCase()}</span>
                    </p>
                    <p>{h.statement}</p>
                    <p className="etiqueta">
                      Apoyan: {h.supportingEvidence.join(', ')}
                      {h.contradictingEvidence.length > 0 && ` · Contradicen: ${h.contradictingEvidence.join(', ')}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {a.contradictions.length > 0 && (
              <>
                <h3>Contradicciones</h3>
                <ul className="lista-simple">
                  {a.contradictions.map((c) => (
                    <li key={c.description}>
                      {c.description} <span className="etiqueta">({c.evidence.join(', ')})</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <h3>Lo que falta saber</h3>
            <ul className="lista-simple">
              {a.unknowns.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>

            <h3>Cronología preliminar</h3>
            <ol className="linea-tiempo linea-tiempo--compacta">
              {a.timeline.map((t, i) => (
                <li key={`${i}-${t.fact}`} className="linea-tiempo__item">
                  <strong>{t.fact}</strong>
                  <span className="linea-tiempo__meta">
                    {t.at ? formatoFechaHora(t.at) : 'Momento desconocido'} · {t.evidence.join(', ')}
                  </span>
                </li>
              ))}
            </ol>

            {a.sources.length > 0 && (
              <p className="etiqueta">Fuentes (protocolos aprobados): {a.sources.map((s) => s.citation).join(' · ')}</p>
            )}
          </>
        )}
      </Seccion>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Revisión</h2>
        </div>
        {exp.review.submittedAt && (
          <p>
            Enviado a revisión: {formatoFechaHora(exp.review.submittedAt)}
            {exp.review.reviewedAt && ` · Revisado: ${formatoFechaHora(exp.review.reviewedAt)}`}
          </p>
        )}
        {exp.review.notes && (
          <p>
            <strong>Observaciones del supervisor:</strong> {exp.review.notes}
          </p>
        )}
        {!bloqueado && (
          <>
            <p className="campo__ayuda">Al enviarlo a revisión, el expediente ya no se puede modificar.</p>
            <button type="button" className="boton boton--primario" onClick={() => void ejecutar('enviar', () => enviarARevision(id), 'Expediente enviado a revisión.')} disabled={ocupado != null}>
              {ocupado === 'enviar' ? 'Enviando…' : 'Enviar a revisión'}
            </button>
          </>
        )}
        {inc.status === 'EN_REVISION' && supervisor && (
          <form
            className="formulario"
            onSubmit={(e) => {
              e.preventDefault();
              void ejecutar('revisar', () => revisarIncidente(id, notas.trim()), 'Expediente marcado como revisado.');
            }}
          >
            <Campo id="notas-revision" etiqueta="Observaciones (opcional)">
              <textarea id="notas-revision" rows={3} maxLength={1000} value={notas} onChange={(e) => setNotas(e.target.value)} />
            </Campo>
            <button type="submit" className="boton boton--secundario" disabled={ocupado != null}>
              {ocupado === 'revisar' ? 'Guardando…' : 'Marcar como revisado'}
            </button>
          </form>
        )}
        {inc.status === 'EN_REVISION' && !supervisor && <p className="vacio">Esperando la revisión del supervisor.</p>}
      </Seccion>
    </>
  );
}
