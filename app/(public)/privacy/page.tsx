import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Política de Privacidad | Lumbral",
  description:
    "Política de tratamiento de datos personales de Lumbral by Adamind Labs conforme a la Ley 1581 de 2012 en Colombia.",
};

export default function PrivacyPage() {
  return (
    <main
      style={{
        maxWidth: 780,
        margin: "0 auto",
        padding: "48px 20px 72px",
        color: "#0F172A",
        lineHeight: 1.7,
      }}
    >
      <Link
        href="/"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: "0.875rem",
          fontWeight: 600,
          color: "#4F46E5",
          textDecoration: "none",
          marginBottom: 24,
        }}
      >
        ← Volver a Lumbral
      </Link>

      <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: 8 }}>
        Política de Privacidad y Tratamiento de Datos
      </h1>
      <p style={{ color: "#64748B", fontSize: "0.9rem", marginBottom: 32 }}>
        Conforme a la Ley 1581 de 2012 y el Decreto 1377 de 2013 (Colombia) · Lumbral (Adamind Labs)
      </p>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          1. Responsable del tratamiento
        </h2>
        <p>
          <strong>Adamind Labs</strong>, operador de la plataforma <strong>Lumbral</strong> (
          <a href="https://lumbral.shop" style={{ color: "#4F46E5" }}>
            https://lumbral.shop
          </a>
          ), es responsable del tratamiento de los datos personales suministrados por los titulares
          de comercios registrados y usuarios de la plataforma.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          2. Datos que recopilamos y finalidad
        </h2>
        <p>
          Recopilamos únicamente los datos necesarios para operar tu cuenta y mostrar tu tienda
          pública: nombre, correo electrónico de acceso, nombre del comercio, número de teléfono /
          WhatsApp de atención, imágenes de catálogo e información operativa de suscripción. No
          vendemos ni cedemos bases de datos a terceros con fines publicitarios.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          3. Pedidos realizados por visitantes
        </h2>
        <p>
          Cuando un comprador arma un carrito en el catálogo público de un comercio y envía su
          pedido por WhatsApp, los datos digitados (nombre, teléfono, dirección o notas) se envían
          directamente en el mensaje de WhatsApp al comercio elegido para gestionar la entrega.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          Reservas en línea
        </h2>
        <p>
          Cuando reservas una cita en la página de un comercio, ese comercio es el responsable de tus datos y Lumbral los trata
          por su cuenta, como encargado. Antes de reservar te pedimos autorización para gestionar tus citas y, aparte y de forma
          opcional, para avisarte cuando sea momento de volver. Cada comercio publica su política en la página de reserva.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          Medición de uso
        </h2>
        <p>
          Usamos Umami, Microsoft Clarity y Google (Tag Manager y Analytics) para entender cómo se usan la portada de Lumbral y
          las tiendas: páginas visitadas, clics, desplazamiento, datos del navegador y del dispositivo y ubicación aproximada.
          Clarity además graba la sesión. Clarity y Google Analytics usan cookies.
        </p>
        <p>
          En las grabaciones de las reservas y del panel de los comercios ocultamos los textos, para que no muestren datos
          personales. Google no se carga en el panel de los comercios, en el inicio de sesión ni en los enlaces privados de
          citas.
        </p>
        <p>
          Microsoft y Google tratan esta información, incluso fuera de Colombia, según la{" "}
          <a href="https://privacy.microsoft.com/privacystatement" style={{ color: "#4F46E5" }}>
            declaración de privacidad de Microsoft
          </a>{" "}
          y la{" "}
          <a href="https://policies.google.com/privacy" style={{ color: "#4F46E5" }}>
            política de privacidad de Google
          </a>
          . Puedes bloquear las cookies desde tu navegador o usar el{" "}
          <a href="https://tools.google.com/dlpage/gaoptout" style={{ color: "#4F46E5" }}>
            complemento para inhabilitar Google Analytics
          </a>
          .
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          4. Seguridad y retención
        </h2>
        <p>
          Aplicamos aislamiento lógico por comercio en base de datos, cifrado en tránsito (HTTPS) y
          almacenamiento seguro de contraseñas. Conservamos la información mientras la cuenta
          permanezca activa o durante el tiempo requerido por obligaciones legales aplicables.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          5. Derechos de los titulares (Habeas Data)
        </h2>
        <p>
          Como titular de tus datos personales puedes conocer, actualizar, rectificar y solicitar la
          supresión de tu información escribiendo a{" "}
          <a href="mailto:soporte@lumbral.shop" style={{ color: "#4F46E5" }}>
            soporte@lumbral.shop
          </a>
          .
        </p>
      </section>
    </main>
  );
}
