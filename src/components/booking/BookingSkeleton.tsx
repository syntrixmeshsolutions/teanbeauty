import styles from "./BookingFlow.module.css";

export function BookingSkeleton() {
  return (
    <>
      <section className={styles.pageHero} aria-busy="true" aria-label="Loading online booking">
        <div className={`container ${styles.heroInner}`}>
          <p className={styles.eyebrow}>Online booking</p>
          <h1 className={styles.heroTitle}>Book an appointment</h1>
          <p className={styles.heroNote}>
            Preparing our treatment list and appointment options...
          </p>
        </div>
      </section>

      <section className={styles.workspace} aria-hidden="true">
        <div className="container">
          <div className={styles.stepNav}>
            <div className={styles.stepList}>
              <span className={`${styles.stepItem} ${styles.stepItemActive}`}>
                <span className={styles.stepNum}>01</span> Services
              </span>
              <span className={styles.stepItem}>
                <span className={styles.stepNum}>02</span> Date &amp; time
              </span>
              <span className={styles.stepItem}>
                <span className={styles.stepNum}>03</span> Safety check
              </span>
              <span className={styles.stepItem}>
                <span className={styles.stepNum}>04</span> Details
              </span>
            </div>
          </div>

          <div className={styles.layout}>
            <div className={styles.mainCol}>
              <div className={styles.stepHeader}>
                <h2 className={styles.stepHeading}>Choose your services</h2>
                <p className={styles.stepSubcopy}>Loading treatments and pricing...</p>
              </div>

              <div className={styles.categoryBlock}>
                <div className={styles.serviceList}>
                  {[1, 2, 3, 4].map((item) => (
                    <div
                      key={item}
                      className={styles.serviceCard}
                      style={{ minHeight: "5.25rem", opacity: 0.72 }}
                    >
                      <div className={styles.serviceTop}>
                        <div style={{ display: "grid", gap: "0.45rem", flex: 1 }}>
                          <div
                            style={{
                              height: "1.1rem",
                              width: "55%",
                              backgroundColor: "var(--color-cream-dark)",
                              borderRadius: "2px",
                            }}
                          />
                          <div
                            style={{
                              height: "0.85rem",
                              width: "35%",
                              backgroundColor: "var(--color-cream-dark)",
                              borderRadius: "2px",
                            }}
                          />
                        </div>
                        <div
                          style={{
                            height: "2.3rem",
                            width: "4.5rem",
                            backgroundColor: "var(--color-cream-dark)",
                            borderRadius: "2px",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <aside className={styles.desktopSummary}>
              <div className={styles.summaryCard} style={{ minHeight: "12rem", opacity: 0.8 }}>
                <h2 className={styles.summaryTitle}>Your booking</h2>
                <p style={{ fontSize: "0.9375rem", opacity: 0.75 }}>
                  Loading booking summary...
                </p>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
