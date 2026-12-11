import styles from "./auth.module.css";

export default function BrandPanel() {
  return (
    <section className={styles.brandPanel}>
      <div className={styles.brand}>
        <span className={styles.logo}>A</span>
        <span>APPZEON <strong>PM</strong></span>
      </div>
      <div className={styles.pitch}>
        <h2>Plan projects. Ship tasks. Track progress.</h2>
        <p>One place for admins, project managers and developers to manage work and collaborate.</p>
        <ul>
          <li>Role-based access for every team member</li>
          <li>Task tracking with priorities and deadlines</li>
          <li>Live dashboards from real project data</li>
        </ul>
      </div>
      <span className="muted">© APPZEON</span>
    </section>
  );
}
