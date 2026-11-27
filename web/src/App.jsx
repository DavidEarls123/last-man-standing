import { Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { Spinner } from './components/ui.jsx';
import AuthPage from './pages/AuthPage.jsx';
import LeagueListPage from './pages/LeagueListPage.jsx';
import LeagueHomePage from './pages/LeagueHomePage.jsx';
import GameweekPage from './pages/GameweekPage.jsx';
import PickPage from './pages/PickPage.jsx';
import LeagueAdminPage from './pages/LeagueAdminPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import SuperAdminPage from './pages/SuperAdminPage.jsx';
import InboxPage from './pages/InboxPage.jsx';
import JoinPage from './pages/JoinPage.jsx';
import { ActiveLeagueProvider, LeagueProvider, useActiveLeague, useLeague } from './league.jsx';
import Logo from './components/Logo.jsx';
import GameMark from './components/GameMark.jsx';
import { BRAND, GAMES } from './lib/brand.js';
import { usePlatform } from './platform.jsx';
import { InboxProvider, useInbox } from './inbox.jsx';
import { Toast } from './components/ui.jsx';

/**
 * Three levels, top to bottom: the company, then the game, then the league.
 *
 * The company bar carries nothing but the company and your account. The game
 * bar under it is a selector — one game today, and a second would simply be a
 * second chip. Everything below belongs to whichever league you are in.
 */
function TopBar() {
  const { user, signOut } = useAuth();
  const platform = usePlatform();
  const { pathname } = useLocation();
  const { active } = useActiveLeague();
  // Every route belongs to a game. A second game would own its own path prefix;
  // until then everything is Last One Standing, league pages included.
  const activeGame = GAMES.find((game) => game.path !== '/' && pathname.startsWith(game.path))
    ?? GAMES[0];
  // Inside a league the game bar stops being a label and becomes the way out:
  // the chip is the game's home — your leagues — and the league you are in
  // trails after it, so the page says where you are and how to leave.
  const insideLeague = Boolean(active) && pathname.startsWith('/leagues/');

  return (
    <div className="platformbars">
      <header className="companybar">
        <div className="companybar-inner">
          <NavLink to="/" className="brand">
            <span className={`brand-mark mark-${platform.mark}`}>
              <Logo size={30} hole="var(--pitch-deep)" variant={platform.mark} />
            </span>
            <span className="brand-company">{platform.company}</span>
          </NavLink>
          <div className="topbar-spacer" />
          {user && (
            <>
              <RoleBadge />
              {user.isSuperAdmin && (
                // "Platform" said nothing the badge beside it was not already
                // saying. This is a door, so it is named after the room.
                <NavLink
                  to="/admin"
                  className="btn btn-sm btn-ghost"
                  title="Platform administration: leagues, people, results, notifications and settings"
                >Admin</NavLink>
              )}
              <InboxButton />
              <NavLink to="/account" className="btn btn-sm btn-ghost desktop-only">Account</NavLink>
              <button type="button" className="btn-sm btn-ghost" onClick={signOut}>Sign out</button>
            </>
          )}
        </div>
      </header>

      <nav className="gamebar" aria-label="Games">
        <div className="gamebar-inner">
          {GAMES.map((game) => {
            const here = game.key === activeGame.key;
            // Selected means "you are on this game's home page". Inside a
            // league you are a level below it, so the chip is a way back.
            const selected = here && !insideLeague;
            return (
              <Link
                key={game.key}
                to={game.path}
                className={`gamechip${selected ? ' selected' : ''}${here && insideLeague ? ' gamechip-back' : ''}`}
                aria-current={selected ? 'page' : undefined}
                title={here && insideLeague ? `Back to ${game.name} — all your leagues` : undefined}
              >
                {here && insideLeague && <span className="gamechip-arrow" aria-hidden="true">‹</span>}
                <GameMark game={game.key} size={19} hole={selected ? 'var(--floodlight)' : 'var(--pitch)'} />
                {game.name}
              </Link>
            );
          })}
          {insideLeague ? (
            <span className="gamebar-crumb">
              <span className="gamebar-sep" aria-hidden="true">›</span>
              <span className="gamebar-here">{active.name}</span>
            </span>
          ) : (
            GAMES.length === 1 && <span className="gamebar-soon">More games coming</span>
          )}
        </div>
      </nav>
    </div>
  );
}

/**
 * Which of the three you are, right now, said plainly.
 *
 * It depends on where you are standing, not on the account alone: the same
 * person runs one league and plays in another. Three colours chosen to stay
 * three colours under red-green and blue-yellow colour blindness, and all
 * three sit clear of the pitch green behind them.
 */
function RoleBadge() {
  const { user } = useAuth();
  const { active } = useActiveLeague();
  if (!user) return null;

  const [label, tone] = user.isSuperAdmin
    ? ['Platform Admin', 'platform']
    : (active?.role === 'admin' || (!active && user.runsALeague))
      ? ['League Admin', 'league']
      : ['Player', 'player'];

  return <span className={`rolebadge role-${tone}`}>{label}</span>;
}

/**
 * The way into the app's own inbox, with a count of what has not been read.
 * Nothing is emailed while the platform has no mail server, so this is where
 * a reminder or a result actually reaches somebody.
 */
function InboxButton() {
  const { unread } = useInbox();
  return (
    <NavLink to="/inbox" className="btn btn-sm btn-ghost inbox-btn" aria-label={
      unread ? `Messages — ${unread} unread` : 'Messages'
    }>
      <span aria-hidden="true">✉</span>
      <span className="desktop-only">Messages</span>
      {unread > 0 && <span className="inbox-badge">{unread > 99 ? '99+' : unread}</span>}
    </NavLink>
  );
}

/** A new message, announced wherever you happen to be. */
function InboxToast() {
  const { arrived, clearArrived } = useInbox();
  return <Toast message={arrived ? `New message: ${arrived}` : ''} onDone={clearArrived} ms={5000} />;
}

/**
 * One nav element, two shapes: a thumb-friendly bar pinned to the bottom on a
 * phone, and a row of pills under the header on a wider screen.
 */
function LeagueNav() {
  const { league } = useLeague();
  if (!league) return null;
  const base = `/leagues/${league.id}`;
  const canPick = league.entry?.status === 'active' && !(league.status === 'completed');
  const isAdmin = league.role === 'admin' || league.role === 'super_admin';

  return (
    <nav className="leaguenav" aria-label="League sections">
      <div className="leaguenav-inner">
      <NavLink to={base} end>
        <span className="tab-icon" aria-hidden="true">🏠</span>
        Home
      </NavLink>
      <NavLink to={`${base}/gameweek`}>
        <span className="tab-icon" aria-hidden="true">📊</span>
        Gameweek
      </NavLink>
      {canPick && (
        <NavLink to={`${base}/pick`}>
          <span className="tab-icon" aria-hidden="true">✅</span>
          Pick
        </NavLink>
      )}
      {isAdmin && (
        <NavLink to={`${base}/admin`}>
          <span className="tab-icon" aria-hidden="true">🛠</span>
          Manage
        </NavLink>
      )}
      {/* Inside a league the account page keeps the league's tabs, so you can
          get back to Home or Pick without going out to the league list. */}
      <NavLink to={`${base}/account`}>
        <span className="tab-icon" aria-hidden="true">👤</span>
        Account
      </NavLink>
      </div>
    </nav>
  );
}

function LeagueShell() {
  const { leagueId } = useParams();
  return (
    <LeagueProvider leagueId={Number(leagueId)}>
      <LeagueNav />
      <div className="content">
        <Routes>
          <Route index element={<LeagueHomePage />} />
          <Route path="gameweek" element={<GameweekPage />} />
          <Route path="pick" element={<PickPage />} />
          <Route path="admin" element={<LeagueAdminPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="*" element={<Navigate to="." replace />} />
        </Routes>
      </div>
    </LeagueProvider>
  );
}

function SiteFooter() {
  const platform = usePlatform();
  return (
    <footer className="sitefoot">
      <span><strong>{BRAND.product}</strong> — {BRAND.blurb}</span>
      <span>From {platform.company}</span>
    </footer>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <div className="app"><TopBar /><Spinner /></div>;

  // Signed out, the sign-in screen is the whole page — it carries its own
  // wordmark, so a second one in a header bar would only get in the way.
  if (!user) {
    return (
      <div className="app">
        <Routes>
          <Route path="/join/:code" element={<AuthPage />} />
          <Route path="/reset" element={<AuthPage initialMode="reset" />} />
          <Route path="*" element={<AuthPage />} />
        </Routes>
      </div>
    );
  }

  return (
    <InboxProvider enabled={Boolean(user)}>
    <ActiveLeagueProvider>
    <div className="app">
      <TopBar />
      <InboxToast />
      <Routes>
        <Route path="/" element={<div className="content"><LeagueListPage /></div>} />
        <Route path="/join/:code" element={<div className="content"><JoinPage /></div>} />
        <Route path="/account" element={<div className="content"><AccountPage /></div>} />
        <Route path="/inbox" element={<div className="content"><InboxPage /></div>} />
        <Route path="/admin/*" element={<div className="content"><SuperAdminPage /></div>} />
        <Route path="/leagues/:leagueId/*" element={<LeagueShell />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <SiteFooter />
    </div>
    </ActiveLeagueProvider>
    </InboxProvider>
  );
}
