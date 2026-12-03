import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useSesion, useUsuario } from '../context/SesionContext';
import { useTermo } from '../context/TermoContext';
import { useTiempoReal } from '../context/TiempoRealContext';
import { useEnLinea } from '../lib/hooks';
import { nombreTermo } from '../lib/termo';
import { Aviso } from './Campo';
import { BannerAlarma, BannerConexion } from './Banners';
import BellToggle from './reactbits/BellToggle/BellToggle';

const ICONOS: Record<string, string> = {
  '/termos': 'M8 3h8v4H8z M6 7h12v14H6z M9 11h6 M9 15h6',
  '/': 'M3 12h4l3-8 4 16 3-8h4',
  '/alertas': 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  '/inteligencia': 'M4 19V9 M10 19V4 M16 19v-6 M22 19V7',
  '/historial': 'M3 11a9 9 0 1 1 3 8 M3 4v7h7 M12 7v5l3 2',
  '/lotes': 'm3 7 9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M7 5l9 4',
};

/** Termo que se muestra en En vivo, Historial y Lotes: selector cuando hay más de uno. */
function SelectorTermo() {
  const { termos, termo, elegir } = useTermo();
  if (!termo) return null;
  if (termos.length === 1)
    return (
      <span className="cabecera__termo" title={`Código del termo: ${termo.contenedor}`}>
        {nombreTermo(termo)}
      </span>
    );
  return (
    <select
      className="cabecera__selector"
      aria-label="Termo que se muestra"
      value={termo.contenedor}
      onChange={(e) => elegir(e.target.value)}
    >
      {termos.map((t) => (
        <option key={t.contenedor} value={t.contenedor}>
          {nombreTermo(t)} ({t.contenedor})
        </option>
      ))}
    </select>
  );
}

export function Layout() {
  const { salir } = useSesion();
  const usuario = useUsuario();
  const { perdido, descartarPerdido } = useTermo();
  const { sonido, cambiarSonido, alertasAbiertas } = useTiempoReal();
  const enLinea = useEnLinea();
  const { pathname } = useLocation();
  const [saliendo, setSaliendo] = useState(false);
  const reducirMovimiento = useReducedMotion();
  const supervisor = usuario.rol === 'SUPERVISOR';

  const activas = alertasAbiertas.filter((a) => a.status === 'ACTIVE').length;
  const contador =
    activas > 0 ? (
      <span className="contador" aria-label={`${activas} activas`}>
        {activas}
      </span>
    ) : undefined;

  const alertas = { label: 'Alertas', href: '/alertas', extra: contador, ariaLabel: activas ? `Alertas, ${activas} activas` : undefined };
  const inteligencia = { label: 'Inteligencia', href: '/inteligencia', ariaLabel: 'VacTy Intelligence' };
  const items = supervisor
    ? [
        { label: 'Termos', href: '/termos' },
        { label: 'En vivo', href: '/' },
        alertas,
        inteligencia,
        { label: 'Historial', href: '/historial' },
        { label: 'Lotes', href: '/lotes' },
      ]
    : [
        { label: 'En vivo', href: '/' },
        alertas,
        inteligencia,
        { label: 'Historial', href: '/historial' },
        { label: 'Lotes', href: '/lotes' },
        { label: 'Mis termos', href: '/termos' },
      ];
  // VacTy Predict, Incident y Report (con jornadas y protocolos) cuelgan de VacTy Intelligence en la navegación.
  const seccionActiva = /^\/(predict|incidentes|informes|jornadas|protocolos)(\/|$)/.test(pathname) ? '/inteligencia' : pathname;

  async function cerrar() {
    setSaliendo(true);
    try {
      await salir();
    } catch {
      // aunque el servidor no responda, la sesión local ya se cerró
    }
  }

  return (
    <div className="app">
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>
      <aside className="navegacion">
        <Link to={supervisor ? '/termos' : '/'} className="navegacion__marca" aria-label="VacTy, inicio">
          <img src="/favicon.svg" width="40" height="40" alt="" />
          <span>VacTy<small>Cadena de frío</small></span>
        </Link>
        <p className="navegacion__etiqueta">Espacio de trabajo</p>
        <nav aria-label="Navegación principal" className="navegacion__links">
          {items.map((item) => (
            <Link key={item.href} to={item.href}
              className={`navegacion__link${seccionActiva === item.href ? ' navegacion__link--activo' : ''}`}
              aria-label={'ariaLabel' in item ? item.ariaLabel : undefined}
              aria-current={seccionActiva === item.href ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={ICONOS[item.href]} />
              </svg>
              <span>{item.label}</span>
              {'extra' in item && item.extra}
            </Link>
          ))}
        </nav>
        <div className="navegacion__pie">
          <span className="navegacion__etiqueta">Tu espacio VacTy</span>
          <Link to="/cuenta" className="navegacion__cuenta" aria-current={pathname === '/cuenta' ? 'page' : undefined}>
            <span className="navegacion__avatar" aria-hidden="true">{(usuario.nombre ?? usuario.dni).slice(0, 1).toUpperCase()}</span>
            <span><strong>{usuario.nombre ?? usuario.dni}</strong><small>{supervisor ? 'Supervisor' : 'Enfermera'} · Mi cuenta</small></span>
          </Link>
          <button type="button" className="boton boton--borde" onClick={cerrar} disabled={saliendo}>
            {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </aside>
      <div className="espacio-trabajo">
      <header className="cabecera">
        <div className="cabecera__fila">
          <div className="cabecera__ubicacion"><span>Panel de control</span><strong>{items.find((item) => item.href === seccionActiva)?.label ?? 'Mi cuenta'}</strong></div>
          <div className="cabecera__acciones">
            <SelectorTermo />
            <span className={`chip ${enLinea ? 'chip--ok' : 'chip--peligro'}`} title={enLinea ? 'En línea' : 'Sin internet'}>
              <span className="chip__punto" aria-hidden="true" />
              <span className="chip__texto">{enLinea ? 'En línea' : 'Sin internet'}</span>
            </span>
            <BellToggle
              size="sm"
              label="Sonido de la alarma"
              offLabel="Sonido silenciado"
              onLabel="Sonido activado"
              pressed={sonido}
              onChange={cambiarSonido}
              color="#390f07"
              background="#fff3c2"
              onColor="#ffde59"
              onBackground="#390f07"
              badge={false}
              className="cabecera__sonido"
            />
          </div>
        </div>
      </header>
      <BannerConexion />
      <BannerAlarma />
      <main className="contenido" id="contenido" tabIndex={-1}>
        {perdido && (
          <div className="aviso-cerrable">
            <Aviso tipo="alerta">{perdido}</Aviso>
            <button type="button" className="boton boton--borde boton--chico" onClick={descartarPerdido}>
              Entendido
            </button>
          </div>
        )}
        {!usuario.perfilCompleto && pathname !== '/cuenta' && (
          <Aviso tipo="info">
            Completa tu nombre y tu establecimiento para que tu {supervisor ? 'equipo' : 'supervisor'} te identifique.{' '}
            <Link to="/cuenta">Completar mis datos</Link>
          </Aviso>
        )}
        <motion.div
          key={pathname}
          initial={reducirMovimiento ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducirMovimiento ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>
      <footer className="pie-app">VacTy <span>Monitoreo y gestión de la cadena de frío</span></footer>
      </div>
    </div>
  );
}
