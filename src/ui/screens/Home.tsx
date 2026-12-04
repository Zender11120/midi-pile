export function HomeScreen({ canResume, onResume, onNew, onRules }: { canResume: boolean; onResume: () => void; onNew: () => void; onRules: () => void }) {
  return (
    <main className="home">
      <div className="home__sign">
        <h1 className="title">Midi pile</h1>
        <p className="subtitle">Un jeu de cartes et de nerfs, au soleil de midi.</p>
      </div>
      <nav className="home__menu">
        {canResume && (
          <button type="button" className="button button--primary button--big" onClick={onResume}>
            Reprendre la partie
          </button>
        )}
        <button type="button" className={`button button--big${canResume ? '' : ' button--primary'}`} onClick={onNew}>
          Nouvelle partie solo
        </button>
        <button type="button" className="button button--big" onClick={onRules}>
          Règles
        </button>
      </nav>
    </main>
  );
}
