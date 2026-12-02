import { Link } from 'react-router-dom';
import { LISTA_MODULOS, type ClaveModulo } from '../lib/inteligencia';

/**
 * Barra de VacTy Intelligence, arriba de todas sus pantallas: la marca lleva al resumen y los tres módulos aparecen en
 * el orden en que acompañan a la vacunación (antes, durante y después), con el actual marcado.
 */
export function BarraIntelligence({ activo }: { activo?: ClaveModulo }) {
  return (
    <nav className="vi-barra" aria-label="VacTy Intelligence">
      <Link
        to="/inteligencia"
        className={`vi-barra__marca${activo ? '' : ' vi-barra__marca--activa'}`}
        aria-current={activo ? undefined : 'page'}
      >
        <span className="vi-barra__chispa" aria-hidden="true" />
        VacTy Intelligence
      </Link>
      <ol className="vi-barra__pasos">
        {LISTA_MODULOS.map((m) => (
          <li key={m.clave}>
            <Link
              to={m.href}
              className={`vi-paso${activo === m.clave ? ' vi-paso--activo' : ''}`}
              aria-current={activo === m.clave ? 'page' : undefined}
            >
              <span className="vi-paso__numero" aria-hidden="true">
                {m.paso}
              </span>
              <span className="vi-paso__texto">
                <span className="vi-paso__momento">{m.momento}</span>
                <span className="vi-paso__nombre">{m.nombre}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
