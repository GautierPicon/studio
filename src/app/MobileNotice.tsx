import AuroraBackground from './AuroraBackground';

export default function MobileNotice() {
  return (
    <main className="mobile-notice">
      <AuroraBackground />
      <div className="mobile-notice__scrim" aria-hidden="true" />
      <div className="mobile-notice__content">
        <div className="mobile-notice__brand">
          <span className="mobile-notice__mark" aria-hidden="true" />
          Elaris Studio
        </div>
        <h1 className="mobile-notice__title">Elaris Studio is only available on desktop for now</h1>
      </div>
    </main>
  );
}
