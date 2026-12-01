import { createContext, useContext } from 'react';

const SiteContext = createContext(null);

export const SiteProvider = SiteContext.Provider;

// { user, openSignup, openLogin } — pomočniki za klice k dejanju na javnih straneh.
export function useSite() {
  const value = useContext(SiteContext);
  if (!value) throw new Error('useSite mora biti uporabljen znotraj SiteProvider.');
  return value;
}
