import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import { historialAsignaciones, regenerarClave, registrarTermo } from '../api/servicios';
import type { Asignacion, ClaveTermo, Termo } from '../api/tipos';
import { Aparecer, Titulo } from '../components/Animados';
import { ariaCampo, Aviso, Campo } from '../components/Campo';
import HoldButton from '../components/reactbits/HoldButton/HoldButton';
import { useEsSupervisor } from '../context/SesionContext';
import { useTermo } from '../context/TermoContext';
import { formatoFecha, formatoFechaHora, formatoTemp, haceCuanto } from '../lib/format';
import { useAhora, useEnLinea } from '../lib/hooks';
import {
  nombreTermo,
  separarQr,
  TEXTO_ESTADO_TERMO,
  TEXTO_MOTIVO_CIERRE,
  termoCerrado,
  textoRango,
  validarClave,
  validarCodigoTermo,
  validarNombreTermo,
} from '../lib/termo';

type Mensaje = { tipo: 'error' | 'exito' | 'info'; texto: string } | null;

const CHIP_ESTADO: Record<Termo['status'], string> = {
  OK: 'chip--ok',
  ALERTA: 'chip--peligro',
  SIN_DATOS: 'chip--alerta',
};

const propsMantener = {
  size: 'md',
  radius: 12,
  holdTime: 1200,
  backgroundColor: '#ffffff',
  textColor: '#390f07',
  fillTextColor: '#ffffff',
  resetAfter: 1500,
  className: 'boton-mantener',
} as const;

/** Clave recién generada: solo se muestra esta vez, para imprimirla en la etiqueta del termo. */
function PanelClave({ clave, onCerrar }: { clave: ClaveTermo; onCerrar(): void }) {
  const [copiada, setCopiada] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(clave.clave);
      setCopiada(true);
    } catch {
      setCopiada(false);
    }
  }

  return (
    <section className="panel clave-termo" aria-live="polite">
      <div className="panel__cabecera">
        <h2>Etiqueta del termo</h2>
      </div>
      <p className="clave-termo__aviso">Anota o imprime esta clave ahora: no se vuelve a mostrar.</p>
      <div className="clave-termo__etiqueta">
        <p className="clave-termo__nombre">{clave.nombre}</p>
        <p className="clave-termo__dato">
          Código <strong>{clave.codigo}</strong>
        </p>
        <p className="clave-termo__dato">
          Clave <strong className="clave-termo__clave">{clave.clave}</strong>
        </p>
      </div>
      <p className="campo__ayuda">
        La enfermera vincula el termo en «Mis termos» con este código y esta clave. Si se pierde, genera una nueva: la
        anterior deja de servir.
      </p>
      <div className="acciones">
        <button type="button" className="boton boton--primario" onClick={() => window.print()}>
          Imprimir etiqueta
        </button>
        <button type="button" className="boton boton--secundario" onClick={() => void copiar()}>
          {copiada ? 'Clave copiada' : 'Copiar clave'}
        </button>
        <button type="button" className="boton boton--borde" onClick={onCerrar}>
          Ya la anoté
        </button>
      </div>
    </section>
  );
}

