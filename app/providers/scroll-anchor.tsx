'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import React, {
    createContext,
    type ReactNode,
    type RefCallback,
    useCallback,
    useContext,
    useEffect,
    useRef,
} from 'react';

import { Logger } from '@/app/shared/lib/logger';

type URLFragment = string;

type RegisterScrollAnchorFn = (key: string, element: HTMLElement) => void;

const ScrollAnchorContext = createContext<RegisterScrollAnchorFn>(
    typeof WeakRef !== 'undefined'
        ? (key: string) => {
              Logger.warn('[providers:scroll-anchor] Ignoring registration, missing ScrollAnchorProvider', { key });
          }
        : // This entire implementation gets disabled if WeakRef is not supported
          () => {
              /* empty */
          },
);

export const ScrollAnchorProvider =
    typeof WeakRef !== 'undefined'
        ? function ScrollAnchorProvider({ children }: { children: ReactNode }) {
              const pathname = usePathname();
              const searchParams = useSearchParams();
              const queryString = searchParams.toString();
              const registeredScrollTargets = useRef(new Map<URLFragment, WeakRef<HTMLElement>[]>());
              const scrollEnabled = useRef<boolean>(false);
              const maybeScroll = useCallback(() => {
                  if (scrollEnabled.current === false) {
                      return;
                  }
                  const targetsByFragment = registeredScrollTargets.current;
                  // eslint-disable-next-line no-restricted-syntax -- strip leading hash from URL fragment
                  const fragment = window.location.hash.replace(/^#/, '');
                  const targets = targetsByFragment.get(fragment);
                  if (!targets) {
                      return;
                  }
                  targets.some(targetWeakRef => {
                      const target = targetWeakRef.deref();
                      if (!target) {
                          return false;
                      }
                      scrollEnabled.current = false;
                      target.scrollIntoView();
                      return true;
                  });
              }, []);
              const registerScrollAnchor = useCallback(
                  (fragment: string, element: HTMLElement) => {
                      element.setAttribute('id', fragment);
                      const targetsByFragment = registeredScrollTargets.current;
                      const targets = targetsByFragment.get(fragment) ?? [];
                      targetsByFragment.set(fragment, targets);
                      targets.unshift(new WeakRef(element));
                      maybeScroll();
                  },
                  [maybeScroll],
              );
              useEffect(() => {
                  let distanceScrolled = 0;
                  let lastKnownScrollPosition = window.scrollY;
                  const handleScroll = () => {
                      const currentScrollPosition = window.scrollY;
                      distanceScrolled += Math.abs(lastKnownScrollPosition - currentScrollPosition);
                      lastKnownScrollPosition = currentScrollPosition;
                      if (distanceScrolled > 44) {
                          // If the user has scrolled the page while waiting for the target
                          // to appear during initial load, we do not want to steal control
                          // away from them.
                          scrollEnabled.current = false;
                          window.removeEventListener('scroll', handleScroll);
                      }
                  };
                  window.addEventListener('scroll', handleScroll, { passive: true });
                  return () => {
                      window.removeEventListener('scroll', handleScroll);
                  };
              }, []);
              useEffect(() => {
                  scrollEnabled.current = true;
                  maybeScroll();
              }, [pathname, queryString, maybeScroll]);
              return (
                  <ScrollAnchorContext.Provider value={registerScrollAnchor}>{children}</ScrollAnchorContext.Provider>
              );
          }
        : // This entire implementation gets disabled if WeakRef is not supported
          React.Fragment;

export function useScrollAnchor(key: URLFragment): RefCallback<HTMLElement> {
    const registerScrollTarget = useContext(ScrollAnchorContext);
    return useCallback(
        instance => {
            if (!instance) {
                return;
            }
            registerScrollTarget(key, instance);
        },
        [key, registerScrollTarget],
    );
}
