import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import type { EstadoIA, IncidenteResumen, InformeResumen } from '../api/inteligencia';
import type { Jornada } from '../api/tipos';
import { estadoIA, listarIncidentes, listarInformes, listarJornadas } from '../api/servicios';
import { Aparecer, Numero, Seccion, Titulo } from '../components/Animados';
import { Aviso } from '../components/Campo';
import { BarraIntelligence } from '../components/Intelligence';
import { useEsSupervisor } from '../context/SesionContext';
import { useTermo } from '../context/TermoContext';
import type { Prediccion } from '../api/inteligencia';
import type { Termo } from '../api/tipos';
import { formatoDolares, MODULOS, TEXTO_CAUSA, TEXTO_ESTADO_INCIDENTE, TEXTO_NIVEL, type Modulo } from '../lib/inteligencia';
import { MS_SENSOR_SIN_SENAL } from '../config';
import { formatoFechaHora, formatoTemp, haceCuanto } from '../lib/format';
import { nombreTermo, termoCerrado } from '../lib/termo';
import { contarNivel, usePredicciones } from '../lib/usePredicciones';

type Cifra = { valor: number | null; nombre: string; tono?: 'peligro' | 'alerta' };

/** Icono de cada módulo: tendencia (anticipa), lupa (investiga) y hoja (documenta). */
function IconoModulo({ clave }: { clave: Modulo['clave'] }) {
  const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className="modulo__icono" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      {clave === 'predict' && (
        <>
          <path {...trazo} d="M3 17l5-5 4 3 7-8" />
          <path {...trazo} d="M15 7h4v4" />
        </>
      )}
      {clave === 'incident' && (
        <>
          <circle {...trazo} cx="10.5" cy="10.5" r="6" />
          <path {...trazo} d="M15 15l5 5M10.5 8v3M10.5 13.2v.1" />
        </>
      )}
      {clave === 'report' && (
        <>
          <path {...trazo} d="M7 3h7l4 4v14H7z" />
          <path {...trazo} d="M14 3v4h4M10 12h5M10 16h5" />
        </>
      )}
    </svg>
  );
}

/** Un módulo en el resumen: cuándo actúa, qué pregunta responde, sus cifras de hoy y cómo entrar. */
function ModuloResumen({ m, cifras, extra }: { m: Modulo; cifras: Cifra[]; extra?: { to: string; texto: string } }) {
  return (
    <Aparecer as="section" className={`modulo modulo--${m.clave}`} orden={m.paso}>
      <div className="modulo__cabeza">
        <span className="modulo__insignia">
          <IconoModulo clave={m.clave} />
        </span>
        <p className="modulo__paso">
          <span className="vi-paso__numero" aria-hidden="true">
            {m.paso}
          </span>
          {m.momento}
        </p>
      </div>
      <h2 className="modulo__nombre">{m.nombre}</h2>
      <p className="modulo__pregunta">{m.pregunta}</p>
      <p className="modulo__descripcion">{m.descripcion}</p>
      <div className="modulo__cifras">
        {cifras.map((c) => (
          <div key={c.nombre} className={`cifra cifra--chica${c.valor && c.tono ? ` cifra--${c.tono}` : ''}`}>
            <span className="cifra__valor">
              <Numero valor={c.valor} />
            </span>
            <span className="cifra__nombre">{c.nombre}</span>
          </div>
        ))}
      </div>
      <div className="modulo__acciones">
        <Link to={m.href} className="boton boton--primario boton--chico">
          Abrir {m.nombre}
        </Link>
        {extra && (
          <Link to={extra.to} className="enlace-flecha">
            {extra.texto}
          </Link>
        )}
      </div>
    </Aparecer>
  );
}

