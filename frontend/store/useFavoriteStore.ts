"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { FavoriteCourt } from "@/types";

interface FavoriteState {
  favorites: FavoriteCourt[];
  toggleFavorite: (court: FavoriteCourt) => boolean;
  removeFavorite: (courtId: string) => void;
  clearFavorites: () => void;
  isFavorite: (courtId: string) => boolean;
}

export const useFavoriteStore = create<FavoriteState>()(
  persist(
    (set, get) => ({
      favorites: [],
      toggleFavorite: (court) => {
        const exists = get().favorites.some((item) => item._id === court._id);
        if (exists) {
          set({
            favorites: get().favorites.filter((item) => item._id !== court._id),
          });
          return false;
        }
        set({ favorites: [court, ...get().favorites] });
        return true;
      },
      removeFavorite: (courtId) =>
        set({
          favorites: get().favorites.filter((item) => item._id !== courtId),
        }),
      clearFavorites: () => set({ favorites: [] }),
      isFavorite: (courtId) => get().favorites.some((item) => item._id === courtId),
    }),
    {
      name: "badminton-favorites-storage",
    }
  )
);
