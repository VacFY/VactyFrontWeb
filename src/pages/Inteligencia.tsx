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
import { formatoDolares, MODULOS, type Modulo } from '../lib/inteligencia';
import { MS_SENSOR_SIN_SENAL } from '../config';
import { contarNivel, usePredicciones } from '../lib/usePredicciones';

type Cifra = { valor: number | null; nombre: string; tono?: 'peligro' | 'alerta' };

/** Un módulo en el resumen: cuándo actúa, qué pregunta responde, sus cifras de hoy y cómo entrar. */
function ModuloResumen({ m, cifras, extra }: { m: Modulo; cifras: Cifra[]; extra?: { to: string; texto: string } }) {
  return (
    <Aparecer as="section" className={`modulo modulo--${m.clave}`} orden={m.paso}>
      <p className="modulo__paso">
        <span className="vi-paso__numero" aria-hidden="true">
          {m.paso}
        </span>
        {m.momento}
      </p>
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

  const evaluables = Object.values(predicciones).filter((p) => typeof p !== 'string' && p.estimable);
  const pronosticados = evaluables.length > 0;
  const recientes = termos.filter((t) => {
    const edad = t.lastReadingAt ? ahora - Date.parse(t.lastReadingAt) : NaN;
    return Number.isFinite(edad) && edad >= 0 && edad <= MS_SENSOR_SIN_SENAL;
  });
  const altos = contarNivel(predicciones, 'ALTO');
  const pendientes = incidentes?.filter((i) => i.status === 'ABIERTO' || i.status === 'EN_INVESTIGACION').length;
  const prioridad = !cargando && termos.length === 0
    ? { titulo: 'Conecta tu primer termo', texto: 'Vincula un termo para transformar sus lecturas en seguimiento, investigaciones e informes.', href: '/termos', accion: 'Ir a termos' }
    : desdeCache || errorTermos || (!cargando && recientes.length < termos.length)
    ? { titulo: 'Revisa la conexión de los sensores', texto: 'Hay datos guardados o termos sin lecturas recientes. Comprueba la señal antes de interpretar el riesgo.', href: '/termos', accion: 'Revisar termos' }
    : altos > 0
    ? { titulo: 'Hay termos con riesgo alto', texto: 'Revisa los factores observados y el procedimiento disponible en Predict.', href: '/predict', accion: 'Revisar riesgo' }
    : pendientes
    ? { titulo: 'Completa las investigaciones pendientes', texto: 'Añade las evidencias que faltan para que el supervisor pueda revisar lo ocurrido.', href: '/incidentes', accion: 'Investigar incidentes' }
    : { titulo: 'De cada lectura a una acción informada', texto: 'Consulta el riesgo, documenta lo ocurrido y prepara el informe de tu jornada.', href: '/predict', accion: 'Consultar Predict' };

  const contar = <T,>(lista: T[] | null, f: (x: T) => boolean) => (lista ? lista.filter(f).length : null);

  return (
    <>
      <BarraIntelligence />
      <Titulo>VacTy Intelligence</Titulo>
      <p className="subtitulo">
        Acompaña cada termo antes, durante y después de vacunar: anticipa el riesgo, investiga lo que pasó y resume la
        jornada.
      </p>
      {error && <Aviso tipo="error">No se pudo actualizar parte del resumen. {error}</Aviso>}
      {errorTermos && <Aviso tipo="error">{errorTermos}</Aviso>}
      <section className="intelligence-prioridad" aria-labelledby="prioridad-titulo">
        <div>
          <p className="intelligence-eyebrow">Tu siguiente paso</p>
          <h2 id="prioridad-titulo">{prioridad.titulo}</h2>
          <p>{prioridad.texto}</p>
          <Link className="boton boton--primario" to={prioridad.href}>{prioridad.accion}</Link>
        </div>
        <dl className="intelligence-senal" aria-label="Disponibilidad de datos">
          <div><dt>Sensores con lecturas recientes</dt><dd>{cargando ? 'Consultando…' : `${recientes.length} de ${termos.length}`}</dd></div>
          <div><dt>Pronósticos con datos suficientes</dt><dd>{evaluables.length} de {termos.length}</dd></div>
          <div><dt>Origen del resumen de sensores</dt><dd>{desdeCache ? 'Copia guardada · sin confirmar conexión' : errorTermos ? 'No disponible' : cargando ? 'Consultando servidor…' : 'Última consulta al servidor'}</dd></div>
        </dl>
      </section>
      <p className="campo__ayuda">Una lectura reciente tiene hasta 2 minutos de antigüedad. Sin datos suficientes, el riesgo no puede estimarse; no equivale a riesgo bajo.</p>

      <h2 className="intelligence-etapas">Anticipa. Investiga. Documenta.</h2>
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
          <h2>Cómo trabaja</h2>
        </div>
        <ol className="garantias">
          {GARANTIAS.map((g) => (
            <li key={g.titulo}>
              <strong>{g.titulo}</strong>
              <span>{g.texto}</span>
            </li>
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