function FormularioVincular() {
  const { vincular } = useTermo();
  const enLinea = useEnLinea();
  const [codigo, setCodigo] = useState('');
  const [clave, setClave] = useState('');
  const [errores, setErrores] = useState<{ codigo?: string | null; clave?: string | null }>({});
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [enviando, setEnviando] = useState(false);

  /** Si se pega el texto del QR del termo ("vacty:001:K7P29Q"), se separa en código y clave. */
  function cambiar(campo: 'codigo' | 'clave', valor: string) {
    const qr = separarQr(valor);
    if (qr) {
      setCodigo(qr.codigo);
      setClave(qr.clave);
    } else if (campo === 'codigo') setCodigo(valor);
    else setClave(valor.toUpperCase());
    setErrores({});
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const nuevos = { codigo: validarCodigoTermo(codigo), clave: validarClave(clave) };
    setErrores(nuevos);
    setMensaje(null);
    if (nuevos.codigo || nuevos.clave) return;
    setEnviando(true);
    try {
      const r = await vincular(codigo.trim(), clave.trim());
      const nombre = r.nombre || `El termo ${r.contenedor}`;
      setMensaje({
        tipo: 'exito',
        texto: r.nuevaAsignacion ? `Listo: ${nombre} quedó vinculado a tu cuenta.` : `${nombre} ya estaba vinculado a tu cuenta.`,
      });
      setCodigo('');
      setClave('');
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(err) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="panel panel--destacado">
      <div className="panel__cabecera">
        <h2>Vincular un termo</h2>
      </div>
      <form className="formulario" onSubmit={enviar} noValidate>
        <p className="campo__ayuda">
          Usa el código y la clave impresos en la etiqueta del termo. Si otra enfermera lo tenía, pasa a tu cuenta (cambio de
          turno).
        </p>
        <div className="fila-campos">
          <Campo id="vincular-codigo" etiqueta="Código del termo" error={errores.codigo} ayuda="Por ejemplo: 001.">
            <input
              {...ariaCampo('vincular-codigo', errores.codigo, true)}
              value={codigo}
              maxLength={64}
              autoCapitalize="off"
              autoComplete="off"
              onChange={(e) => cambiar('codigo', e.target.value)}
            />
          </Campo>
          <Campo id="vincular-clave" etiqueta="Clave" error={errores.clave} ayuda="Formato XXX-XXX.">
            <input
              {...ariaCampo('vincular-clave', errores.clave, true)}
              value={clave}
              maxLength={64}
              autoCapitalize="characters"
              autoComplete="off"
              onChange={(e) => cambiar('clave', e.target.value)}
            />
          </Campo>
        </div>
        {!enLinea && <Aviso tipo="alerta">Necesitas internet para vincular un termo.</Aviso>}
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        <div className="acciones">
          <button type="submit" className="boton boton--primario" disabled={enviando || !enLinea}>
            {enviando ? 'Vinculando…' : 'Vincular termo'}
          </button>
        </div>
      </form>
    </section>
  );
}

function FormularioRegistrar({ codigoInicial, onClave }: { codigoInicial: string; onClave(c: ClaveTermo): void }) {
  const { recargar } = useTermo();
  const enLinea = useEnLinea();
  const [codigo, setCodigo] = useState(codigoInicial);
  const [nombre, setNombre] = useState('');
  const [errores, setErrores] = useState<{ codigo?: string | null; nombre?: string | null }>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => setCodigo(codigoInicial), [codigoInicial]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const nuevos = { codigo: validarCodigoTermo(codigo), nombre: validarNombreTermo(nombre) };
    setErrores(nuevos);
    setError(null);
    if (nuevos.codigo || nuevos.nombre) return;
    setEnviando(true);
    try {
      const clave = await registrarTermo(codigo.trim(), nombre.trim());
      onClave(clave);
      setCodigo('');
      setNombre('');
      void recargar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="panel panel--destacado">
      <div className="panel__cabecera">
        <h2>Registrar un termo</h2>
      </div>
      <form className="formulario" onSubmit={enviar} noValidate>
        <div className="fila-campos">
          <Campo
            id="registrar-codigo"
            etiqueta="Código del sensor"
            error={errores.codigo}
            ayuda="El que muestra el ESP32 al encender y envía en cada lectura (por ejemplo, PER-482)."
          >
            <input
              {...ariaCampo('registrar-codigo', errores.codigo, true)}
              value={codigo}
              maxLength={32}
              autoCapitalize="off"
              onChange={(e) => setCodigo(e.target.value)}
            />
          </Campo>
          <Campo id="registrar-nombre" etiqueta="Nombre del termo" error={errores.nombre} ayuda="Por ejemplo: Termo Posta Huambos.">
            <input
              {...ariaCampo('registrar-nombre', errores.nombre, true)}
              value={nombre}
              maxLength={60}
              onChange={(e) => setNombre(e.target.value)}
            />
          </Campo>
        </div>
        {!enLinea && <Aviso tipo="alerta">Necesitas internet para registrar un termo.</Aviso>}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div className="acciones">
          <button type="submit" className="boton boton--primario" disabled={enviando || !enLinea}>
            {enviando ? 'Registrando…' : 'Registrar y generar clave'}
          </button>
        </div>
      </form>
    </section>
  );
}

function HistorialAsignaciones({ codigo }: { codigo: string }) {
  const [lista, setLista] = useState<Asignacion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    historialAsignaciones(codigo)
      .then((d) => vigente && setLista(d))
      .catch((e) => vigente && setError(mensajeDeError(e)));
    return () => {
      vigente = false;
    };
  }, [codigo]);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!lista) return <p className="cargando">Cargando historial…</p>;
  if (!lista.length) return <p className="vacio">Nadie lo ha tenido todavía.</p>;
  return (
    <ol className="asignaciones">
      {lista.map((a) => (
        <li key={a.id}>
          <strong>{a.persona?.nombre ?? 'Sin nombre'}</strong>
          {a.persona && <span> · DNI {a.persona.dni}</span>}
          <span className="asignaciones__fechas">
            {formatoFechaHora(a.desde)} → {a.hasta ? formatoFechaHora(a.hasta) : 'ahora'}
          </span>
          {a.motivoCierre && <span className="chip">{TEXTO_MOTIVO_CIERRE[a.motivoCierre] ?? a.motivoCierre}</span>}
        </li>
      ))}
    </ol>
  );
}

