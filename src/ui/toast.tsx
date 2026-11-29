import { Check } from 'lucide-react';
import { useEffect } from 'react';
import { create } from 'zustand';

interface ToastState { message: string; id: number; show: (message: string) => void; }

export const useToast = create<ToastState>((set) => ({ message: '', id: 0, show: (message) => set((state) => ({ message, id: state.id + 1 })) }));
export const toast = (message: string) => useToast.getState().show(message);

export function Toaster() {
  const { message, id } = useToast();
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => useToast.setState({ message: '' }), 2600);
    return () => window.clearTimeout(timer);
  }, [message, id]);
  return message ? <div className="toast" role="status" key={id}><Check size={14} />{message}</div> : null;
}
