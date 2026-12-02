import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mensajeDeError } from '../api/http';
import { abrirJornada, cerrarJornada, crearInforme, listarJornadas, listarVacunas, obtenerPerfil } from '../api/servicios';
import type { Jornada, Vacuna } from '../api/tipos';
import { Seccion, Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Aviso, Campo } from '../components/Campo';
import { useTermo } from '../context/TermoContext';
import { formatoFechaHora, formatoHora } from '../lib/format';
import { nombreTermo } from '../lib/termo';

type Mensaje = { tipo: 'error' | 'exito' | 'info'; texto: string } | null;

/** Cierre de una jornada abierta: dosis aplicadas por vacuna (solo totales, sin datos de pacientes). */
function CerrarJornada({ jornada, vacunas, onCerrada }: { jornada: Jornada; vacunas: Vacuna[]; onCerrada(j: Jornada): void }) {
  const [dosis, setDosis] = useState<Record<number, string>>({});
  const [observaciones, setObservaciones] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cerrar() {
    const filas = Object.entries(dosis)
      .map(([vaccineId, v]) => ({ vaccineId: Number(vaccineId), doses: Number(v) }))
      .filter((d) => Number.isInteger(d.doses) && d.doses > 0);
    setEnviando(true);
    setError(null);
    try {
      onCerrada(await cerrarJornada(jornada.id, filas, observaciones.trim()));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  const total = Object.values(dosis).reduce((s, v) => s + (Number(v) > 0 ? Number(v) : 0), 0);

  return (
    <form
      className="formulario"
      onSubmit={(e) => {
        e.preventDefault();
        void cerrar();
      }}
    >
      <p className="campo__ayuda">Registra el total de dosis aplicadas de cada vacuna. No se guardan datos de pacientes.</p>
      <div className="dosis">
        {vacunas.map((v) => (
          <Campo key={v.id} id={`dosis-${v.id}`} etiqueta={v.name}>
            <input
              id={`dosis-${v.id}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={10000}
              value={dosis[v.id] ?? ''}
              onChange={(e) => setDosis((d) => ({ ...d, [v.id]: e.target.value }))}
            />
          </Campo>
        ))}
      </div>
      <Campo id="observaciones" etiqueta="Observaciones (opcional)">
        <textarea id="observaciones" rows={2} maxLength={1000} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
      </Campo>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <button type="submit" className="boton boton--secundario" disabled={enviando}>
        {enviando ? 'Cerrando…' : `Cerrar jornada (${total} dosis)`}
      </button>
    </form>
  );
}

export function Jornadas() {
  const navigate = useNavigate();
  const { termos, termo } = useTermo();
  const [jornadas, setJornadas] = useState<Jornada[]>([]);
  const [vacunas, setVacunas] = useState<Vacuna[]>([]);
  const [contenedor, setContenedor] = useState(termo?.contenedor ?? '');
  const [establecimiento, setEstablecimiento] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje>(null);

  const cargar = useCallback(async () => {
    try {
      setJornadas(await listarJornadas());
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    }
  }, []);

  useEffect(() => {
    void cargar();
    listarVacunas().then(setVacunas).catch(() => setVacunas([]));
    obtenerPerfil()
      .then((p) => setEstablecimiento((actual) => actual || (p.profileCompany?.trim() ?? '')))
      .catch(() => {});
  }, [cargar]);

  async function abrir() {
    setOcupado('abrir');
    setMensaje(null);
    try {
      await abrirJornada(contenedor, establecimiento.trim());
      setMensaje({ tipo: 'exito', texto: 'Jornada abierta.' });
      await cargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  async function informe(j: Jornada) {
    setOcupado(`informe-${j.id}`);
    setMensaje({ tipo: 'info', texto: 'Generando el informe: puede tardar unos segundos.' });
    try {
      const r = await crearInforme({ jornadaId: j.id });
      navigate(`/informes/${r.report.id}`);
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
      setOcupado(null);
    }
  }

  const abiertas = jornadas.filter((j) => j.status === 'ABIERTA');
  const nombre = (c: string) => {
    const t = termos.find((x) => x.contenedor === c);
    return t ? nombreTermo(t) : `Termo ${c}`;
  };

  return (
    <>
      <BarraIntelligence activo="report" />
      <p className="migas">
        <Link to="/informes">VacTy Report</Link> / Jornadas
      </p>
      <Titulo>Jornadas</Titulo>
      <p className="subtitulo">
        Abre la jornada al empezar a vacunar con un termo y ciérrala al terminar: VacTy Report arma su informe con las
        dosis y las lecturas del sensor.
      </p>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}

      {abiertas.map((j) => (
        <Seccion key={j.id}>
          <div className="seccion__cabecera">
            <h2>
              Jornada abierta · {nombre(j.contenedor)}
            </h2>
            <span className="etiqueta">
              {j.establecimiento} · desde {formatoHora(j.startedAt)}
            </span>
          </div>
          <CerrarJornada
            jornada={j}
            vacunas={vacunas}
            onCerrada={(cerrada) => {
              setMensaje({ tipo: 'exito', texto: `Jornada cerrada con ${cerrada.totalDoses} dosis. Ya puedes generar su informe.` });
              void cargar();
            }}
          />
        </Seccion>
      ))}

      <Seccion
        as="form"
        onSubmit={(e) => {
          e.preventDefault();
          void abrir();
        }}
      >
        <div className="seccion__cabecera">
          <h2>Abrir una jornada</h2>
        </div>
        <div className="fila-campos">
          <Campo id="jornada-termo" etiqueta="Termo">
            <select id="jornada-termo" value={contenedor} onChange={(e) => setContenedor(e.target.value)} required>
              <option value="" disabled>
                Elige un termo
              </option>
              {termos.map((t) => (
                <option key={t.contenedor} value={t.contenedor}>
                  {nombreTermo(t)} ({t.contenedor})
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="jornada-establecimiento" etiqueta="Establecimiento de salud">
            <input
              id="jornada-establecimiento"
              value={establecimiento}
              maxLength={150}
              onChange={(e) => setEstablecimiento(e.target.value)}
              required
            />
          </Campo>
        </div>
        <button type="submit" className="boton boton--primario" disabled={ocupado != null || !contenedor || !establecimiento.trim()}>
          {ocupado === 'abrir' ? 'Abriendo…' : 'Abrir jornada'}
        </button>
      </Seccion>

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Jornadas recientes</h2>
        </div>
        {jornadas.length === 0 ? (
          <p className="vacio">Aún no hay jornadas.</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Termo</th>
                  <th scope="col">Establecimiento</th>
                  <th scope="col">Inicio</th>
                  <th scope="col">Fin</th>
                  <th scope="col">Dosis</th>
                  <th scope="col">
                    <span className="solo-lectores">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {jornadas.map((j) => (
                  <tr key={j.id}>
                    <th scope="row">{nombre(j.contenedor)}</th>
                    <td>{j.establecimiento}</td>
                    <td>{formatoFechaHora(j.startedAt)}</td>
                    <td>{j.endedAt ? formatoFechaHora(j.endedAt) : <span className="chip chip--ok">Abierta</span>}</td>
                    <td>{j.status === 'CERRADA' ? j.totalDoses : '—'}</td>
                    <td>
                      <button type="button" className="boton boton--borde boton--chico" onClick={() => void informe(j)} disabled={ocupado != null}>
                        {ocupado === `informe-${j.id}` ? 'Generando…' : 'Generar informe'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>
    </>
  );
}
