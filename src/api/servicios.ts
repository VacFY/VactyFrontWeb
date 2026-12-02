import { API_URL } from '../config';
import { solicitar } from './http';
import type {
  ClaveSeccion,
  EstadoIA,
  Explicacion,
  Expediente,
  IncidenteResumen,
  Informe,
  InformeResumen,
  Prediccion,
  Protocolo,
  Respuesta,
  TurnoPreguntas,
  VersionInforme,
} from './inteligencia';
import type {
  Alerta,
  Asignacion,
  ClaveTermo,
  DosisJornada,
  FiltroAlertas,
  Jornada,
  LecturaCodigo,
  Lectura,
  LoteApi,
  NuevoLote,
  Perfil,
  ResultadoVinculo,
  Termo,
  Vacuna,
} from './tipos';

const ruta = (texto: string) => encodeURIComponent(texto);

// ── Autenticación y perfil ─────────────────────────────────────
export function iniciarSesion(dni: string, contrasena: string) {
  return solicitar('/api/v1/authentication/sign-in', {
    method: 'POST',
    body: { userDni: dni, userPassword: contrasena },
    ignorar401: true,
    mensajes: { 400: 'DNI o contraseña incorrectos.', 500: 'DNI o contraseña incorrectos.' },
  });
}

export function registrarse(dni: string, contrasena: string) {
  return solicitar('/api/v1/authentication/sign-up', {
    method: 'POST',
    body: { userDni: dni, userPassword: contrasena },
    ignorar401: true,
    mensajes: { 500: 'Ese DNI ya tiene una cuenta. Inicia sesión.' },
  });
}

export function cerrarSesion() {
  return solicitar('/api/v1/authentication/sign-out', { method: 'POST', ignorar401: true });
}

/** Ticket de un solo uso (60 s) para abrir un WebSocket: la cookie no viaja si el front está en otro dominio. */
export function pedirTicketWs() {
  return solicitar<{ ticket: string; expiresInSeconds: number }>('/api/v1/authentication/ws-ticket', { method: 'POST' });
}

export function obtenerPerfil() {
  return solicitar<Perfil>('/api/v1/profile', { ignorar401: true });
}

export function actualizarPerfil(nombre: string, apellido: string, establecimiento: string) {
  return solicitar('/api/v1/profile', {
    method: 'PUT',
    body: { profileName: nombre, profileLastName: apellido, profileCompany: establecimiento },
    mensajes: { 500: 'No se pudieron guardar tus datos. Revisa que ningún campo esté vacío.' },
  });
}

// ── Termos ─────────────────────────────────────────────────────
export function misTermos() {
  return solicitar<Termo[]>('/api/v1/my/containers');
}

export function todosLosTermos() {
  return solicitar<Termo[]>('/api/v1/containers');
}

export function vincularTermo(codigo: string, clave: string) {
  return solicitar<ResultadoVinculo>('/api/v1/containers/link', { method: 'POST', body: { codigo, clave } });
}

export function entregarTermo(codigo: string) {
  return solicitar(`/api/v1/containers/${ruta(codigo)}/unlink`, { method: 'POST' });
}

export function registrarTermo(codigo: string, nombre: string) {
  return solicitar<ClaveTermo>('/api/v1/containers', { method: 'POST', body: { codigo, nombre } });
}

export function regenerarClave(codigo: string) {
  return solicitar<ClaveTermo>(`/api/v1/containers/${ruta(codigo)}/regenerate-key`, { method: 'POST' });
}

export function historialAsignaciones(codigo: string) {
  return solicitar<Asignacion[]>(`/api/v1/containers/${ruta(codigo)}/assignments`);
}

// ── Vacunas y lotes ────────────────────────────────────────────
export function listarVacunas() {
  return solicitar<Vacuna[]>('/api/v1/vaccines');
}

export function leerCodigo(code: string) {
  return solicitar<LecturaCodigo>('/api/v1/lots/read', { method: 'POST', body: { code } });
}

export function registrarLote(datos: NuevoLote) {
  return solicitar<LoteApi>('/api/v1/lots', { method: 'POST', body: datos });
}

export function lotesDelTermo(contenedor: string, incluirVencidos: boolean, signal?: AbortSignal) {
  return solicitar<LoteApi[]>(`/api/v1/containers/${ruta(contenedor)}/lots?includeExpired=${incluirVencidos}`, { signal });
}

export function lotesPorVencer(dias: number) {
  return solicitar<LoteApi[]>(`/api/v1/lots/expiring?days=${dias}`);
}

export function cerrarLote(lotId: number, status: 'USED' | 'DISCARDED', reason: string) {
  return solicitar<LoteApi>(`/api/v1/lots/${lotId}/close`, { method: 'PATCH', body: { status, reason } });
}

// ── Alertas ────────────────────────────────────────────────────
export function listarAlertas(status: FiltroAlertas, contenedor?: string) {
  const q = new URLSearchParams({ status });
  if (contenedor) q.set('contenedor', contenedor);
  return solicitar<Alerta[]>(`/api/v1/alerts?${q}`);
}

export function marcarAlertaVista(id: number) {
  return solicitar<Alerta>(`/api/v1/alerts/${id}/acknowledge`, {
    method: 'PATCH',
    mensajes: { 404: 'La alerta ya no existe.' },
  });
}

