import { WithdrawalForm } from './WithdrawalForm';
import Link from 'next/link';
import { readPublicLegalProvider } from '@/server/public-legal-provider';

export function TermsArticleEs({
  subprocessorsHref,
}: {
  version: string;
  effective: string | null;
  subprocessorsHref: string;
}) {
  const { email } = readPublicLegalProvider();
  return (
    <article className="stack-gap-lg text-base leading-relaxed text-text-secondary">
      <p>
        Estas condiciones regulan tu cuenta de MaxVideoAI, la compra de créditos y el uso de las herramientas de creación. La política de privacidad explica cómo tratamos tus datos. Puedes decidir por separado si aceptas las cookies opcionales.
      </p>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">1. Elegibilidad y edad</h3>
        <p>
          Debes tener al menos <strong>18 años</strong> (o la mayoría de edad en tu país, si es superior) para usar el Servicio. Si actúas en nombre de una empresa
          u organización, declaras que tienes autoridad para vincularla.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">2. Tu cuenta</h3>
        <p>
          Mantén tus credenciales confidenciales y no las compartas. Eres responsable de toda actividad realizada con tu cuenta. Podemos suspender o cancelar cuentas
          que infrinjan estos Términos, hagan un uso indebido del Servicio o violen la ley.
        </p>
      </section>

      <section id="wallet-credits" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
        <h3 className="text-lg font-semibold text-text-primary">3. Precios, pagos y créditos</h3>
        <p>Al recargar el saldo, compras créditos para usarlos en MaxVideoAI. El saldo se expresa en dólares estadounidenses. Antes de pagar, comprueba los créditos que recibirás, la moneda de pago, los impuestos, los descuentos y el importe total. Stripe procesa el pago.</p>
        <p>Antes de generar, revisa el precio de los ajustes que has elegido. Si un fallo técnico impide la entrega, comprueba tu saldo y avísanos si faltan créditos. La devolución de créditos al saldo no anula el pago original.</p>
        <p>Para solicitar un reembolso o consultar qué ocurre con los créditos comprados que no hayas utilizado, escribe al correo que figura arriba. Indica el correo de tu cuenta y, si la tienes, la referencia del recibo o de la generación. Los créditos promocionales no se canjean por dinero. Conservas tus derechos legales.</p>
        <p>Para una compra anterior, consulta el vendedor y la fecha que figuran en el recibo o en la factura. Estas condiciones no modifican las operaciones anteriores.</p>
        <p><Link href="/return-policy#refund-review" className="font-medium underline">Política y procedimiento de reembolso (inglés)</Link></p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">4. Moneda de pago</h3>
        <p>Puedes pagar en dólares estadounidenses o euros según las opciones disponibles. El recibo indica la moneda del pago. Tu banco puede aplicar comisiones de cambio.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">5. Resultados asistidos por IA</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>Eres responsable de los prompts, entradas y uso de las salidas. No envíes contenido ilegal, infractor o dañino.</li>
          <li>Las salidas son probabilísticas, pueden contener artefactos y ser imprecisas. Revísalas antes de utilizarlas.</li>
          <li>No emplees las salidas para vulnerar derechos (privacidad, imagen, PI) ni leyes. Indica claramente cualquier medio sintético cuando sea obligatorio.</li>
        </ul>
      </section>

      <section id="generated-media-rights" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
        <h3 className="text-lg font-semibold text-text-primary">6. Contenido del usuario y medios generados</h3>
        <p>
          Conservas los derechos que tengas sobre los contenidos que aportes al Servicio. Los terceros conservan sus propios derechos. Podemos almacenar, procesar y mostrar
          dichos activos únicamente para entregar el render solicitado (texto-a-video o imagen-a-video), encaminar trabajos, habilitar las funciones que hayas activado en
          tu espacio de trabajo y cumplir obligaciones de seguridad. No reclamamos la propiedad de los archivos cargados.
        </p>
        <div id="reference-rights" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
          <h4 className="font-semibold text-text-primary">Uso del rostro o la voz de una persona real.</h4>
          <p>Antes de utilizar una foto, un video o una grabación como referencia, garantizas que tienes los derechos para usar el archivo. Por cada persona identificable, garantizas que has obtenido su consentimiento expreso u otra autorización válida para el uso previsto. Un representante legal o autorizado puede dar el consentimiento cuando la ley lo permita.</p>
          <p>La autorización debe cubrir el uso de la imagen o la voz para la creación solicitada, el envío de la referencia a MaxVideoAI y a los proveedores que realizan la generación, y el tratamiento de los datos del rostro o la voz por esas partes para ese fin. Esto también se aplica a los archivos obtenidos de internet, redes sociales o cámaras de vigilancia.</p>
          <p>Debes poder acreditar la autorización si se te solicita de forma razonable. Si caduca o se retira, deja de hacer nuevos usos que dependan de ella. Toda difusión del resultado debe respetar los usos autorizados. MaxVideoAI puede rechazar una referencia o suspender su reutilización si se cuestiona la autorización.</p>
        </div>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Uso comercial.</strong> Los usuarios pueden usar comercialmente sus generaciones, siempre que respeten los derechos de terceros,
            las leyes aplicables y cualquier restricción específica del modelo o proveedor utilizado.
          </li>
          <li>
            <strong>Licencia sobre los medios generados.</strong> Por cada salida creada con MaxVideoAI nos concedes una licencia mundial, no exclusiva, libre de regalías,
            transferible y sublicenciable para alojar, reproducir, indexar, mostrar y usar esos medios con el fin de (a) operar el Servicio, (b) mejorar el enrutamiento, las
            protecciones y los modelos, (c) realizar investigaciones de seguridad o abuso y (d) mostrar galerías de Ejemplos, páginas de plantillas, casos de uso u otras
            acciones de marketing.
            {' '}Para publicar un resultado en el que se pueda identificar a una persona real, incluso en una galería o un anuncio, MaxVideoAI debe contar con los derechos para ese uso.
          </li>
          <li>
            <strong>Publicación y retirada.</strong> Los nuevos renders son privados por defecto y no aparecen en las galerías públicas. MaxVideoAI puede publicar una selección tras revisarla, conforme a la licencia anterior. Para solicitar su retirada, desindexación o supresión, escribe a{' '}
            <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
            ; atenderemos la solicitud salvo obligación legal en contrario. Un enlace de archivo compartido puede dar acceso al medio. Retirar una publicación no borra por sí sola los archivos almacenados ni las copias ya descargadas por terceros.
          </li>
          <li>
            <strong>Cargas vs. contenido generado.</strong> Los logotipos, imágenes o videos que cargas siguen perteneciendo a sus respectivos titulares. Los utilizamos en las condiciones descritas anteriormente para producir el video o resolver
            incidencias. Las salidas también son tuyas, sujetas a la licencia anterior, y eres responsable de los derechos de terceros incluidos en tus entradas o salidas.
          </li>
          <li>
            <strong>Nuestra propiedad intelectual.</strong> MaxVideoAI mantiene la propiedad de la plataforma, las interfaces, los pipelines, las mejoras técnicas y los sistemas
            de seguridad. Estos Términos no te transfieren esos derechos.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">7. Propiedad del Servicio</h3>
        <p>
          Nosotros y nuestros licenciantes poseemos el Servicio, incluidos software, modelos, herramientas de seguridad, interfaz, documentación y marcas. Salvo los derechos
          limitados aquí otorgados, no se transfiere propiedad intelectual alguna.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">8. Uso aceptable</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>Prohibido el reverse engineering, el acceso no autorizado o interferir con el Servicio.</li>
          <li>Prohibido enviar contenido ilegal, difamatorio, de odio o que infrinja derechos.</li>
          <li>Prohibido usar las salidas para identificación biométrica, vigilancia o prácticas engañosas sin los permisos y avisos necesarios.</li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">9. Servicios de terceros</h3>
        <p>
          Dependemos de subencargados de confianza (Stripe para pagos, proveedores de hosting/CDN, almacenamiento, bases de datos, partners de inferencia). Consulta la
          Política de privacidad y la{' '}
          <Link href={subprocessorsHref} className="text-brand underline hover:text-brandHover">
            lista actualizada de subencargados
          </Link>
          .
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">10. Disponibilidad y cambios</h3>
        <p>
          Buscamos una alta disponibilidad pero no podemos garantizar un servicio ininterrumpido. Las funciones pueden cambiar o retirarse avisando con antelación cuando sea posible.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">11. Garantías y exenciones</h3>
        <p>
          El Servicio se ofrece “tal cual”, sin garantías de comerciabilidad, idoneidad para un propósito específico ni ausencia de infracción. Las salidas pueden ser inexactas;
          las usas bajo tu propio riesgo.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">12. Límite de responsabilidad</h3>
        <p>
          En la medida permitida por la ley, nuestra responsabilidad total se limita a los montos que nos pagaste en los 12 meses previos al evento que originó la reclamación.
          Esta cláusula no limita las responsabilidades que no puedan excluirse legalmente.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">13. Indemnización</h3>
        <p>Te comprometes a indemnizarnos frente a reclamaciones derivadas de tu contenido, de tu uso de las salidas o del incumplimiento de estos Términos. Esta obligación incluye las reclamaciones derivadas de una declaración falsa de autorización. Se limita a las consecuencias que te sean imputables. MaxVideoAI sigue respondiendo de sus propios incumplimientos y se mantienen tus derechos irrenunciables como consumidor.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">14. Terminación</h3>
        <p>
          Puedes dejar de usar el Servicio en cualquier momento. Podemos suspender o terminar el acceso si hay incumplimientos, riesgos para el Servicio o exigencias legales. Las
          secciones relativas a propiedad intelectual, exenciones, responsabilidad e indemnización sobreviven a la terminación.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">15. Ley aplicable y jurisdicción</h3>
        <p>La ley aplicable y los tribunales competentes se determinan según las normas que rigen tu contrato. Conservas la protección imperativa y las opciones para acudir a los tribunales que esas normas reconocen a los consumidores.</p>
      </section>

      <section id="withdrawal" className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">16. Derechos del consumidor y desistimiento</h3>
        <p>Si compras por internet como consumidor en la Unión Europea, por regla general puedes desistir sin indicar el motivo durante los 14 días naturales siguientes a la celebración del contrato. Puedes tener otros derechos irrenunciables en tu lugar de residencia.</p>
        <p>Antes de que venza el plazo, comunica claramente tu decisión al correo electrónico indicado arriba o por correo postal a la dirección que figura en el formulario de desistimiento que aparece a continuación. Puedes usar el formulario modelo. Identifica la compra y conserva un justificante del envío. La revisión de un reembolso comercial es un trámite distinto.</p>
        <p>En los servicios de pago que solicites expresamente iniciar durante ese plazo, es posible que debas abonar la parte proporcional ya prestada si recibiste la información exigida. Solo pierdes el derecho tras la ejecución completa, con tu consentimiento expreso previo y el reconocimiento de esa consecuencia.</p>
        <p>En el caso de contenidos digitales de pago sin soporte material, el derecho puede extinguirse al comenzar el suministro si diste tu consentimiento expreso previo, reconociste la pérdida del derecho y recibiste la confirmación exigida en un soporte duradero. El mero uso de créditos no acredita esas condiciones.</p>
        <p>En caso de desistimiento, el importe que corresponda se reembolsará dentro de los 14 días naturales siguientes a la comunicación y por el medio de pago original, salvo que aceptes expresamente otro sin coste. Si el servicio o contenido digital no es conforme, puedes pedir la puesta en conformidad gratuita y, cuando proceda, una reducción del precio o la resolución del contrato.</p>
        <WithdrawalForm locale="es" />
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">17. Cambios y nuevo consentimiento</h3>
        <p>Te avisaremos de los cambios importantes. Según su alcance, podremos pedirte que aceptes las nuevas condiciones al iniciar sesión.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">18. Contacto</h3>
        <p>
          ¿Dudas sobre estos Términos? Escribe a{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          .
        </p>
      </section>
    </article>
  );
}