/** Cuántos de un total cumplen algo, con una barra que se llena al aparecer. */
function Medidor({ nombre, valor, total, cargando }: { nombre: string; valor: number; total: number; cargando?: boolean }) {
  const porcentaje = total > 0 ? Math.round((valor / total) * 100) : 0;
  return (
    <div className="vi-medidor">
      <dt>{nombre}</dt>
      <dd>
        {cargando ? (
          'Consultando…'
        ) : (
          <>
            <span className="vi-medidor__valor">
              <Numero valor={valor} />
            </span>{' '}
            de {total}
          </>
        )}
      </dd>
      <span
        className={`vi-medidor__barra${porcentaje === 100 ? ' vi-medidor__barra--completa' : ''}`}
        role="meter"
        aria-label={nombre}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={valor}
      >
        <span style={{ width: `${cargando ? 0 : porcentaje}%` }} />
      </span>
    </div>
  );
}

/** Estado de VacTy Predict de un termo en una palabra, con el color del nivel. */
function estadoPulso(t: Termo, p: Prediccion | string | undefined): { clase: string; texto: string } {
  if (termoCerrado(t)) return { clase: 'cerrado', texto: t.closedLots?.discarded ? 'Cerrado con descartes' : 'Cerrado' };
  if (t.activeLots === 0 && t.expiredLots === 0 && (typeof p !== 'object' || !p.estimable)) return { clase: 'gris', texto: 'Sin vacunas' };
  if (p === undefined) return { clase: 'consultando', texto: 'Consultando…' };
  if (typeof p === 'string') return { clase: 'gris', texto: 'Sin pronóstico' };
  if (!p.estimable) return { clase: 'gris', texto: 'Sin lecturas recientes' };
  if (p.outOfRange) return { clase: 'alto', texto: 'Fuera de rango' };
  return { clase: p.level.toLowerCase(), texto: TEXTO_NIVEL[p.level] };
}

/** Una fila de termos con su riesgo en vivo: el rojo late para llamar la atención. */
function PulsoTermos({ termos, predicciones }: { termos: Termo[]; predicciones: Record<string, Prediccion | string> }) {
  if (termos.length === 0) return null;
  return (
    <div className="vi-pulso">
      <p className="vi-pulso__titulo">Pulso de tus termos</p>
      <ul className="vi-pulso__lista">
        {termos.map((t, i) => {
          const p = predicciones[t.contenedor];
          const estado = estadoPulso(t, p);
          const temp = typeof p === 'object' && p.estimable ? p.temperature : null;
          return (
            <li key={t.contenedor} style={{ animationDelay: `${Math.min(i, 10) * 60}ms` }}>
              <Link to="/predict" className={`vi-pulso__termo vi-pulso__termo--${estado.clase}`}>
                <span className="vi-pulso__punto" aria-hidden="true" />
                <span className="vi-pulso__nombre">{nombreTermo(t)}</span>
                <span className="vi-pulso__estado">
                  {estado.texto}
                  {temp != null && ` · ${formatoTemp(temp)}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type Actividad = { clave: string; fecha: number; tipo: 'incidente' | 'informe' | 'jornada'; titulo: string; detalle: string; href: string };

/** Lo último que pasó en los tres módulos, del más reciente al más antiguo. */
function actividadReciente(
  incidentes: IncidenteResumen[] | null,
  informes: InformeResumen[] | null,
  jornadas: Jornada[] | null,
  nombre: (codigo: string) => string,
): Actividad[] {
  const lista: Actividad[] = [
    ...(incidentes ?? []).map((i) => ({
      clave: `i${i.id}`,
      fecha: Date.parse(i.startedAt),
      tipo: 'incidente' as const,
      titulo: `Incidente #${i.id} · ${TEXTO_CAUSA[i.cause]}`,
      detalle: `${nombre(i.contenedor)} · ${TEXTO_ESTADO_INCIDENTE[i.status]}`,
      href: `/incidentes/${i.id}`,
    })),
    ...(informes ?? []).map((r) => ({
      clave: `r${r.id}`,
      fecha: Date.parse(r.createdAt),
      tipo: 'informe' as const,
      titulo: `Informe ${r.scopeType === 'JORNADA' ? 'de jornada' : 'de periodo'} · ${r.status === 'BORRADOR' ? 'borrador' : 'aprobado'}`,
      detalle: `${nombre(r.contenedor)} · versión ${r.currentVersion}`,
      href: `/informes/${r.id}`,
    })),
    ...(jornadas ?? []).map((j) => ({
      clave: `j${j.id}`,
      fecha: Date.parse(j.endedAt ?? j.startedAt),
      tipo: 'jornada' as const,
      titulo: `Jornada ${j.status === 'ABIERTA' ? 'en curso' : 'cerrada'} en ${j.establecimiento}`,
      detalle: `${nombre(j.contenedor)} · ${j.totalDoses} dosis`,
      href: '/jornadas',
    })),
  ];
  return lista.filter((a) => Number.isFinite(a.fecha)).sort((a, b) => b.fecha - a.fecha).slice(0, 6);
}

const TEXTO_TIPO: Record<Actividad['tipo'], string> = { incidente: 'Incident', informe: 'Report', jornada: 'Jornada' };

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
        Al llegar al tope, la IA se apaga hasta el mes siguiente: VacTy Predict, VacTy Incident y VacTy Report siguen
        funcionando con plantillas.
      </p>
    </Seccion>
  );
}

