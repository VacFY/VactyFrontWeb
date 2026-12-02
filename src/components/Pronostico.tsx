import { useCallback, useEffect, useState } from 'react';
import { esErrorDeConexion, mensajeDeError } from '../api/http';
import type { Explicacion, Prediccion } from '../api/inteligencia';
import { explicarPrediccion, obtenerPrediccion } from '../api/servicios';
import { formatoFechaHora, formatoHora } from '../lib/format';
import { claseNivel, TEXTO_GENERADO, TEXTO_NIVEL, TEXTO_PATRON, titularPronostico } from '../lib/inteligencia';
import { Aviso } from './Campo';

const REFRESCO_MS = 20_000;

/** Procedimiento sugerido, marcado como borrador mientras el personal de salud no lo apruebe. */
function Procedimiento({ p }: { p: NonNullable<Prediccion['procedure']> }) {
  return (
    <p className="procedimiento">
      <span className={p.approved ? 'chip chip--ok' : 'chip'}>{p.approved ? `${p.code} · aprobado` : `${p.code} · borrador`}</span>
      {p.text}
    </p>
  );
}

/**
 * VacTy Predict en el panel: el pronóstico lo calcula el backend con cada lectura (sin IA). La IA solo lo explica
 * cuando se pide; si no está disponible, el backend responde con una explicación de plantilla.
 */
export function Pronostico({ contenedor }: { contenedor: string }) {
  const [prediccion, setPrediccion] = useState<Prediccion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [explicacion, setExplicacion] = useState<Explicacion | null>(null);
  const [explicando, setExplicando] = useState(false);
  const [errorExplicacion, setErrorExplicacion] = useState<string | null>(null);

  const cargar = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const p = await obtenerPrediccion(contenedor, signal);
        setPrediccion(p);
        setError(null);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setError(esErrorDeConexion(e) ? 'Sin conexión: el pronóstico se actualizará al volver la conexión.' : mensajeDeError(e));
      }
    },
    [contenedor],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    setPrediccion(null);
    setExplicacion(null);
    void cargar(ctrl.signal);
    const id = window.setInterval(() => void cargar(ctrl.signal), REFRESCO_MS);
    return () => {
      ctrl.abort();
      window.clearInterval(id);
    };
  }, [cargar]);

  async function explicar() {
    setExplicando(true);
    setErrorExplicacion(null);
    try {
      setExplicacion(await explicarPrediccion(contenedor));
    } catch (e) {
      setErrorExplicacion(mensajeDeError(e));
    } finally {
      setExplicando(false);
    }
  }

  if (!prediccion) {
    return error ? <Aviso tipo="alerta">{error}</Aviso> : <p className="cargando">Calculando el pronóstico…</p>;
  }

  const p = prediccion;
  // La explicación corresponde a un pronóstico anterior si cambió el nivel.
  const desactualizada = explicacion != null && explicacion.level !== p.level;

  return (
    <div className="pronostico" aria-live="polite">
      <p className="pronostico__cabecera">
        <span className={claseNivel(p)}>{p.estimable ? TEXTO_NIVEL[p.level] : 'Sin datos'}</span>
        <span className="etiqueta">
          {TEXTO_PATRON[p.pattern]}
          {p.estimable && ` · confianza ${Math.round(p.confidence * 100)} % · ${p.quality.points} lecturas`}
        </span>
      </p>
      <p className={`pronostico__titular pronostico__titular--${p.estimable ? p.level.toLowerCase() : 'sin-datos'}`}>
        {titularPronostico(p)}
      </p>
      {p.factors.length > 0 && (
        <ul className="pronostico__factores">
          {p.factors.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {p.procedure && <Procedimiento p={p.procedure} />}
      {error && <Aviso tipo="alerta">{error}</Aviso>}

      <div className="acciones">
        <button type="button" className="boton boton--borde boton--chico" onClick={() => void explicar()} disabled={explicando || !p.estimable}>
          {explicando ? 'Generando explicación…' : explicacion ? 'Explicar de nuevo' : 'Explicar el pronóstico'}
        </button>
        <span className="etiqueta">Calculado a las {formatoHora(p.computedAt)}</span>
      </div>
      {!p.estimable && <p className="campo__ayuda">La explicación necesita lecturas del sensor.</p>}
      {errorExplicacion && <Aviso tipo="error">{errorExplicacion}</Aviso>}

      {explicacion && (
        <div className="explicacion">
          <p className="explicacion__origen">
            <span className="chip">{TEXTO_GENERADO[explicacion.generatedBy]}</span>
            {explicacion.model && <span className="etiqueta">{explicacion.model}</span>}
            <span className="etiqueta">{formatoFechaHora(explicacion.forecastComputedAt)}</span>
          </p>
          {desactualizada && <Aviso tipo="alerta">El pronóstico cambió desde esta explicación. Pide una nueva.</Aviso>}
          {explicacion.aiMessage && <p className="campo__ayuda">Sin IA: {explicacion.aiMessage}</p>}
          <p>{explicacion.summary}</p>
          <ol className="explicacion__pasos">
            {explicacion.steps.map((paso, i) => (
              <li key={`${i}-${paso}`}>{paso}</li>
            ))}
          </ol>
          {explicacion.requiresSupervisor && (
            <p className="texto-peligro">Avisa al responsable de cadena de frío.</p>
          )}
          <p className="campo__ayuda">{explicacion.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
