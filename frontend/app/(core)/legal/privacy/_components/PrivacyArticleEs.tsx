import Link from 'next/link';
import { readPublicLegalProvider } from '@/server/public-legal-provider';
import type { PrivacyBodyProps } from './PrivacyArticle';

export function PrivacyArticleEs({
  links,
}: {
  version: string;
  effective: string | null;
  links: PrivacyBodyProps['links'];
}) {
  const { email } = readPublicLegalProvider();
  return (
    <article className="stack-gap-lg text-base leading-relaxed text-text-secondary">
      <p>
        Esta política explica cómo MaxVideoAI («nosotros») recopila, utiliza, comparte y protege tus datos personales cuando visitas maxvideoai.com, creas una cuenta, adquieres recargas o generas
        contenido con IA.
      </p>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">1. Alcance</h3>
        <p>
          Cubre el tratamiento de datos dentro del espacio de trabajo de MaxVideoAI: gestión de cuentas, facturación, analíticas, generación de contenido y soporte.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">2. Datos que tratamos</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Cuenta e identidad:</strong> nombre, e-mail, hash de contraseña, país/región, idioma.
          </li>
          <li>
            <strong>Transacciones:</strong> operaciones de la billetera, recargas, recibos (monto, moneda, impuestos, marcas de tiempo), IDs de trabajos.
          </li>
          <li>
            <strong>Pagos:</strong> procesados por Stripe; guardamos identificadores y metadatos mínimos, nunca números completos de tarjeta.
          </li>
          <li>
            <strong>Uso y telemetría:</strong> datos del dispositivo, IP, user-agent, ubicación aproximada, flags, diagnósticos de errores, logs.
          </li>
          <li>
            <strong>Contenido:</strong> prompts, entradas, salidas generadas y archivos subidos necesarios para prestar el Servicio.
          </li>
          <li>
            <strong>Consentimientos y preferencias:</strong> versiones legales aceptadas, opciones de cookies, opt-in de marketing, moneda preferida.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">3. Finalidades y bases legales (RGPD)</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Prestar el Servicio:</strong> gestión de cuentas, wallet, trabajos de video, soporte — base legal: contrato.
          </li>
          <li>
            <strong>Pagos y prevención de fraude:</strong> procesamiento y monitorización — bases: contrato, interés legítimo, obligación legal.
          </li>
          <li>
            <strong>Analítica y mejora:</strong> medición de uso para mejorar funciones — bases: consentimiento para cookies no esenciales; de lo contrario, interés legítimo con salvaguardas.
          </li>
          <li>
            <strong>Emails de marketing:</strong> envío de novedades cuando aceptas recibirlas — base: consentimiento, revocable en cualquier momento.
          </li>
          <li>
            <strong>Cumplimiento y seguridad:</strong> registros, auditorías, respuesta a incidentes — bases: obligación legal e interés legítimo.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">4. Conservación</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li><strong>Cuenta y espacio de trabajo:</strong> los datos de cuenta, proyectos, conversaciones y medios se conservan para ofrecer tu espacio, historial y descargas. Puedes solicitar su supresión.</li>
          <li><strong>Revisión interna de los asistentes:</strong> las personas autorizadas pueden revisar los intercambios con Milo y Studio y su contexto para detectar problemas y mejorar el servicio. El acceso a la revisión detallada caduca 90 días después del intercambio. Las copias adicionales del contexto y las notas libres de los revisores se pueden eliminar a partir de los 90 días; la limpieza programada se ejecuta cada hora por lotes. Esto no elimina las conversaciones originales de tu espacio, los medios, los registros de recuperación de operaciones ni los comprobantes de facturación, que tienen sus propias finalidades y reglas de conservación.</li>
          <li><strong>Documentos contables:</strong> Conservamos las facturas y sus justificantes durante los plazos legales que correspondan a cada operación y ejercicio. Después, solo conservamos los documentos necesarios para una inspección o un litigio en curso, o cuando lo exija la ley.</li>
          <li><strong>Registros técnicos y copias de seguridad:</strong> su conservación depende del servicio y de las necesidades de seguridad, recuperación y obligaciones legales.</li>
        </ul>
        <p>Una solicitud de eliminación queda registrada para su tramitación; no borra por sí sola todos los datos. La caducidad de un presupuesto o enlace, o la retirada de una galería, no borra automáticamente las copias almacenadas.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">5. Proveedores</h3>
        <p>El alojamiento, almacenamiento, autenticación, pagos y correos utilizan los servicios de nuestra lista de proveedores. Según la función, los proveedores de IA reciben los prompts, ajustes y referencias necesarios para generar medios. Milo, en los generadores y en Studio, envía a OpenAI los mensajes, el modelo y los ajustes elegidos, el contexto pertinente del borrador, del proyecto y del historial, y las referencias o fragmentos seleccionados para la asistencia y los análisis solicitados.</p>
        <p>Cuando un cliente usa un rostro o una voz como referencia, el proveedor que realiza la generación recibe el archivo y trata los datos del rostro o de la voz necesarios para el resultado solicitado. Por ejemplo, BytePlus trata estos datos en las solicitudes de Seedance que le enviamos. Si apareces en el archivo o se escucha tu voz, puedes usar los datos de contacto que figuran más abajo para denunciar un uso no autorizado o retirar tu consentimiento para usos futuros, incluso sin cuenta.</p>
        <p><Link href={links.subprocessorsHref} className="text-brand underline hover:text-brandHover">Proveedores y datos tratados</Link>.</p>
        <p>Si utilizas un asistente externo mediante MCP, los datos tratados por ese asistente también están sujetos a su propia política de privacidad.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">6. Transferencias internacionales</h3>
        <p>
          Cuando los datos salen del EEE/Reino Unido, usamos garantías adecuadas como las Cláusulas Contractuales Tipo e implementamos medidas adicionales si es necesario.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">7. Seguridad</h3>
        <p>
          Aplicamos medidas técnicas y organizativas (cifrado en tránsito, controles de acceso, mínimo privilegio, monitorización, respuesta ante incidentes). Ningún método es infalible, así que
          recomendamos contraseñas robustas y, cuando exista, autenticación en dos pasos.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">8. Cookies y tecnologías similares</h3>
        <p>
          Con tu consentimiento de analítica y publicidad, compartimos con OpenAI una referencia del clic publicitario y los registros confirmados o recargas de saldo pagadas para medir los resultados publicitarios. Estos eventos incluyen una referencia seudónima, la fecha y, para los pagos, el monto y la moneda. Esta integración no envía tu correo electrónico, teléfono, prompts ni medios generados.
        </p>
        <p>
          Usamos cookies esenciales para el funcionamiento y, con tu consentimiento, cookies de analítica o publicidad. Puedes retirar el consentimiento desde el banner o los ajustes. Consulta la{' '}
          <Link href={links.cookiesHref} className="text-brand underline hover:text-brandHover">
            Política de cookies
          </Link>{' '}
          para más información.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">9. Tus derechos (UE/EEE/R.-U.)</h3>
        <p>
          Según la ley aplicable puedes ejercer acceso, rectificación, supresión, restricción, portabilidad u oposición. También puedes retirar tu consentimiento escribiendo a{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          . En la Unión Europea puedes presentar una reclamación ante una autoridad de protección de datos, en particular la de tu residencia habitual, tu lugar de trabajo o el lugar de la presunta infracción. También puedes dirigirte a la <a className="underline" href="https://www.aepd.es/">Agencia Española de Protección de Datos (AEPD)</a>.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">10. Menores</h3>
        <p>El Servicio está reservado a adultos de 18 años o más, o que hayan alcanzado la mayoría de edad en su país si es superior. Si crees que un menor nos ha facilitado datos personales, avísanos para que podamos investigar y eliminar los datos que correspondan.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">11. Cambios</h3>
        <p>Te avisaremos de los cambios importantes en la aplicación o por correo electrónico. Esta política explica cómo tratamos tus datos. Si una nueva finalidad requiere tu consentimiento, te lo pediremos por separado. Puedes retirarlo sin que esto afecte a la licitud del tratamiento anterior a la retirada.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">12. Contacto</h3>
        <p>
          ¿Dudas sobre privacidad? Escribe a{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          .
        </p>
      </section>
    </article>
  );
}
