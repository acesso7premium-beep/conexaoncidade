"use client";

import { createContext, useContext, useState } from "react";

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
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <NavContext.Provider value={{ menuOpen, setMenuOpen }}>
      {children}
    </NavContext.Provider>
  );
}

export function useNav() {
  return useContext(NavContext);
}
