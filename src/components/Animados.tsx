// Envoltorios de los componentes de React Bits con los valores de VacTy, para usarlos igual en todas las pantallas.
import type { ReactNode } from 'react';
import AnimatedContent from './reactbits/AnimatedContent/AnimatedContent';

/** Título siempre legible desde el primer render. */
export function Titulo({ children }: { children: string }) {
  return <h1 className="titulo-pagina">{children}</h1>;
}

type PropsSeccion = React.HTMLAttributes<HTMLElement> & {
  as?: 'section' | 'div' | 'form';
  onSubmit?: React.FormEventHandler<HTMLElement>;
  noValidate?: boolean;
};

/** Bloque abierto de contenido (sin caja): el ritmo lo dan el espacio y la tipografía. */
export function Seccion({ as: Tag = 'section', className = '', ...props }: PropsSeccion) {
  return <Tag className={`seccion ${className}`} {...(props as object)} />;
}

/** Entrada suave al aparecer en pantalla. `orden` escalona varios elementos seguidos. */
export function Aparecer({
  children,
  orden = 0,
  as = 'div',
  className,
}: {
  children: ReactNode;
  orden?: number;
  as?: 'div' | 'li' | 'section';
  className?: string;
}) {
  return (
    <AnimatedContent as={as} className={className} delay={Math.min(orden, 8) * 0.06} threshold={0.05}>
      {children}
    </AnimatedContent>
  );
}

/** Las cifras operativas muestran su valor real desde el primer render. */
export function Numero({ valor, decimales = 0, sufijo = '' }: { valor: number | null | undefined; decimales?: number; sufijo?: string }) {
  if (valor == null || !Number.isFinite(valor)) return <>—</>;
  return <>{valor.toLocaleString('es-PE', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}{sufijo}</>;
}

/** Se conserva el nombre del componente para sus consumidores. */
export function TemperaturaRodante({ valor, color }: { valor: number; color: string }) {
  return (
    <span className="temperatura-rodante" aria-hidden="true" style={{ color }}>
      <span className="temperatura-rodante__valor">{valor.toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
      <span className="temperatura-rodante__unidad">°C</span>
    </span>
  );
}
