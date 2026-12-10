import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * Hook chuẩn React 19 để kiểm tra component đã hydrate trên Client hay chưa
 * (tránh hydration mismatch với Zustand persist mà không gọi setState trong useEffect).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}
