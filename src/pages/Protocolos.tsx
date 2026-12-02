import { useCallback, useEffect, useState } from 'react';
import { mensajeDeError } from '../api/http';
import type { Protocolo } from '../api/inteligencia';
import { aprobarProtocolo, cargarProtocolo, listarProtocolos, obtenerProtocolo } from '../api/servicios';
import { Seccion, Titulo } from '../components/Animados';
import { BarraIntelligence } from '../components/Intelligence';
import { Aviso, Campo } from '../components/Campo';
import { useEsSupervisor } from '../context/SesionContext';
import { formatoFechaHora } from '../lib/format';

const CLASE_ESTADO: Record<Protocolo['status'], string> = {
  BORRADOR: 'chip chip--alerta',
  APROBADO: 'chip chip--ok',
  REEMPLAZADO: 'chip',
};

const TEXTO_ESTADO: Record<Protocolo['status'], string> = {
  BORRADOR: 'Borrador',
  APROBADO: 'Aprobado',
  REEMPLAZADO: 'Reemplazado',
};

export function Protocolos() {
  const supervisor = useEsSupervisor();
  const [lista, setLista] = useState<Protocolo[]>([]);
  const [abierto, setAbierto] = useState<Protocolo | null>(null);
  const [form, setForm] = useState({ code: '', kind: 'PROTOCOLO' as Protocolo['kind'], title: '', source: '', content: '' });
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);

  const cargar = useCallback(async () => {
    try {
      setLista(await listarProtocolos());
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function ver(p: Protocolo) {
    if (abierto?.id === p.id) {
      setAbierto(null);
      return;
    }
    try {
      setAbierto(await obtenerProtocolo(p.id));
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    }
  }

  async function aprobar(p: Protocolo) {
    setOcupado(`aprobar-${p.id}`);
    setMensaje(null);
    try {
      const r = await aprobarProtocolo(p.id);
      setMensaje({ tipo: 'exito', texto: `${r.code} v${r.version} aprobado. Desde ahora se usa como fuente.` });
      if (abierto?.id === p.id) setAbierto(r);
      await cargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  async function guardar() {
    setOcupado('cargar');
    setMensaje(null);
    try {
      const r = await cargarProtocolo({ ...form, code: form.code.trim().toUpperCase() });
      setMensaje({ tipo: 'exito', texto: `${r.code} v${r.version} guardado como borrador. Revísalo y apruébalo para usarlo como fuente.` });
      setForm({ code: '', kind: 'PROTOCOLO', title: '', source: '', content: '' });
      await cargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  /** Para cargar una versión nueva de uno existente, se precarga su texto. */
  function nuevaVersion(p: Protocolo) {
    setForm({ code: p.code, kind: p.kind, title: p.title, source: p.source ?? '', content: p.content ?? '' });
    document.getElementById('protocolo-codigo')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <>
      <BarraIntelligence />
      <Titulo>Protocolos</Titulo>
      <p className="subtitulo">
        Fuentes de VacTy Intelligence. Solo las versiones <strong>aprobadas</strong> se citan en los expedientes. Los
        procedimientos PRE-* son los que sugiere VacTy Predict: mientras estén en borrador, la app los muestra como tales.
      </p>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}

      <Seccion>
        <div className="seccion__cabecera">
          <h2>Catálogo</h2>
        </div>
        {lista.length === 0 ? (
          <p className="vacio">Aún no hay protocolos.</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Título</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Creado</th>
                  <th scope="col">
                    <span className="solo-lectores">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">
                      {p.code} <small className="etiqueta">v{p.version}</small>
                    </th>
                    <td>{p.title}</td>
                    <td>{p.kind === 'PROCEDIMIENTO' ? 'Procedimiento' : 'Protocolo'}</td>
                    <td>
                      <span className={CLASE_ESTADO[p.status]}>{TEXTO_ESTADO[p.status]}</span>
                    </td>
                    <td>{formatoFechaHora(p.createdAt)}</td>
                    <td className="tabla__acciones">
                      <button type="button" className="boton boton--borde boton--chico" onClick={() => void ver(p)} aria-expanded={abierto?.id === p.id}>
                        {abierto?.id === p.id ? 'Ocultar' : 'Ver'}
                      </button>
                      {supervisor && p.status === 'BORRADOR' && (
                        <button type="button" className="boton boton--secundario boton--chico" onClick={() => void aprobar(p)} disabled={ocupado != null}>
                          {ocupado === `aprobar-${p.id}` ? 'Aprobando…' : 'Aprobar'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      {abierto && (
        <Seccion>
          <div className="seccion__cabecera">
            <h2>
              {abierto.code} v{abierto.version} · {abierto.title}
            </h2>
            {supervisor && (
              <button type="button" className="boton boton--borde boton--chico" onClick={() => nuevaVersion(abierto)}>
                Cargar una versión nueva
              </button>
            )}
          </div>
          {abierto.source && <p className="etiqueta">Fuente: {abierto.source}</p>}
          <p className="etiqueta">{abierto.fragments} fragmentos citables</p>
          <pre className="texto-protocolo">{abierto.content}</pre>
        </Seccion>
      )}

      {supervisor && (
        <Seccion
          as="form"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <div className="seccion__cabecera">
            <h2>Cargar un protocolo o una versión nueva</h2>
          </div>
          <p className="campo__ayuda">
            Con un código existente se crea su versión siguiente. Usa títulos con # para dividir las secciones que se citan.
          </p>
          <div className="fila-campos">
            <Campo id="protocolo-codigo" etiqueta="Código">
              <input
                id="protocolo-codigo"
                value={form.code}
                maxLength={40}
                placeholder="NTS-CADENA-FRIO"
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
              />
            </Campo>
            <Campo id="protocolo-tipo" etiqueta="Tipo">
              <select id="protocolo-tipo" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Protocolo['kind'] })}>
                <option value="PROTOCOLO">Protocolo</option>
                <option value="PROCEDIMIENTO">Procedimiento</option>
              </select>
            </Campo>
          </div>
          <Campo id="protocolo-titulo" etiqueta="Título">
            <input id="protocolo-titulo" value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </Campo>
          <Campo id="protocolo-fuente" etiqueta="Fuente oficial (norma, resolución, manual)">
            <input id="protocolo-fuente" value={form.source} maxLength={300} onChange={(e) => setForm({ ...form, source: e.target.value })} />
          </Campo>
          <Campo id="protocolo-texto" etiqueta="Texto">
            <textarea id="protocolo-texto" rows={10} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
          </Campo>
          <button type="submit" className="boton boton--primario" disabled={ocupado != null}>
            {ocupado === 'cargar' ? 'Guardando…' : 'Guardar como borrador'}
          </button>
        </Seccion>
      )}
    </>
  );
}