function FilaTermo({
  termo,
  orden,
  supervisor,
  ahora,
  onRegistrar,
  onClave,
}: {
  termo: Termo;
  orden: number;
  supervisor: boolean;
  ahora: number;
  onRegistrar(codigo: string): void;
  onClave(c: ClaveTermo): void;
}) {
  const { termo: activo, elegir, entregar } = useTermo();
  const navigate = useNavigate();
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [verHistorial, setVerHistorial] = useState(false);
  const registrado = termo.registrado !== false;

  async function quitar() {
    setMensaje(null);
    try {
      await entregar(termo.contenedor);
      if (supervisor) setMensaje({ tipo: 'exito', texto: `${nombreTermo(termo)} quedó sin asignar.` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    }
  }

  async function nuevaClave() {
    setMensaje(null);
    try {
      onClave(await regenerarClave(termo.contenedor));
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    }
  }

  return (
    <Aparecer as="li" orden={orden}>
      <div className={`termo-fila termo-fila--${termo.status.toLowerCase()}`}>
        <div className="lote__cabecera">
          <h2>
            {nombreTermo(termo)} <span className="lote__numero">Código {termo.contenedor}</span>
          </h2>
          {termoCerrado(termo) ? (
            <span className="chip">{termo.closedLots?.discarded ? 'Cerrado con descartes' : 'Cerrado'}</span>
          ) : (
            <span className={`chip ${CHIP_ESTADO[termo.status]}`}>{TEXTO_ESTADO_TERMO[termo.status]}</span>
          )}
          {!registrado && <span className="chip chip--alerta">Sin registrar</span>}
          {termo.activo === false && <span className="chip">Inactivo</span>}
          {activo?.contenedor === termo.contenedor && <span className="chip chip--primero">En pantalla</span>}
        </div>
        <dl className="datos datos--caja">
          <div>
            <dt>Temperatura</dt>
            <dd>
              {formatoTemp(termo.temperatura)}
              {termo.lastReadingAt && ` · ${haceCuanto(ahora - new Date(termo.lastReadingAt).getTime())}`}
            </dd>
          </div>
          <div>
            <dt>Rango</dt>
            <dd>{textoRango(termo.range)}</dd>
          </div>
          <div>
            <dt>Lotes</dt>
            <dd>
              {termo.activeLots} activos{termo.expiredLots ? ` · ${termo.expiredLots} vencidos` : ''}
            </dd>
          </div>
          <div>
            <dt>Alertas abiertas</dt>
            <dd className={termo.openAlerts ? 'texto-peligro' : undefined}>
              {termo.openAlerts}
              {termo.highestSeverity === 'CRITICAL' ? ' (crítica)' : ''}
            </dd>
          </div>
          {termo.nextExpiry && (
            <div>
              <dt>Vence primero</dt>
              <dd>
                {termo.nextExpiry.vaccine} {termo.nextExpiry.lotNumber} · {formatoFecha(termo.nextExpiry.expiryDate)}
              </dd>
            </div>
          )}
          {supervisor ? (
            <div>
              <dt>Lo tiene</dt>
              <dd>
                {termo.asignadoA
                  ? `${termo.asignadoA.nombre ?? 'Sin nombre'} (DNI ${termo.asignadoA.dni}), desde ${formatoFechaHora(termo.asignadoA.desde)}`
                  : 'Nadie'}
              </dd>
            </div>
          ) : (
            termo.asignadoDesde && (
              <div>
                <dt>Lo tienes desde</dt>
                <dd>{formatoFechaHora(termo.asignadoDesde)}</dd>
              </div>
            )
          )}
        </dl>

        <div className="acciones">
          <button
            type="button"
            className="boton boton--secundario"
            onClick={() => {
              elegir(termo.contenedor);
              navigate('/');
            }}
          >
            Ver en vivo
          </button>
          {!supervisor && (
            <HoldButton {...propsMantener} fillColor="#b42318" doneLabel="Entregado" onHold={() => void quitar()}>
              Mantén para entregar el termo
            </HoldButton>
          )}
          {supervisor && !registrado && (
            <button type="button" className="boton boton--primario" onClick={() => onRegistrar(termo.contenedor)}>
              Registrar este termo
            </button>
          )}
          {supervisor && termo.asignadoA && (
            <HoldButton {...propsMantener} fillColor="#b42318" doneLabel="Desvinculado" onHold={() => void quitar()}>
              Mantén para desvincular
            </HoldButton>
          )}
          {supervisor && registrado && (
            <HoldButton {...propsMantener} fillColor="#390f07" doneLabel="Clave nueva" onHold={() => void nuevaClave()}>
              Mantén para generar otra clave
            </HoldButton>
          )}
          {supervisor && registrado && (
            <button type="button" className="boton boton--borde" onClick={() => setVerHistorial((v) => !v)}>
              {verHistorial ? 'Ocultar historial' : 'Quién lo tuvo'}
            </button>
          )}
        </div>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        {verHistorial && <HistorialAsignaciones codigo={termo.contenedor} />}
      </div>
    </Aparecer>
  );
}

export function Termos() {
  const supervisor = useEsSupervisor();
  const { termos, cargando, error, desdeCache, recargar } = useTermo();
  const ahora = useAhora(30_000);
  const [clave, setClave] = useState<ClaveTermo | null>(null);
  const [codigoARegistrar, setCodigoARegistrar] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const visibles = termos.filter((t) =>
    (!estado || t.status === estado) &&
    `${nombreTermo(t)} ${t.contenedor} ${t.asignadoA?.nombre ?? ''}`.toLocaleLowerCase('es').includes(busqueda.trim().toLocaleLowerCase('es')),
  );

  return (
    <>
      <div className="pagina-cabecera">
        <div className="pagina-cabecera__texto">
          <Titulo>{supervisor ? 'Termos' : 'Mis termos'}</Titulo>
          <p className="subtitulo">
            {supervisor
              ? 'Supervisa la temperatura, las alertas y la asignación de los termos de tu microred.'
              : 'Los termos que llevas. Cuando termines tu turno, entrégalo para que otra enfermera lo vincule.'}
          </p>
        </div>
      </div>

      <section className="cifras" aria-label="Resumen de termos">
        <div className="cifra"><span className="cifra__valor">{cargando ? '—' : termos.length}</span><span className="cifra__nombre">{supervisor ? 'Termos en la microred' : 'Termos vinculados'}</span></div>
        <div className="cifra cifra--ok"><span className="cifra__valor">{cargando ? '—' : termos.filter((t) => t.status === 'OK').length}</span><span className="cifra__nombre">Estado normal</span></div>
        <div className="cifra cifra--peligro"><span className="cifra__valor">{cargando ? '—' : termos.filter((t) => t.status === 'ALERTA').length}</span><span className="cifra__nombre">En alerta</span></div>
        <div className="cifra cifra--alerta"><span className="cifra__valor">{cargando ? '—' : termos.filter((t) => t.status === 'SIN_DATOS').length}</span><span className="cifra__nombre">Sin datos</span></div>
      </section>
      <div className="barra-filtros barra-filtros--tarjeta">
        <Campo id="buscar-termo" etiqueta="Buscar termo">
          <input id="buscar-termo" type="search" placeholder="Nombre, código o responsable" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </Campo>
        <Campo id="estado-termo" etiqueta="Estado">
          <select id="estado-termo" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            <option value="OK">Estado normal</option><option value="ALERTA">En alerta</option><option value="SIN_DATOS">Sin datos</option>
          </select>
        </Campo>
        <button className="boton boton--primario" type="button" aria-expanded={mostrarFormulario} aria-controls="formulario-termo" onClick={() => setMostrarFormulario(!mostrarFormulario)}>
          {mostrarFormulario ? 'Ocultar formulario' : supervisor ? 'Registrar termo' : 'Vincular termo'}
        </button>
      </div>
      {clave && <PanelClave clave={clave} onCerrar={() => setClave(null)} />}
      <div id="formulario-termo" hidden={!mostrarFormulario}>
      {supervisor ? (
        <FormularioRegistrar
          codigoInicial={codigoARegistrar}
          onClave={(c) => {
            setClave(c);
            setCodigoARegistrar('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : (
        <FormularioVincular />
      )}
      </div>

      <section>
        <div className="panel__cabecera">
          <h2>{supervisor ? `${termos.length} termos` : termos.length === 1 ? 'Tu termo' : `Tus ${termos.length} termos`}</h2>
          <button type="button" className="boton boton--borde boton--chico" onClick={() => void recargar()} disabled={cargando}>
            {cargando ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
        {desdeCache && <Aviso tipo="alerta">Sin conexión: lista guardada el {formatoFechaHora(desdeCache)}.</Aviso>}
        {error && <Aviso tipo="error">{error}</Aviso>}
        {!cargando && !error && termos.length === 0 && (
          <p className="vacio">
            {supervisor
              ? 'Aún no hay termos. Registra el primero con el código que envía su sensor.'
              : 'Aún no tienes termos. Pide a tu supervisor el código y la clave del termo que vas a llevar.'}
          </p>
        )}
        {!cargando && termos.length > 0 && visibles.length === 0 && <p className="vacio">No hay termos que coincidan con tu búsqueda. Prueba otro nombre o estado.</p>}
        <p className="campo__ayuda" role="status">{visibles.length} de {termos.length} termos en esta vista</p>
        <ul className="lista-lotes">
          {visibles.map((t, i) => (
            <FilaTermo
              key={t.contenedor}
              termo={t}
              orden={i}
              supervisor={supervisor}
              ahora={ahora}
              onRegistrar={(codigo) => {
                setMostrarFormulario(true);
                setCodigoARegistrar(codigo);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onClave={(c) => {
                setClave(c);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ))}
        </ul>
      </section>
    </>
  );
}
