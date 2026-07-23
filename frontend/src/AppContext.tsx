import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { api } from './api';

type User = { id: string; email: string; name: string };
export type CartItem = { product_id: string; name: string; price: number; image: string; quantity: number; variant?: string | null };

type Ctx = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;

  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  removeFromCart: (product_id: string, variant?: string | null) => void;
  updateQty: (product_id: string, quantity: number, variant?: string | null) => void;
  clearCart: () => void;
  cartTotal: number;
  cartCount: number;

  wishlist: string[];
  toggleWishlist: (product_id: string) => Promise<void>;
  refreshWishlist: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

const TOKEN_KEY = 'aa_token';
const CART_KEY = 'aa_cart';

async function saveToken(t: string | null) {
  if (Platform.OS === 'web') {
    if (t) await AsyncStorage.setItem(TOKEN_KEY, t); else await AsyncStorage.removeItem(TOKEN_KEY);
  } else {
    if (t) await SecureStore.setItemAsync(TOKEN_KEY, t); else await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}
async function loadToken(): Promise<string | null> {
  if (Platform.OS === 'web') return AsyncStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const t = await loadToken();
        if (t) {
          try {
            const u = await api<User>('/auth/me', { token: t });
            setUser(u); setToken(t);
          } catch { await saveToken(null); }
        }
        const c = await AsyncStorage.getItem(CART_KEY);
        if (c) setCart(JSON.parse(c));
      } finally { setLoading(false); }
    })();
  }, []);

  useEffect(() => { AsyncStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

  const login = async (email: string, password: string) => {
    const res = await api<{ token: string; user: User }>('/auth/login', { method: 'POST', body: { email, password } });
    await saveToken(res.token); setToken(res.token); setUser(res.user);
  };
  const register = async (name: string, email: string, password: string) => {
    const res = await api<{ token: string; user: User }>('/auth/register', { method: 'POST', body: { name, email, password } });
    await saveToken(res.token); setToken(res.token); setUser(res.user);
  };
  const logout = async () => {
    await saveToken(null); setToken(null); setUser(null); setWishlist([]);
  };

  const addToCart = (item: CartItem) => {
    setCart(prev => {
      const idx = prev.findIndex(p => p.product_id === item.product_id && (p.variant || null) === (item.variant || null));
      if (idx >= 0) {
        const next = [...prev]; next[idx] = { ...next[idx], quantity: next[idx].quantity + item.quantity }; return next;
      }
      return [...prev, item];
    });
  };
  const removeFromCart = (pid: string, variant?: string | null) => {
    setCart(p => p.filter(x => !(x.product_id === pid && (x.variant || null) === (variant || null))));
  };
  const updateQty = (pid: string, quantity: number, variant?: string | null) => {
    if (quantity <= 0) return removeFromCart(pid, variant);
    setCart(p => p.map(x => (x.product_id === pid && (x.variant || null) === (variant || null)) ? { ...x, quantity } : x));
  };
  const clearCart = () => setCart([]);
  const cartTotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);

  const refreshWishlist = useCallback(async () => {
    if (!token) { setWishlist([]); return; }
    try {
      const items = await api<any[]>('/wishlist', { token });
      setWishlist(items.map(i => i.id));
    } catch { /* ignore */ }
  }, [token]);

  useEffect(() => { refreshWishlist(); }, [refreshWishlist]);

  const toggleWishlist = async (pid: string) => {
    if (!token) throw new Error('Please sign in to save favorites');
    const has = wishlist.includes(pid);
    if (has) {
      setWishlist(w => w.filter(x => x !== pid));
      try { await api(`/wishlist/${pid}`, { method: 'DELETE', token }); } catch {}
    } else {
      setWishlist(w => [...w, pid]);
      try { await api(`/wishlist/${pid}`, { method: 'POST', token }); } catch {}
    }
  };

  return (
    <AppCtx.Provider value={{
      user, token, loading, login, register, logout,
      cart, addToCart, removeFromCart, updateQty, clearCart, cartTotal, cartCount,
      wishlist, toggleWishlist, refreshWishlist,
    }}>{children}</AppCtx.Provider>
  );
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used within AppProvider');
  return c;
}
