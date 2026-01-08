import React from 'react';
import { cn } from '../../lib/utils';
import { CheckCircle, XCircle, Info, AlertTriangle, X } from 'lucide-react';

const iconMap = {
  success: CheckCircle,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
};

const styleMap = {
  success: "bg-success text-success-foreground border-success/20",
  error: "bg-destructive text-destructive-foreground border-destructive/20",
  info: "bg-primary text-primary-foreground border-primary/20",
  warning: "bg-warning text-warning-foreground border-warning/20",
};

/**
 * Componente de Toast Notification mejorado con animaciones
 */
export const Toast = ({ toasts, onDismiss }) => {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div 
      className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none"
      role="region"
      aria-label="Notificaciones"
    >
      {toasts.map((toast, index) => {
        const Icon = iconMap[toast.type] || Info;
        
        return (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border",
              "animate-in slide-in-from-right-full fade-in duration-300",
              "max-w-sm",
              styleMap[toast.type] || styleMap.info
            )}
            style={{ animationDelay: `${index * 50}ms` }}
            role="alert"
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm font-medium flex-1">{toast.message}</p>
            {onDismiss && (
              <button
                onClick={() => onDismiss(toast.id)}
                className="p-1 rounded-full hover:bg-white/20 transition-colors"
                aria-label="Cerrar notificación"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