const GARANTIAS = [
  { titulo: 'Calcula el sistema', texto: 'El riesgo, los hechos de cada incidente y las cifras de los informes salen del código y de las lecturas del sensor.' },
  { titulo: 'La IA explica', texto: 'Solo redacta, pregunta y resume. Si no está disponible, todo sigue funcionando con plantillas.' },
  { titulo: 'Decide el personal de salud', texto: 'Nada de VacTy Intelligence decide si una vacuna se usa o se descarta.' },
];

export function Inteligencia() {
  const supervisor = useEsSupervisor();
  const { termos, cargando, desdeCache, error: errorTermos } = useTermo();
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setAhora(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const predicciones = usePredicciones(termos);
  const [ia, setIa] = useState<EstadoIA | null>(null);
  const [incidentes, setIncidentes] = useState<IncidenteResumen[] | null>(null);
  const [informes, setInformes] = useState<InformeResumen[] | null>(null);
  const [jornadas, setJornadas] = useState<Jornada[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    const cargar = async () => {
      const resultados = await Promise.allSettled([
        listarIncidentes(), listarInformes(), listarJornadas(), supervisor ? estadoIA() : Promise.resolve(null),
      ] as const);
      if (!vigente) return;
      const [i, r, j, e] = resultados;
      setIncidentes(i.status === 'fulfilled' ? i.value : null);
      setInformes(r.status === 'fulfilled' ? r.value : null);
      setJornadas(j.status === 'fulfilled' ? j.value : null);
      setIa(e.status === 'fulfilled' ? e.value : null);
      const fallo = resultados.find((x) => x.status === 'rejected');
      setError(fallo?.status === 'rejected' ? mensajeDeError(fallo.reason) : null);
    };
    void cargar();
    const timer = window.setInterval(() => void cargar(), 30_000);
    return () => { vigente = false; window.clearInterval(timer); };
  }, [supervisor]);

  // Los termos cerrados ya no llevan vacunas: no cuentan como sensores sin señal ni como pronósticos pendientes.
  const enServicio = termos.filter((t) => !termoCerrado(t));
  const cerrados = termos.length - enServicio.length;
  const evaluables = enServicio.filter((t) => {
    const p = predicciones[t.contenedor];
    return typeof p === 'object' && p.estimable;
  });
  const pronosticados = evaluables.length > 0;
  const recientes = enServicio.filter((t) => {
    const edad = t.lastReadingAt ? ahora - Date.parse(t.lastReadingAt) : NaN;
    return Number.isFinite(edad) && edad >= 0 && edad <= MS_SENSOR_SIN_SENAL;
  });
  const altos = contarNivel(predicciones, 'ALTO');
  const pendientes = incidentes?.filter((i) => i.status === 'ABIERTO' || i.status === 'EN_INVESTIGACION').length;
  const prioridad = !cargando && termos.length === 0
    ? { titulo: 'Conecta tu primer termo', texto: 'Vincula un termo para transformar sus lecturas en seguimiento, investigaciones e informes.', href: '/termos', accion: 'Ir a termos' }
    : desdeCache || errorTermos || (!cargando && recientes.length < enServicio.length)
    ? { titulo: 'Revisa la conexión de los sensores', texto: 'Hay datos guardados o termos sin lecturas recientes. Comprueba la señal antes de interpretar el riesgo.', href: '/termos', accion: 'Revisar termos' }
    : altos > 0
    ? { titulo: 'Hay termos con riesgo alto', texto: 'Revisa los factores observados y el procedimiento disponible en Predict.', href: '/predict', accion: 'Revisar riesgo' }
    : pendientes
    ? { titulo: 'Completa las investigaciones pendientes', texto: 'Añade las evidencias que faltan para que el supervisor pueda revisar lo ocurrido.', href: '/incidentes', accion: 'Investigar incidentes' }
    : { titulo: 'De cada lectura a una acción informada', texto: 'Consulta el riesgo, documenta lo ocurrido y prepara el informe de tu jornada.', href: '/predict', accion: 'Consultar Predict' };

  const contar = <T,>(lista: T[] | null, f: (x: T) => boolean) => (lista ? lista.filter(f).length : null);
  const nombres = new Map(termos.map((t) => [t.contenedor, nombreTermo(t)]));
  const actividad = actividadReciente(incidentes, informes, jornadas, (c) => nombres.get(c) ?? c);

  return (
    <>
      <BarraIntelligence />
      <div className="pagina-cabecera"><div className="pagina-cabecera__texto">
      <Titulo>Inteligencia de la cadena de frío</Titulo>
      <p className="subtitulo">
        Acompaña cada termo antes, durante y después de vacunar: anticipa el riesgo, investiga lo que pasó y resume la
        jornada.
      </p>
      </div></div>
      {error && <Aviso tipo="error">No se pudo actualizar parte del resumen. {error}</Aviso>}
      {errorTermos && <Aviso tipo="error">{errorTermos}</Aviso>}
      <section className="vi-hero" aria-labelledby="prioridad-titulo">
        <span className="vi-hero__orbe vi-hero__orbe--1" aria-hidden="true" />
        <span className="vi-hero__orbe vi-hero__orbe--2" aria-hidden="true" />
        <span className="vi-hero__orbe vi-hero__orbe--3" aria-hidden="true" />
        <div className="vi-hero__texto">
          <p className="intelligence-eyebrow">
            <span className="vi-vivo" aria-hidden="true" />
            Tu siguiente paso
          </p>
          <h2 id="prioridad-titulo" key={prioridad.titulo} className="vi-hero__titulo">{prioridad.titulo}</h2>
          <p>{prioridad.texto}</p>
          <Link className="boton boton--primario vi-hero__boton" to={prioridad.href}>{prioridad.accion}</Link>
        </div>
        <dl className="intelligence-senal" aria-label="Disponibilidad de datos">
          <Medidor nombre="Sensores en servicio con lecturas recientes" valor={recientes.length} total={enServicio.length} cargando={cargando} />
          <Medidor nombre="Pronósticos con datos suficientes" valor={evaluables.length} total={enServicio.length} cargando={cargando} />
          <div className="vi-medidor vi-medidor--texto">
            <dt>{cerrados > 0 ? `${cerrados} ${cerrados === 1 ? 'termo cerrado' : 'termos cerrados'} · origen del resumen` : 'Origen del resumen de sensores'}</dt>
            <dd>{desdeCache ? 'Copia guardada · sin confirmar conexión' : errorTermos ? 'No disponible' : cargando ? 'Consultando servidor…' : 'Última consulta al servidor'}</dd>
          </div>
        </dl>
        <PulsoTermos termos={termos} predicciones={predicciones} />
      </section>
      <p className="campo__ayuda">Una lectura reciente tiene hasta 2 minutos de antigüedad. Sin datos suficientes, el riesgo no puede estimarse; no equivale a riesgo bajo.</p>

      <h2 className="intelligence-etapas">
        <span>Anticipa.</span> <span>Investiga.</span> <span>Documenta.</span>
      </h2>
      <div className="modulos">
        <ModuloResumen
          m={MODULOS.predict}
          cifras={[
            { valor: pronosticados ? contarNivel(predicciones, 'ALTO') : null, nombre: 'en riesgo alto', tono: 'peligro' },
            { valor: pronosticados ? contarNivel(predicciones, 'MEDIO') : null, nombre: 'en riesgo medio', tono: 'alerta' },
          ]}
        />
        <ModuloResumen
          m={MODULOS.incident}
          cifras={[
            { valor: contar(incidentes, (i) => i.status === 'ABIERTO' || i.status === 'EN_INVESTIGACION'), nombre: 'por investigar', tono: 'alerta' },
            { valor: contar(incidentes, (i) => i.status === 'EN_REVISION'), nombre: 'en revisión' },
          ]}
        />
        <ModuloResumen
          m={MODULOS.report}
          cifras={[
            { valor: contar(jornadas, (j) => j.status === 'ABIERTA'), nombre: 'jornadas abiertas' },
            { valor: contar(informes, (r) => r.status === 'BORRADOR'), nombre: 'informes en borrador', tono: 'alerta' },
          ]}
          extra={{ to: '/jornadas', texto: 'Jornadas' }}
        />
      </div>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Actividad reciente</h2>
          <span className="vi-actualiza">
            <span className="vi-vivo vi-vivo--oscuro" aria-hidden="true" />
            Se actualiza cada 30 s
          </span>
        </div>
        {actividad.length === 0 ? (
          <p className="vacio">{incidentes || informes || jornadas ? 'Todavía no hay jornadas, incidentes ni informes.' : 'Consultando…'}</p>
        ) : (
          <ol className="vi-actividad">
            {actividad.map((a, i) => (
              <Aparecer as="li" key={a.clave} orden={i} className={`vi-actividad__item vi-actividad__item--${a.tipo}`}>
                <span className="vi-actividad__marca" aria-hidden="true" />
                <Link to={a.href} className="vi-actividad__enlace">
                  <span className="vi-actividad__tipo">{TEXTO_TIPO[a.tipo]}</span>
                  <strong>{a.titulo}</strong>
                  <span className="vi-actividad__detalle">{a.detalle}</span>
                </Link>
                <time dateTime={new Date(a.fecha).toISOString()} title={formatoFechaHora(a.fecha)}>
                  {haceCuanto(ahora - a.fecha)}
                </time>
              </Aparecer>
            ))}
          </ol>
        )}
      </Seccion>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Cómo trabaja</h2>
        </div>
        <ol className="garantias">
          {GARANTIAS.map((g, i) => (
            <Aparecer as="li" key={g.titulo} orden={i}>
              <span className="garantias__numero" aria-hidden="true">0{i + 1}</span>
              <strong>{g.titulo}</strong>
              <span>{g.texto}</span>
            </Aparecer>
          ))}
        </ol>
      </Seccion>

      {supervisor && (
        <Seccion>
          <div className="seccion__cabecera">
            <h2>Protocolos</h2>
            <Link to="/protocolos" className="enlace-flecha">
              Gestionar protocolos
            </Link>
          </div>
          <p className="vacio">
            Son las fuentes de VacTy Intelligence: VacTy Predict sugiere sus procedimientos preventivos y VacTy Incident cita
            solo las versiones aprobadas.
          </p>
        </Seccion>
      )}

      {supervisor && ia && <details className="intelligence-detalles"><summary>Configuración y consumo de IA</summary><EstadoDeLaIA estado={ia} /></details>}
    </>
  );
}
