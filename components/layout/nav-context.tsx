"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics/track";

interface NavContextValue {
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
}

const NavContext = createContext<NavContextValue>({
  menuOpen: false,
  setMenuOpen: () => {},
});

/** Compartilha o estado do menu mobile entre o cabeçalho e a barra inferior. */
export function NavProvider({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpenState] = useState(false);
  const previous = useRef(menuOpen);

  // menu_open / menu_close (Fase 7) — qualquer origem (hamburger, bottom nav, "+").
  useEffect(() => {
    if (previous.current !== menuOpen) {
      trackEvent(menuOpen ? "menu_open" : "menu_close");
      previous.current = menuOpen;
    }
  }, [menuOpen]);

  const setMenuOpen = useCallback((open: boolean) => setMenuOpenState(open), []);

  return (
    <NavContext.Provider value={{ menuOpen, setMenuOpen }}>
      {children}
    </NavContext.Provider>
  );
}

export function useNav() {
  return useContext(NavContext);
}
