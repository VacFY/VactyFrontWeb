import { useCallback, useEffect, useState } from 'react';
import { mensajeDeError } from '../api/http';
import type { Prediccion } from '../api/inteligencia';
import { obtenerPrediccion } from '../api/servicios';
import type { Termo } from '../api/tipos';

const REFRESCO_MS = 30_000;

/**
 * Pronóstico de VacTy Predict para cada termo, renovado cada 30 s. Si el de un termo falla, queda el mensaje de error
 * en su lugar para mostrarlo en su fila sin perder los demás.
 */
export function usePredicciones(termos: Termo[]): Record<string, Prediccion | string> {
  const [predicciones, setPredicciones] = useState<Record<string, Prediccion | string>>({});

  const cargar = useCallback(async () => {
    const resultados = await Promise.allSettled(termos.map((t) => obtenerPrediccion(t.contenedor)));
    const mapa: Record<string, Prediccion | string> = {};
    resultados.forEach((r, i) => {
      mapa[termos[i].contenedor] = r.status === 'fulfilled' ? r.value : mensajeDeError(r.reason);
    });
    setPredicciones(mapa);
  }, [termos]);

  useEffect(() => {
    void cargar();
    const id = window.setInterval(() => void cargar(), REFRESCO_MS);
    return () => window.clearInterval(id);
  }, [cargar]);

  return predicciones;
}

/** Cuántos termos tienen un pronóstico estimable con ese nivel. */
export function contarNivel(predicciones: Record<string, Prediccion | string>, nivel: Prediccion['level']): number {
  return Object.values(predicciones).filter((p) => typeof p !== 'string' && p.estimable && p.level === nivel).length;
}
