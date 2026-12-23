import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/formatters';
import { LogOutIcon, WrenchIcon } from './Icons';
import ThemeToggle from './ThemeToggle';

function UserAvatar({ user }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (user?.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.name}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className="h-8 w-8 rounded-full object-cover ring-2 ring-slate-200 dark:ring-slate-700"
      />
    );
  }

  return (
    <span
      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white ring-2 ring-slate-200 dark:bg-teal-600 dark:ring-slate-700"
      aria-hidden="true"
    >
      {getInitials(user?.name)}
    </span>
  );
}

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to={isAuthenticated ? (user?.role === 'admin' ? '/dashboard' : '/intake') : '/track'} className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-teal-400 shadow-xs dark:bg-slate-800 dark:ring-1 dark:ring-slate-700">
              <WrenchIcon className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                FixTrack
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:block">
                Repair Shop Tracker
              </span>
            </div>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            <NavLink to="/track" className={navLinkClass}>
              Track Repair
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/intake" className={navLinkClass}>
                Quick Intake
              </NavLink>
            )}
            {isAuthenticated && user?.role === 'admin' && (
              <>
                <NavLink to="/dashboard" className={navLinkClass}>
                  Dashboard
                </NavLink>
                <NavLink to="/analytics" className={navLinkClass}>
                  Analytics
                </NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />

          {isAuthenticated && user ? (
            <>
              <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-3 dark:border-slate-700 dark:bg-slate-800">
                <UserAvatar user={user} />
                <div className="flex flex-col leading-tight">
                  <span className="max-w-[140px] truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {user.name}
                  </span>
                  <span
                    className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                      user.role === 'admin'
                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/70 dark:text-teal-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                    }`}
                  >
                    {user.role === 'admin' ? 'ADMIN' : 'STAFF'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
              >
                <LogOutIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
            >
              Staff Login
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
