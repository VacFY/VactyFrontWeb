import type {
  CausaIncidente,
  EstadoIncidente,
  NivelRiesgo,
  PatronPronostico,
  Prediccion,
  TipoEvidencia,
} from '../api/inteligencia';

export const TEXTO_NIVEL: Record<NivelRiesgo, string> = { BAJO: 'Riesgo bajo', MEDIO: 'Riesgo medio', ALTO: 'Riesgo alto' };

export const TEXTO_PATRON: Record<PatronPronostico, string> = {
  CALENTAMIENTO: 'La temperatura sube',
  ENFRIAMIENTO: 'La temperatura baja',
  OSCILACION: 'Sube y baja como cuando se abre el termo',
  ESTABLE: 'Temperatura estable',
  SIN_DATOS: 'Sin lecturas suficientes',
};

/** Clase de chip según el nivel: los mismos colores de estado que el resto del panel. */
export function claseNivel(p: Pick<Prediccion, 'level' | 'estimable'>): string {
  if (!p.estimable) return 'chip';
  return p.level === 'ALTO' ? 'chip chip--peligro' : p.level === 'MEDIO' ? 'chip chip--alerta' : 'chip chip--ok';
}

/** Frase principal del pronóstico, igual de corta que en la app móvil. */
export function titularPronostico(p: Prediccion): string {
  if (!p.estimable) return 'El riesgo no puede estimarse: faltan lecturas';
  if (p.outOfRange) return 'La temperatura ya está fuera de rango';
  if (p.minutesToLimit != null && p.minutesToLimit <= 30) {
    return `Posible salida de rango en ~${Math.max(1, Math.round(p.minutesToLimit))} min`;
  }
  if (p.pattern === 'CALENTAMIENTO') return 'Calentamiento progresivo';
  if (p.pattern === 'ENFRIAMIENTO') return 'Enfriamiento progresivo';
  if (p.pattern === 'OSCILACION') return 'Oscilaciones compatibles con aperturas';
  return 'Sin señal de riesgo en los próximos minutos';
}

export const TEXTO_ESTADO_INCIDENTE: Record<EstadoIncidente, string> = {
  ABIERTO: 'Abierto',
  EN_INVESTIGACION: 'En investigación',
  EN_REVISION: 'En revisión',
  REVISADO: 'Revisado',
};

export function claseEstadoIncidente(estado: EstadoIncidente): string {
  return estado === 'REVISADO' ? 'chip chip--ok' : estado === 'EN_REVISION' ? 'chip chip--estado-acknowledged' : 'chip chip--alerta';
}

export const TEXTO_CAUSA: Record<CausaIncidente, string> = {
  CALOR: 'Calor',
  FRIO: 'Frío',
  SIN_DATOS: 'Sin datos del sensor',
  OTRO: 'Otro',
};

export const TEXTO_EVIDENCIA: Record<TipoEvidencia, string> = {
  SENSOR: 'Sensor',
  ALERTA: 'Alerta',
  LOTE: 'Lote',
  RESPUESTA: 'Respuesta',
  ACCION: 'Acción',
  NOTA: 'Nota',
};

/** Evidencias que calcula el sistema (las demás las aporta el personal). */
export function esEvidenciaDelSistema(tipo: TipoEvidencia): boolean {
  return tipo === 'SENSOR' || tipo === 'ALERTA' || tipo === 'LOTE';
}

export const TEXTO_GENERADO: Record<string, string> = {
  IA: 'Redactado con IA',
  PLANTILLA: 'Plantilla (sin IA)',
  USUARIO: 'Corregido por el personal',
  MIXTO: 'IA y plantilla',
  BANCO: 'Banco de preguntas (sin IA)',
};

/** Id para reenviar sin duplicar (respuestas y acciones). */
export function nuevoClientId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const dolar = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatoDolares(valor: number | null | undefined): string {
  return valor == null ? '—' : dolar.format(valor);
}

/* ── Los tres módulos de VacTy Intelligence ─────────────────────── */

export type ClaveModulo = 'predict' | 'incident' | 'report';

export type Modulo = {
  clave: ClaveModulo;
  /** Orden en el que acompañan a la vacunación: antes, durante y después. */
  paso: 1 | 2 | 3;
  momento: 'Antes' | 'Durante' | 'Después';
  nombre: string;
  /** La pregunta que responde, en palabras de quien vacuna. */
  pregunta: string;
  descripcion: string;
  href: string;
};

export const MODULOS: Record<ClaveModulo, Modulo> = {
  predict: {
    clave: 'predict',
    paso: 1,
    momento: 'Antes',
    nombre: 'VacTy Predict',
    pregunta: '¿Algún termo va a salir de rango?',
    descripcion: 'Anticipa con las lecturas del sensor si un termo va a salir de rango y sugiere qué revisar a tiempo.',
    href: '/predict',
  },
  incident: {
    clave: 'incident',
    paso: 2,
    momento: 'Durante',
    nombre: 'VacTy Incident',
    pregunta: '¿Qué pasó cuando salió de rango?',
    descripcion: 'Arma el expediente de cada salida de rango: hechos del sistema, preguntas al personal y posibles causas.',
    href: '/incidentes',
  },
  report: {
    clave: 'report',
    paso: 3,
    momento: 'Después',
    nombre: 'VacTy Report',
    pregunta: '¿Cómo fue la jornada?',
    descripcion: 'Resume la jornada o un periodo en un informe técnico con cifras calculadas por el sistema.',
    href: '/informes',
  },
};

export const LISTA_MODULOS: Modulo[] = [MODULOS.predict, MODULOS.incident, MODULOS.report];
