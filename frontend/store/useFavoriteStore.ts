"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface FavoriteState {
  favoriteIds: string[];
  toggleFavorite: (courtId: string) => void;
  isFavorite: (courtId: string) => boolean;
}

export const useFavoriteStore = create<FavoriteState>()(
  persist(
    (set, get) => ({
      favoriteIds: [],
      toggleFavorite: (courtId) => {
        const exists = get().favoriteIds.includes(courtId);
        set({
          favoriteIds: exists
            ? get().favoriteIds.filter((id) => id !== courtId)
            : [...get().favoriteIds, courtId],
        });
      },
      isFavorite: (courtId) => get().favoriteIds.includes(courtId),
    }),
    {
      name: "badminton-favorites-storage",
    }
  )
);
