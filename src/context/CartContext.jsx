import { useState, useEffect } from 'react';
import { CartContext } from './cartContextDef';

const CART_STORAGE_KEY = 'bna_marketplace_cart_v1';

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // ignore storage quota errors
    }
  }, [cartItems]);

  function addToCart(resource, qtyToAdd = 1) {
    if (!resource || resource.status === 'coming_soon') return;
    const inc = Math.max(1, Number(qtyToAdd) || 1);

    setCartItems((prev) => {
      const idx = prev.findIndex((item) => item.id === resource.id);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          qty: (Number(updated[idx].qty) || 1) + inc,
        };
        return updated;
      }
      return [...prev, { ...resource, qty: inc }];
    });
  }

  function updateQuantity(resourceId, nextQty) {
    const parsed = Number(nextQty);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      removeFromCart(resourceId);
      return;
    }
    setCartItems((prev) =>
      prev.map((item) =>
        item.id === resourceId ? { ...item, qty: Math.floor(parsed) } : item
      )
    );
  }

  function removeFromCart(resourceId) {
    setCartItems((prev) => prev.filter((item) => item.id !== resourceId));
  }

  function clearCart() {
    setCartItems([]);
  }

  const totalBooks = cartItems.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
  const cartCount = totalBooks;
  const subtotal = cartItems.reduce(
    (sum, item) => sum + Number(item.price || 0) * (Number(item.qty) || 1),
    0
  );

  return (
    <CartContext.Provider
      value={{
        cartItems,
        cartCount,
        totalBooks,
        subtotal,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}