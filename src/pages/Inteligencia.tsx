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
  const { termos } = useTermo();
  const predicciones = usePredicciones(termos);
  const [ia, setIa] = useState<EstadoIA | null>(null);
  const [incidentes, setIncidentes] = useState<IncidenteResumen[] | null>(null);
  const [informes, setInformes] = useState<InformeResumen[] | null>(null);
  const [jornadas, setJornadas] = useState<Jornada[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listarIncidentes(), listarInformes(), listarJornadas(), supervisor ? estadoIA() : Promise.resolve(null)])
      .then(([i, r, j, e]) => {
        setIncidentes(i);
        setInformes(r);
        setJornadas(j);
        setIa(e);
      })
      .catch((e) => setError(mensajeDeError(e)));
  }, [supervisor]);

  const pronosticados = Object.keys(predicciones).length > 0;
  const contar = <T,>(lista: T[] | null, f: (x: T) => boolean) => (lista ? lista.filter(f).length : null);

  return (
    <>
      <BarraIntelligence />
      <Titulo>VacTy Intelligence</Titulo>
      <p className="subtitulo">
        Acompaña cada termo antes, durante y después de vacunar: anticipa el riesgo, investiga lo que pasó y resume la
        jornada.
      </p>
      {error && <Aviso tipo="error">{error}</Aviso>}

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

      {supervisor && ia && <EstadoDeLaIA estado={ia} />}
    </>
  );
}
