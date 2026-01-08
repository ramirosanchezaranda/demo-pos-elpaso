import React from 'react';
import { cn } from '../../lib/utils';
import { TooltipWrapper } from './Tooltip';

/**
 * Botón de acción con tooltip y microinteracciones
 * Para acciones como editar, eliminar, agregar al carrito, etc.
 */
export const ActionButton = ({
  children,
  onClick,
  tooltip,
  variant = 'default',
  size = 'default',
  disabled = false,
  loading = false,
  className,
  icon: Icon,
  ...props
}) => {
  const variants = {
    default: 'bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200',
    primary: 'bg-blue-600 text-white hover:bg-blue-700 border-blue-600',
    success: 'bg-green-600 text-white hover:bg-green-700 border-green-600',
    danger: 'bg-red-600 text-white hover:bg-red-700 border-red-600',
    warning: 'bg-yellow-500 text-white hover:bg-yellow-600 border-yellow-500',
    ghost: 'bg-transparent text-gray-600 hover:bg-gray-100 border-transparent',
    outline: 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300',
  };

  const sizes = {
    sm: 'px-2 py-1 text-xs gap-1',
    default: 'px-3 py-1.5 text-sm gap-1.5',
    lg: 'px-4 py-2 text-base gap-2',
    icon: 'p-1.5',
    'icon-sm': 'p-1',
    'icon-lg': 'p-2',
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    default: 'w-4 h-4',
    lg: 'w-5 h-5',
    icon: 'w-4 h-4',
    'icon-sm': 'w-3.5 h-3.5',
    'icon-lg': 'w-5 h-5',
  };

  const button = (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-md border font-medium',
        'transition-all duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
        'active:scale-[0.97]',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <span className={cn('animate-spin rounded-full border-2 border-current border-t-transparent', iconSizes[size])} />
      ) : Icon ? (
        <Icon className={cn(iconSizes[size], 'transition-transform group-hover:scale-110')} />
      ) : null}
      {children && <span>{children}</span>}
    </button>
  );

  if (tooltip && !disabled) {
    return (
      <TooltipWrapper content={tooltip} side="top">
        {button}
      </TooltipWrapper>
    );
  }

  return button;
};

// Preset buttons para acciones comunes
export const AddToCartButton = ({ onClick, disabled, stock = 1 }) => (
  <ActionButton
    onClick={onClick}
    disabled={disabled || stock <= 0}
    variant={stock > 0 ? 'danger' : 'default'}
    tooltip={stock > 0 ? 'Agregar este producto al carrito de compras' : 'Producto sin stock disponible'}
    icon={({ className }) => (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    )}
  >
    Agregar
  </ActionButton>
);

export const EditButton = ({ onClick, tooltip = 'Editar información de este elemento' }) => (
  <ActionButton
    onClick={onClick}
    variant="ghost"
    size="icon-sm"
    tooltip={tooltip}
    icon={({ className }) => (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
    )}
  />
);

export const DeleteButton = ({ onClick, tooltip = 'Eliminar este elemento' }) => (
  <ActionButton
    onClick={onClick}
    variant="ghost"
    size="icon-sm"
    tooltip={tooltip}
    className="hover:bg-red-100 hover:text-red-600"
    icon={({ className }) => (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
      </svg>
    )}
  />
);

export const SaveButton = ({ onClick, loading, tooltip = 'Guardar los cambios realizados' }) => (
  <ActionButton
    onClick={onClick}
    variant="success"
    size="sm"
    loading={loading}
    tooltip={tooltip}
  >
    Guardar
  </ActionButton>
);

export const CancelButton = ({ onClick, tooltip = 'Cancelar y descartar cambios' }) => (
  <ActionButton
    onClick={onClick}
    variant="outline"
    size="sm"
    tooltip={tooltip}
  >
    Cancelar
  </ActionButton>
);
