import React from 'react';
import { cn } from '../../lib/utils';
import { AlertTriangle, Info, CheckCircle, XCircle } from 'lucide-react';
import { Button } from './Button';

const iconMap = {
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle,
  danger: XCircle,
};

const iconColorMap = {
  warning: "text-warning",
  info: "text-primary",
  success: "text-success",
  danger: "text-destructive",
};

/**
 * Modal de confirmación mejorado con animaciones
 */
export const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "¿Estás seguro?",
  message = "Esta acción no se puede deshacer.",
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  type = "warning",
  loading = false,
}) => {
  if (!isOpen) return null;

  const Icon = iconMap[type] || AlertTriangle;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      {/* Overlay */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className={cn(
        "relative bg-background border border-border rounded-lg shadow-xl p-6 w-full max-w-md mx-4",
        "animate-in zoom-in-95 fade-in slide-in-from-bottom-4 duration-200"
      )}>
        <div className="flex items-start gap-4">
          {/* Icon */}
          <div className={cn(
            "flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center",
            type === "warning" && "bg-warning/10",
            type === "danger" && "bg-destructive/10",
            type === "info" && "bg-primary/10",
            type === "success" && "bg-success/10"
          )}>
            <Icon className={cn("w-5 h-5", iconColorMap[type])} />
          </div>
          
          {/* Content */}
          <div className="flex-1">
            <h3 
              id="modal-title"
              className="text-lg font-semibold text-foreground"
            >
              {title}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {message}
            </p>
          </div>
        </div>
        
        {/* Actions */}
        <div className="flex justify-end gap-3 mt-6">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            {cancelText}
          </Button>
          <Button
            variant={type === "danger" ? "destructive" : "default"}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                Procesando...
              </span>
            ) : (
              confirmText
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};