// ── Lecturas ───────────────────────────────────────────────────
export function listarLecturas(contenedor: string, desde: Date, hasta: Date, signal?: AbortSignal) {
  const q = new URLSearchParams({ contenedor, from: desde.toISOString(), to: hasta.toISOString() });
  return solicitar<Lectura[]>(`/api/v1/readings?${q}`, { signal });
}

/** El backend devuelve como máximo 1000 lecturas por consulta. */
export const MAX_LECTURAS_POR_CONSULTA = 1000;

// ── Jornadas ───────────────────────────────────────────────────
export function listarJornadas(contenedor?: string) {
  return solicitar<Jornada[]>(`/api/v1/jornadas${contenedor ? `?contenedor=${ruta(contenedor)}` : ''}`);
}

export function abrirJornada(contenedor: string, establecimiento: string) {
  return solicitar<Jornada>('/api/v1/jornadas', { method: 'POST', body: { contenedor, establecimiento } });
}

export function cerrarJornada(id: number, doses: DosisJornada[], observaciones: string) {
  return solicitar<Jornada>(`/api/v1/jornadas/${id}/close`, { method: 'PATCH', body: { doses, observaciones } });
}

// ── VacTy Intelligence ─────────────────────────────────────────
const IA = '/api/v1/intelligence';

export function estadoIA() {
  return solicitar<EstadoIA>(`${IA}/status`);
}

export function obtenerPrediccion(contenedor: string, signal?: AbortSignal) {
  return solicitar<Prediccion>(`${IA}/predictions/${ruta(contenedor)}`, { signal });
}

export function explicarPrediccion(contenedor: string) {
  return solicitar<Explicacion>(`${IA}/predictions/${ruta(contenedor)}/explanation`, { method: 'POST' });
}

export function listarIncidentes(contenedor?: string) {
  return solicitar<IncidenteResumen[]>(`${IA}/incidents${contenedor ? `?contenedor=${ruta(contenedor)}` : ''}`);
}

export function abrirIncidente(alertId: number) {
  return solicitar<Expediente>(`${IA}/incidents`, { method: 'POST', body: { alertId } });
}

export function obtenerExpediente(id: number) {
  return solicitar<Expediente>(`${IA}/incidents/${id}`, { mensajes: { 404: 'El incidente no existe.' } });
}

export function siguientesPreguntas(id: number) {
  return solicitar<TurnoPreguntas>(`${IA}/incidents/${id}/questions/next`, { method: 'POST' });
}

export function responderPreguntas(id: number, answers: Respuesta[]) {
  return solicitar<Expediente>(`${IA}/incidents/${id}/answers`, { method: 'POST', body: { answers } });
}

export function registrarEvidencia(id: number, kind: 'ACCION' | 'NOTA', description: string, clientId: string) {
  return solicitar<Expediente>(`${IA}/incidents/${id}/evidence`, { method: 'POST', body: { kind, description, clientId } });
}

export function analizarIncidente(id: number) {
  return solicitar<Expediente>(`${IA}/incidents/${id}/analysis`, { method: 'POST' });
}

export function enviarARevision(id: number) {
  return solicitar<Expediente>(`${IA}/incidents/${id}/submit`, { method: 'POST' });
}

export function revisarIncidente(id: number, notes: string) {
  return solicitar<Expediente>(`${IA}/incidents/${id}/review`, { method: 'POST', body: { notes } });
}

export function listarInformes(contenedor?: string) {
  return solicitar<InformeResumen[]>(`${IA}/reports${contenedor ? `?contenedor=${ruta(contenedor)}` : ''}`);
}

export function crearInforme(datos: { jornadaId: number } | { contenedor: string; from?: string; to?: string }) {
  return solicitar<Informe>(`${IA}/reports`, { method: 'POST', body: datos });
}

export function obtenerInforme(id: number, version?: number) {
  return solicitar<Informe>(`${IA}/reports/${id}${version ? `?version=${version}` : ''}`, { mensajes: { 404: 'El informe no existe.' } });
}

export function versionesInforme(id: number) {
  return solicitar<VersionInforme[]>(`${IA}/reports/${id}/versions`);
}

export function corregirInforme(id: number, sections: { key: ClaveSeccion; text: string }[], note: string) {
  return solicitar<Informe>(`${IA}/reports/${id}`, { method: 'PUT', body: { sections, note } });
}

export function aprobarInforme(id: number) {
  return solicitar<Informe>(`${IA}/reports/${id}/approve`, { method: 'POST' });
}

/** Vista para imprimir (HTML del backend): se abre en otra pestaña con la misma sesión. */
export function urlInformeHtml(id: number, version?: number) {
  return `${API_URL}${IA}/reports/${id}/html${version ? `?version=${version}` : ''}`;
}

export function listarProtocolos() {
  return solicitar<Protocolo[]>(`${IA}/protocols`);
}

export function obtenerProtocolo(id: number) {
  return solicitar<Protocolo>(`${IA}/protocols/${id}`);
}

export function cargarProtocolo(datos: { code: string; kind: 'PROTOCOLO' | 'PROCEDIMIENTO'; title: string; source: string; content: string }) {
  return solicitar<Protocolo>(`${IA}/protocols`, { method: 'POST', body: datos });
}

export function aprobarProtocolo(id: number) {
  return solicitar<Protocolo>(`${IA}/protocols/${id}/approve`, { method: 'POST' });
}
