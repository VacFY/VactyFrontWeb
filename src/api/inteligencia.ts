// Tipos de VacTy Intelligence (contrato: README de VacfyBackend, sección "VacTy Intelligence").
// Los cálculos los hace el backend; la IA solo explica, pregunta y redacta.

export type NivelRiesgo = 'BAJO' | 'MEDIO' | 'ALTO';
export type PatronPronostico = 'CALENTAMIENTO' | 'ENFRIAMIENTO' | 'OSCILACION' | 'ESTABLE' | 'SIN_DATOS';
/** IA = redactado por la IA; PLANTILLA = sin IA (apagada, sin presupuesto o falló); USUARIO = corregido a mano. */
export type GeneradoPor = 'IA' | 'PLANTILLA' | 'USUARIO' | 'MIXTO';

export interface EstadoIA {
  aiEnabled: boolean;
  provider: string;
  model: string | null;
  reason: string | null;
  monthlyBudgetUsd: number | null;
  spentThisMonthUsd: number | null;
  prompts: string[];
}

/** Procedimiento preventivo sugerido. approved=false: BORRADOR, aún no aprobado por el personal de salud. */
export interface Procedimiento {
  code: string;
  version: number;
  status: string;
  approved: boolean;
  title: string;
  text: string;
}

export interface Prediccion {
  contenedor: string;
  level: NivelRiesgo;
  pattern: PatronPronostico;
  cause: 'CALOR' | 'FRIO' | null;
  temperature: number | null;
  rangeMin: number;
  rangeMax: number;
  profileName: string | null;
  slopePerMinute: number;
  acceleration: number;
  minutesToLimit: number | null;
  confidence: number;
  openings: number;
  factors: string[];
  /** false = no hay lecturas suficientes: el riesgo no puede estimarse. */
  estimable: boolean;
  outOfRange: boolean;
  windowMinutes: number;
  quality: { points: number; spanSeconds: number; maxGapSeconds: number };
  computedAt: string;
  procedure: Procedimiento | null;
  disclaimer: string;
}

export interface Explicacion {
  contenedor: string;
  generatedBy: 'IA' | 'PLANTILLA';
  summary: string;
  steps: string[];
  requiresSupervisor: boolean;
  level: NivelRiesgo;
  forecastComputedAt: string;
  procedure: Procedimiento | null;
  model: string | null;
  promptVersion: string | null;
  /** Por qué no se usó la IA (null si se usó). */
  aiMessage: string | null;
  disclaimer: string;
}

// ── Incidentes ─────────────────────────────────────────────────
export type EstadoIncidente = 'ABIERTO' | 'EN_INVESTIGACION' | 'EN_REVISION' | 'REVISADO';
export type CausaIncidente = 'CALOR' | 'FRIO' | 'SIN_DATOS' | 'OTRO';
export type TipoRespuesta = 'SI_NO' | 'OPCION' | 'TEXTO';

