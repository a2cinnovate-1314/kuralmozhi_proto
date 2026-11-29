import { useEffect, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTE_TO_SECTION } from '../../config/moduleRegistry';
import { useAppStore } from '../../store/useAppStore';

/**
 * GlobalVoiceProvider mounts above route views so speech recognition,
 * TTS audio output, conversation context, and unfinished voice drafts
 * persist uninterrupted across module transitions.
 *
 * It also provides the single-source navigation bridge between React Router
 * and Zustand without two-way useEffect ping-pong loops.
 */
export function GlobalVoiceProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const registerNavigator = useAppStore((s) => s.registerNavigator);
  const syncSectionFromRoute = useAppStore((s) => s.syncSectionFromRoute);

  useEffect(() => {
    registerNavigator((route: string) => {
      if (window.location.pathname !== route) {
        void navigate(route, { replace: false });
      }
    });
    return () => {
      registerNavigator(null);
    };
  }, [navigate, registerNavigator]);

  // Synchronize URL changes (initial deep-link or browser back/forward) -> store
  useEffect(() => {
    const matched = ROUTE_TO_SECTION[location.pathname];
    if (matched) {
      syncSectionFromRoute(matched);
    }
  }, [location.pathname, syncSectionFromRoute]);

  return <>{children}</>;
}
