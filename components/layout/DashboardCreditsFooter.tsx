import packageJson from "@/package.json";
import styles from "@/app/(dashboard)/layout.module.css";

const appVersion = packageJson.version;

/** Centered platform credits footer displayed below the dashboard module area. */
export function DashboardCreditsFooter() {
  return (
    <footer className={styles.creditsFooter} aria-label="Créditos de la plataforma">
      <span className={styles.creditsVersion}>Lumbra v{appVersion}</span>
      <span className={styles.creditsSeparator} aria-hidden="true">
        ·
      </span>
      <span>
        Made by{" "}
        <a
          href="https://adamind.cloud"
          target="_blank"
          rel="noopener noreferrer"
          className={styles.creditsLink}
        >
          Adamind Labs
        </a>
      </span>
    </footer>
  );
}