export interface IncidenteResumen {
  id: number;
  contenedor: string;
  alertId: number | null;
  alertType: string | null;
  cause: CausaIncidente;
  status: EstadoIncidente;
  startedAt: string;
  endedAt: string | null;
  minTemp: number | null;
  maxTemp: number | null;
  minutesOutOfRange: number | null;
  exposedLots: number | null;
  questionsAsked: number | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface LoteExpuesto {
  lotId: number;
  vaccine: string;
  lotNumber: string;
  expiryDate: string | null;
  registeredAt: string;
  closedAt: string | null;
  lotMin: number | null;
  lotMax: number | null;
  lotRangeExceeded: boolean;
  sensitiveToCause: boolean;
}

export interface HechosIncidente {
  startedAt: string;
  endedAt: string;
  ongoing: boolean;
  rangeMin: number;
  rangeMax: number;
  points: number;
  min: number | null;
  minAt: string | null;
  max: number | null;
  maxAt: string | null;
  avg: number | null;
  minutesOutOfRange: number;
  firstOutAt: string | null;
  gaps: { from: string; to: string; seconds: number }[];
  maxGapSeconds: number;
  gapThresholdSeconds: number;
  lots: LoteExpuesto[];
}

export type TipoEvidencia = 'SENSOR' | 'ALERTA' | 'LOTE' | 'RESPUESTA' | 'ACCION' | 'NOTA';

export interface Evidencia {
  code: string;
  kind: TipoEvidencia;
  factKey: string | null;
  statement: string;
  value: string | null;
  source: string | null;
  observedAt: string | null;
  createdBy: string;
  createdAt: string;
}

export interface Pregunta {
  id: number;
  factKey: string;
  text: string;
  answerType: TipoRespuesta;
  options: string[];
  reason: string | null;
  origin: 'IA' | 'BANCO';
  status: 'PENDIENTE' | 'RESPONDIDA';
  evidenceCode: string | null;
  createdAt: string;
  answeredAt: string | null;
}

export interface Hipotesis {
  statement: string;
  supportingEvidence: string[];
  contradictingEvidence: string[];
  confidence: 'BAJA' | 'MEDIA';
  /** Siempre NO_CONFIRMADA: el expediente no demuestra causas. */
  status: 'NO_CONFIRMADA';
}

export interface Analisis {
  version: number;
  generatedBy: 'IA' | 'PLANTILLA';
  hypotheses: Hipotesis[];
  contradictions: { description: string; evidence: string[] }[];
  unknowns: string[];
  timeline: { at: string | null; fact: string; evidence: string[] }[];
  sources: { fragmentId: string; citation: string }[];
  model: string | null;
  promptVersion: string | null;
  aiMessage: string | null;
  createdAt: string;
}

export interface Expediente {
  incident: IncidenteResumen;
  rangeMin: number;
  rangeMax: number;
  profileName: string | null;
  facts: HechosIncidente | null;
  evidence: Evidencia[];
  questions: Pregunta[];
  analysis: Analisis | null;
  review: {
    submittedBy: string | null;
    submittedAt: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    notes: string | null;
    closingReason: string | null;
  };
  maxQuestions: number;
  disclaimer: string;
}

export interface TurnoPreguntas {
  incidentId: number;
  questions: Pregunta[];
  finished: boolean;
  finishedReason: 'LIMITE_PREGUNTAS' | 'SIN_MAS_PREGUNTAS' | null;
  /** IA, BANCO (sin IA) o EXISTENTES (había preguntas pendientes). */
  generatedBy: 'IA' | 'BANCO' | 'EXISTENTES' | null;
  aiMessage: string | null;
  asked: number;
  maxQuestions: number;
}

export interface Respuesta {
  questionId: number;
  answer: string;
  /** Id generado en el cliente: reenviar la misma respuesta no la duplica. */
  clientId: string;
  observedAt?: string;
}

// ── Informes ───────────────────────────────────────────────────
export type ClaveSeccion = 'RESUMEN_OPERATIVO' | 'CONDICIONES_TERMICAS' | 'INCIDENTES' | 'ACCIONES' | 'PENDIENTES';

export interface InformeResumen {
  id: number;
  contenedor: string;
  scopeType: 'JORNADA' | 'PERIODO';
  jornadaId: number | null;
  periodFrom: string;
  periodTo: string;
  status: 'BORRADOR' | 'APROBADO';
  currentVersion: number;
  approvedVersion: number | null;
  createdBy: string;
  createdAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
}

export interface SeccionInforme {
  key: ClaveSeccion;
  title: string;
  /** Con marcadores {{clave}}. */
  text: string;
  /** Con las cifras del sistema. */
  renderedText: string;
  refs: string[];
  generatedBy: 'IA' | 'PLANTILLA' | 'USUARIO';
}

export interface VersionInforme {
  version: number;
  generatedBy: GeneradoPor;
  authorId: string;
  note: string | null;
  model: string | null;
  promptVersion: string | null;
  aiMessage: string | null;
  createdAt: string;
}

export interface Informe {
  report: InformeResumen;
  version: VersionInforme;
  sections: SeccionInforme[];
  metrics: Record<string, string>;
  alerts: { ref: string; id: number; type: string; severity: string; status: string; title: string; startedAt: string; resolvedAt: string | null }[];
  incidents: { ref: string; id: number; cause: string; status: string; startedAt: string; endedAt: string | null; exposedLots: number | null; reviewed: boolean }[];
  lots: { ref: string; id: number; vaccine: string; lotNumber: string; expiryDate: string | null; status: string; registeredAt: string; closedAt: string | null; closeReason: string | null }[];
  doses: { vaccineId: number; vaccine: string; doses: number }[];
  actions: { ref: string; description: string; at: string | null; source: string }[];
  pending: string[];
  readingsTruncated: boolean;
  disclaimer: string;
}

// ── Protocolos ─────────────────────────────────────────────────
export interface Protocolo {
  id: number;
  code: string;
  version: number;
  kind: 'PROTOCOLO' | 'PROCEDIMIENTO';
  title: string;
  source: string | null;
  status: 'BORRADOR' | 'APROBADO' | 'REEMPLAZADO';
  createdBy: string | null;
  createdAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  fragments: number;
  content: string | null;
}
